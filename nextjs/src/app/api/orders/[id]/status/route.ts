import type { Prisma } from '@prisma/client';
import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, getAuthUser } from '@/lib/api-auth';
import { ensureEscrow, markDelivered, refundEscrow } from '@/lib/escrow';
import { confirmAffiliateCommission, voidAffiliateCommission } from '@/lib/affiliate-attribution';
import { restoreOrderStock } from '@/lib/order-stock';
import { parcelBlocksShopStatus, syncParcelWithOrder, buyerStepIndex, BUYER_STEPS, CARGO_LABEL, type CargoStatus } from '@/lib/cargo';

type Ctx = { params: Promise<{ id: string }> };

const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];

const VALID_TRANSITIONS: Record<string, string[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivering', 'cancelled'],
  delivering: ['delivered'],
  delivered: [],
  cancelled: [],
};

// PATCH /api/orders/[id]/status
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const { id } = await ctx.params;
  const { status, note, estimatedMinutes } = await req.json();

  if (!status) return errorJson('status шаардлагатай');

  try {
    const order = await prisma.order.findUnique({ where: { id } });
    if (!order) return errorJson('Захиалга олдсонгүй', 404);

    // Зөвхөн тухайн дэлгүүрийн эзэн, оноогдсон жолооч эсвэл админ төлөв өөрчилнө
    const isAdmin = ADMIN_ROLES.includes(auth.role) ||
      ADMIN_ROLES.includes((await prisma.user.findUnique({ where: { id: auth.id }, select: { role: true } }))?.role || '');
    const ownsShop = order.shopId
      ? !!(await prisma.shop.findFirst({ where: { id: order.shopId, userId: auth.id }, select: { id: true } }))
      : false;
    const isDriver = order.driverId === auth.id;
    if (!isAdmin && !ownsShop && !isDriver) return errorJson('Захиалга олдсонгүй', 404);
    // Жолооч зөвхөн хүргэлтийн төлөв (замд гарсан, хүргэсэн) өөрчилнө — цуцлах эрхгүй
    if (isDriver && !isAdmin && !ownsShop && !['delivering', 'delivered'].includes(status)) {
      return errorJson('Жолооч зөвхөн хүргэлтийн төлөв өөрчилнө', 403);
    }

    // Карго-гоор ирж буй захиалга: агуулахаас гарахаас өмнө дэлгүүр "бэлэн/хүргэлтэд" болгохгүй
    if (!isAdmin && !isDriver) {
      const blocked = await parcelBlocksShopStatus(id, status);
      if (blocked) return errorJson(blocked, 409);
    }

    const allowed = VALID_TRANSITIONS[order.status] || [];
    if (!allowed.includes(status)) {
      return errorJson(`"${order.status}" → "${status}" шилжих боломжгүй`);
    }

    // Шууд төлбөрийн захиалгыг зөвхөн төлбөр баталгаажуулалтаар (/payment confirm_received) баталгаажуулна —
    // ингэснээр купон, оноо, борлуулагчийн комисс зөв бүртгэгдэнэ
    if (order.paymentMethod === 'direct' && order.status === 'pending' && status === 'confirmed' && !order.paymentConfirmedAt) {
      return errorJson('Эхлээд "Төлбөр хүлээн авлаа" гэж баталгаажуулна уу', 409);
    }

    const historyEntry = { status, timestamp: new Date().toISOString(), note: note || undefined };
    const currentHistory = (order.statusHistory as Prisma.JsonArray | null) || [];

    const updated = await prisma.order.update({
      where: { id },
      data: {
        status,
        statusHistory: [...currentHistory, historyEntry] as Prisma.InputJsonValue[],
        ...(estimatedMinutes !== undefined && { estimatedMinutes }),
      },
    });

    if (status === 'delivered') {
      await markDelivered(id).catch((e) => console.error('[orders/status] escrow:', e));
      await confirmAffiliateCommission(id);
    }
    await syncParcelWithOrder(id, status, auth.id).catch((e) => console.error('[orders/status] cargo:', e));
    if (status === 'cancelled') await restoreOrderStock(id).catch((e) => console.error('[orders/status] stock:', e));
    if (status === 'cancelled') await voidAffiliateCommission(id).catch((e) => console.error('[orders/status] commission:', e));
    if (status === 'cancelled' && order.status !== 'pending') {
      await ensureEscrow(id).then(() => refundEscrow(id, 'Захиалга цуцлагдсан')).catch((e) => console.error('[orders/status] refund:', e));
    }

    return json(updated);
  } catch {
    return errorJson('Алдаа гарлаа');
  }
}

// GET /api/orders/[id]/status — public order tracking
export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params;

  try {
    const order = await prisma.order.findUnique({
      where: { id },
      select: {
        id: true, orderNumber: true, status: true, statusHistory: true, estimatedMinutes: true,
        total: true, createdAt: true, items: true, paymentMethod: true, userId: true, shopId: true,
        deliveryDueAt: true, deliveredAt: true, escrowStatus: true, refundReason: true,
      },
    });
    if (!order) return errorJson('Захиалга олдсонгүй', 404);

    // Захиалгын дугаартай хэн ч явцыг харж болно, харин бараа, дүнг зөвхөн захиалагч, дэлгүүр, админ харна
    // (өмнө нь id мэдсэн хэн ч бараа, нийт дүнг харж байв).
    const viewer = getAuthUser(req);
    let full = false;
    if (viewer) {
      if (viewer.id === order.userId || ADMIN_ROLES.includes(viewer.role)) full = true;
      else if (order.shopId) {
        const shop = await prisma.shop.findFirst({ where: { id: order.shopId, userId: viewer.id }, select: { id: true } });
        full = Boolean(shop);
      }
    }
    const { userId: _u, shopId: _s, items, total, paymentMethod, escrowStatus, refundReason, ...pub } = order;
    void _s;
    // Дижитал бараанууд — худалдан авагч төлбөр баталгаажсаны дараа захиалгын хуудаснаас татна
    let digitalProductIds: string[] = [];
    if (full) {
      const ids = (Array.isArray(items) ? items : [])
        .map((i) => { const it = i as { productId?: unknown; product?: unknown } | null; return typeof it?.productId === 'string' ? it.productId : typeof it?.product === 'string' ? it.product : ''; })
        .filter((v) => /^[a-f0-9]{24}$/i.test(v));
      if (ids.length) {
        const dig = await prisma.product.findMany({ where: { id: { in: ids }, entityType: 'DIGITAL' }, select: { id: true } }).catch(() => []);
        digitalProductIds = dig.map((d) => d.id);
      }
    }
    // Гадаадаас карго-гоор ирж буй бол явц (дотоод тэмдэглэл, жин, төлбөрийг харуулахгүй)
    const parcel = await prisma.cargoParcel.findUnique({ where: { orderId: order.id }, select: { code: true, status: true, events: true, zone: true } }).catch(() => null);
    const cargo = parcel ? {
      code: full ? parcel.code : undefined,
      zone: parcel.zone,
      step: buyerStepIndex(parcel.status),
      cancelled: parcel.status === 'CANCELLED',
      label: parcel.status === 'HOLD' ? 'Улаанбаатарын агуулахад' : CARGO_LABEL[parcel.status as CargoStatus] || parcel.status,
      steps: BUYER_STEPS.map((s) => (s.key === 'OUT_FOR_DELIVERY' && parcel.zone === 'AIMAG' ? 'Аймгийн унаанд хүлээлгэсэн' : s.label)),
      history: (parcel.events as { status?: string; at?: string }[]).map((e) => ({ step: buyerStepIndex(e.status || ''), at: e.at })).filter((e) => e.step >= 0),
    } : null;
    return json(full ? { ...pub, items, total, paymentMethod, escrowStatus, refundReason, isBuyer: viewer?.id === _u, digitalProductIds, cargo } : { ...pub, cargo });
  } catch {
    return errorJson('Алдаа');
  }
}

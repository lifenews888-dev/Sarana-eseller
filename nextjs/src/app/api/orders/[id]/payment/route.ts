import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { ok, fail } from '@/lib/api-envelope';
import { getAuthUser } from '@/lib/api-auth';
import { notifyUser } from '@/lib/notify';
import { applyOrderRedemptions } from '@/lib/payment/settle';
import { applyOrderStock } from '@/lib/order-stock';
import { setDeliveryDue } from '@/lib/shop-trust';
import { ensureCargoParcel } from '@/lib/cargo';
import { recordAffiliateCommission } from '@/lib/affiliate-attribution';
import { DIRECT_PAYMENT_METHOD, paymentReference, publicPaymentInfo } from '@/lib/shop-payment';

const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];

async function loadContext(req: NextRequest, id: string) {
  const auth = getAuthUser(req);
  if (!auth) return { error: fail('Нэвтрэх шаардлагатай', 401) };
  if (!/^[0-9a-f]{24}$/i.test(id)) return { error: fail('Захиалга олдсонгүй', 404) };

  const order = await prisma.order.findUnique({ where: { id } });
  if (!order) return { error: fail('Захиалга олдсонгүй', 404) };
  const shop = order.shopId
    ? await prisma.shop.findUnique({ where: { id: order.shopId }, select: { id: true, name: true, userId: true, phone: true, paymentInfo: true } })
    : null;

  const isBuyer = order.userId === auth.id;
  const isShopOwner = Boolean(shop && shop.userId === auth.id);
  const isAdmin = ADMIN_ROLES.includes(auth.role);
  if (!isBuyer && !isShopOwner && !isAdmin) return { error: fail('Захиалга олдсонгүй', 404) };
  return { auth, order, shop, isBuyer, isShopOwner, isAdmin };
}

function state(order: { status: string; buyerPaidAt: Date | null; paymentConfirmedAt: Date | null }) {
  if (order.paymentConfirmedAt) return 'confirmed';
  if (order.status === 'cancelled') return 'cancelled';
  if (order.buyerPaidAt) return 'buyer_paid';
  return 'awaiting';
}

// GET /api/orders/:id/payment — шууд төлбөрийн заавар, төлөв
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await loadContext(req, (await params).id);
  if ('error' in ctx) return ctx.error;
  const { order, shop, isBuyer, isShopOwner } = ctx;

  return ok({
    orderId: order.id,
    orderNumber: order.orderNumber,
    method: order.paymentMethod,
    amount: Math.round(order.total || 0),
    reference: paymentReference(order),
    shopName: shop?.name ?? null,
    shopPhone: shop?.phone ?? null,
    payTo: order.paymentMethod === DIRECT_PAYMENT_METHOD ? publicPaymentInfo(shop?.paymentInfo) : null,
    state: state(order),
    buyerPaidAt: order.buyerPaidAt,
    paymentConfirmedAt: order.paymentConfirmedAt,
    role: isShopOwner ? 'shop' : isBuyer ? 'buyer' : 'admin',
  });
}

// POST /api/orders/:id/payment { action }
//   buyer_paid        — худалдан авагч: "Шилжүүлсэн"
//   confirm_received  — дэлгүүр: "Төлбөр хүлээн авлаа" → захиалга баталгаажна
//   not_received      — дэлгүүр: "Төлбөр ирээгүй"
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await loadContext(req, (await params).id);
  if ('error' in ctx) return ctx.error;
  const { auth, order, shop, isBuyer, isShopOwner } = ctx;
  if (order.paymentMethod !== DIRECT_PAYMENT_METHOD) return fail('Энэ захиалга шууд төлбөрийн биш', 400);

  const body = await req.json().catch(() => ({}));
  const action = body?.action;
  const ref = paymentReference(order);
  const history = (entry: Record<string, unknown>) => ({ push: { ...entry, at: new Date().toISOString(), by: auth.id } as Prisma.InputJsonValue });

  if (action === 'buyer_paid') {
    if (!isBuyer) return fail('Зөвхөн захиалагч мэдэгдэнэ', 403);
    const r = await prisma.order.updateMany({
      where: { id: order.id, status: 'pending', OR: [{ paymentConfirmedAt: null }, { paymentConfirmedAt: { isSet: false } }] },
      data: { buyerPaidAt: new Date(), statusHistory: history({ status: 'pending', note: 'Худалдан авагч төлбөр шилжүүлснээ мэдэгдсэн' }) },
    });
    if (r.count === 0) return fail('Захиалгын төлөв өөрчлөгдсөн байна', 409);
    if (shop) {
      await notifyUser(shop.userId, {
        type: 'order',
        title: '💸 Төлбөр шилжүүлсэн гэж мэдэгдлээ',
        body: `Захиалга #${ref} — ${Math.round(order.total || 0).toLocaleString()}₮. Дансаа шалгаад баталгаажуулна уу.`,
        data: { orderId: order.id, action: 'confirm_payment' },
      }).catch(() => null);
    }
    return ok({ state: 'buyer_paid' });
  }

  if (action === 'confirm_received') {
    if (!isShopOwner) return fail('Зөвхөн дэлгүүр баталгаажуулна', 403);
    // pending → confirmed нэг л удаа: купон, оноо, комисс давхар бичигдэхгүй
    const r = await prisma.order.updateMany({
      where: { id: order.id, status: 'pending', OR: [{ paymentConfirmedAt: null }, { paymentConfirmedAt: { isSet: false } }] },
      data: {
        status: 'confirmed',
        paymentConfirmedAt: new Date(),
        statusHistory: history({ status: 'confirmed', note: 'Дэлгүүр төлбөр хүлээн авснаа баталгаажуулсан' }),
      },
    });
    if (r.count === 0) return fail('Захиалга аль хэдийн баталгаажсан эсвэл цуцлагдсан', 409);
    await applyOrderRedemptions(order).catch((e) => console.error('[direct-payment] redemptions:', e));
    await applyOrderStock(order.id).catch((e) => console.error('[direct-payment] stock:', e));
    await setDeliveryDue(order.id).catch((e) => console.error('[direct-payment] due:', e));
    await ensureCargoParcel(order.id).catch((e) => console.error('[direct-payment] cargo:', e));
    // Борлуулагчийн комисс бүртгэгдэнэ — дэлгүүр eseller-т төлөх шимтгэлийн тооцоонд орно
    await recordAffiliateCommission(order.id).catch((e) => console.error('[direct-payment] commission:', e));
    await notifyUser(order.userId, {
      type: 'order_paid',
      title: '✅ Төлбөр баталгаажлаа',
      body: `${shop?.name || 'Дэлгүүр'} таны #${ref} захиалгын төлбөрийг хүлээн авлаа.`,
      data: { orderId: order.id },
    }).catch(() => null);
    return ok({ state: 'confirmed' });
  }

  if (action === 'not_received') {
    if (!isShopOwner) return fail('Зөвхөн дэлгүүр тэмдэглэнэ', 403);
    const r = await prisma.order.updateMany({
      where: { id: order.id, status: 'pending', OR: [{ paymentConfirmedAt: null }, { paymentConfirmedAt: { isSet: false } }], buyerPaidAt: { not: null } },
      data: { buyerPaidAt: null, statusHistory: history({ status: 'pending', note: 'Дэлгүүр: төлбөр ирээгүй' }) },
    });
    if (r.count === 0) return fail('Захиалгын төлөв өөрчлөгдсөн байна', 409);
    await notifyUser(order.userId, {
      type: 'order',
      title: '⚠️ Төлбөр ирээгүй байна',
      body: `${shop?.name || 'Дэлгүүр'} #${ref} захиалгын төлбөрийг хүлээн аваагүй байна. Гүйлгээний утга, дүнгээ шалгаад дэлгүүртэй холбогдоно уу.`,
      data: { orderId: order.id },
    }).catch(() => null);
    return ok({ state: 'awaiting' });
  }

  return fail('Үйлдэл буруу', 400);
}

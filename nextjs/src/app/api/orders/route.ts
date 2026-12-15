import { NextRequest, NextResponse } from 'next/server';
import { priceOrder, OrderPricingError } from '@/lib/order-pricing';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { resolveReferral } from '@/lib/affiliate-attribution';
import { getAuthUser, getPreferredShopId, getShopForUser } from '@/lib/api-auth';
import { DIRECT_PAYMENT_METHOD, hasDirectPayment } from '@/lib/shop-payment';
import { newTrackingCode, nextOrderNumber } from '@/lib/order-number';
import { isDemoMode } from '@/lib/payment/qpay';

function normalizeItems(items: unknown): Record<string, unknown>[] {
  return Array.isArray(items)
    ? items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
    : [];
}

function mapOrder(order: {
  id: string;
  orderNumber: string | null;
  user: { name: string } | null;
  items: unknown[];
  total: number | null;
  status: string;
  referralCode: string | null;
  delivery: unknown;
  commissions: unknown;
  createdAt: Date;
} | Record<string, unknown>) {
  const orderAny = order as Record<string, unknown> & { id?: string; total?: number };
  return {
    _id: orderAny.id,
    id: orderAny.id,
    orderNumber: orderAny.orderNumber,
    user: orderAny.user || null,
    buyer: orderAny.user || null,
    items: normalizeItems(orderAny.items),
    total: orderAny.total || 0,
    status: orderAny.status,
    referralCode: orderAny.referralCode || undefined,
    delivery: orderAny.delivery || undefined,
    commissions: orderAny.commissions || undefined,
    paymentMethod: orderAny.paymentMethod || null,
    buyerPaidAt: orderAny.buyerPaidAt || null,
    paymentConfirmedAt: orderAny.paymentConfirmedAt || null,
    // Платформын жолооч хүргэсэн бол хүргэлтийн төлбөр жолоочид очно
    deliveryFee: orderAny.deliveryFee ?? null,
    driverFee: orderAny.driverFee ?? null,
    driverPayVia: orderAny.driverPayVia ?? null,
    createdAt: orderAny.createdAt,
  };
}

// Prisma-ийн DeliveryInfo төрөлд байхгүй талбар ирвэл (жишээ нь өмнө нь `note`) захиалга бүхэлдээ
// "Unknown argument" алдаагаар унаж байсан — зөвхөн мэдэгдэх талбаруудыг авна.
function sanitizeDelivery(raw: unknown): Prisma.DeliveryInfoCreateInput | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const d = raw as Record<string, unknown>;
  const str = (v: unknown, n = 300) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : undefined);
  const a = d.address && typeof d.address === 'object' ? d.address as Record<string, unknown> : null;
  const address = a ? { district: str(a.district, 80), street: str(a.street, 160), building: str(a.building, 300) } : undefined;
  const out: Prisma.DeliveryInfoCreateInput = { phone: str(d.phone, 20), address, note: str(d.note, 500) };
  return out.phone || out.address || out.note ? out : undefined;
}

export async function GET(req: NextRequest) {
  const user = getAuthUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const status = searchParams.get('status');
  const limit = Math.min(Number(searchParams.get('limit')) || 100, 200);
  const shopId = await getShopForUser(user.id, getPreferredShopId(req));

  const where: Record<string, unknown> = ['seller', 'agent', 'company', 'auto_dealer', 'service', 'admin', 'superadmin'].includes(user.role)
    ? (shopId ? { shopId } : { userId: user.id })
    : { userId: user.id };
  if (status && status !== 'all') where.status = status;

  const orders = await prisma.order.findMany({
    where,
    include: { user: { select: { name: true } } },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return NextResponse.json({ success: true, orders: orders.map(mapOrder) });
}

export async function POST(req: NextRequest) {
  const user = getAuthUser(req);
  if (!user) {
    return NextResponse.json({ success: false, error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
  }

  const body = await req.json();

  // Үнэ, нийт дүнг клиентээс биш, өгөгдлийн сангаас дахин тооцоолно.
  let priced;
  try {
    priced = await priceOrder({
      items: body.items,
      couponCode: body.couponCode,
      loyaltyPoints: body.loyaltyPoints,
      userId: user.id,
      district: body?.delivery?.address?.district,
    });
  } catch (error) {
    if (error instanceof OrderPricingError) {
      return NextResponse.json({ success: false, error: error.message }, { status: error.status });
    }
    throw error;
  }
  const items = priced.items;
  const total = priced.total;

  // Шууд төлбөр: дэлгүүр данс/QR-аа тохируулсан байх ёстой
  const paymentMethod = typeof body.paymentMethod === 'string' ? body.paymentMethod : null;
  if (paymentMethod === DIRECT_PAYMENT_METHOD) {
    const shop = priced.shopId
      ? await prisma.shop.findUnique({ where: { id: priced.shopId }, select: { paymentInfo: true } })
      : null;
    if (!hasDirectPayment(shop?.paymentInfo)) {
      return NextResponse.json({ success: false, error: 'Энэ дэлгүүр шууд төлбөр хүлээн авах тохиргоо хийгээгүй байна' }, { status: 400 });
    }
  } else if (isDemoMode()) {
    // QPay гэрээ тохируулагдаагүй — төлөх боломжгүй захиалга үүсгэж, дэлгүүрт «шинэ захиалга» гэж мэдэгдэхгүй
    return NextResponse.json({ success: false, error: 'Онлайн төлбөр (QPay) одоогоор ажиллахгүй байна. Дэлгүүрт шууд төлөх боломжтой бол түүнийг сонгоно уу.' }, { status: 400 });
  }

  const referral = await resolveReferral(req, user.id, body.referralCode).catch(() => null);
  let order;
  try {
    order = await prisma.order.create({
    data: {
      trackingCode: newTrackingCode(),
      userId: user.id,
      shopId: priced.shopId,
      couponCode: priced.couponCode,
      loyaltyPointsUsed: priced.loyaltyPoints,
      orderNumber: await nextOrderNumber(),
      items: items as unknown as Prisma.InputJsonValue[],
      total,
      deliveryFee: priced.deliveryFee || undefined,
      status: 'pending',
      referralCode: referral?.referralCode ?? null,
      sellerProfileId: referral?.sellerProfileId ?? null,
      attributionType: referral?.type ?? null,
      delivery: sanitizeDelivery(body.delivery),
      paymentMethod,
      deliveryAddress: typeof body.deliveryAddress === 'string' ? body.deliveryAddress : null,
      statusHistory: [{ status: 'pending', at: new Date().toISOString(), by: user.id }],
    },
    include: { user: { select: { name: true } } },
  });
  } catch (e) {
    // Алдааг нуулгүй бүртгэж, кодыг нь буцаана (өмнө нь хоосон 500 буцааж шалтгаан харагддаггүй байв)
    const err = e as { code?: string; name?: string; message?: string; meta?: { target?: unknown } };
    console.error('[orders] create failed', err?.code, err?.meta, e);
    // Шалтгааны товч (сүүлийн мөр) — нууц мэдээлэлгүй, зөвхөн хүсэлт илгээгчид
    const reason = String(err?.message || '').trim().split('\n').filter(Boolean).slice(-1)[0]?.slice(0, 240) || null;
    return NextResponse.json(
      { success: false, error: 'Захиалга үүсгэж чадсангүй. Дахин оролдоно уу.', code: err?.code || err?.name || null, target: err?.meta?.target ?? null, reason },
      { status: 500 },
    );
  }

  return NextResponse.json({ success: true, order: mapOrder(order), data: mapOrder(order) }, { status: 201 });
}

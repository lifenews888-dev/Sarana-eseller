import type { Shop } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { inStockWhere } from '@/lib/product-visibility';
import { productKindOf, readPreorder } from '@/lib/product-kind';
import { storefrontPaymentFacts } from '@/lib/storefront-public';

export type TrustItem = { key: 'stock' | 'location' | 'delivery' | 'escrow' | 'registration'; label: string; ok: boolean; hint: string };

type ShopTrustFields = Pick<Shop, 'locationStatus' | 'deliveryDaysUB' | 'deliveryDaysAimag' | 'registrationNumber' | 'registrationDocUrl' | 'paymentInfo'>;

/**
 * Дэлгүүр бараагаа борлуулагчдад нээхийн өмнө хангах 5 шаардлага.
 * Нэг нь ч дутвал борлуулагчдад нээх боломжгүй, нээлттэй бараа нь "Зараад ол" жагсаалтад гарахгүй.
 */
export function shopTrustChecklist(shop: ShopTrustFields, inStockCount: number): { ok: boolean; items: TrustItem[] } {
  const facts = storefrontPaymentFacts(shop as Shop);
  const regNo = shop.registrationNumber || shop.paymentInfo?.taxId;
  const items: TrustItem[] = [
    {
      key: 'stock',
      label: 'Нөөцтэй бараатай',
      ok: inStockCount > 0,
      hint: 'Үлдэгдэл нь 0-ээс их, нийтэд харагдах бараа дор хаяж нэг байна. Нэртэй мөртлөө бараагүй дэлгүүр борлуулагчдад нээгдэхгүй.',
    },
    {
      key: 'location',
      label: 'Байршил баталгаажсан',
      ok: shop.locationStatus === 'verified',
      hint: shop.locationStatus === 'rejected' ? 'Байршил татгалзагдсан — хаягаа засаад админд хандана уу' : 'Админ таны дэлгүүрийн хаягийг шалгаж баталгаажуулна',
    },
    {
      key: 'delivery',
      label: 'Хүргэлтийн хугацаа амласан',
      ok: Boolean(shop.deliveryDaysUB && shop.deliveryDaysUB > 0 && shop.deliveryDaysAimag && shop.deliveryDaysAimag > 0),
      hint: 'Улаанбаатар болон орон нутагт хэдэн хоногт хүргэхээ заана. Хэтрүүлбэл худалдан авагч мөнгөө буцааж авна.',
    },
    {
      key: 'escrow',
      label: 'QPay дундын данс (escrow)',
      ok: facts.escrow,
      hint: 'Худалдан авагчийн мөнгө бараа хүргэгдэх хүртэл дундын дансанд хадгалагдана',
    },
    {
      key: 'registration',
      label: 'Регистр, гэрчилгээ оруулсан',
      ok: Boolean(regNo && shop.registrationDocUrl),
      hint: 'Компанийн / иргэний регистр болон гэрчилгээ, үнэмлэхний зураг',
    },
  ];
  return { ok: items.every((i) => i.ok), items };
}

export type ShopReliability = { orders: number; onTimePct: number | null; lateCancelled: number; cancelledPct: number | null };

/** Сүүлийн 180 хоногийн бодит захиалгаас: хугацаандаа хүргэсэн %, цуцалсан %. Хугацаа амласан захиалга 5-аас бага бол үнэлгээ гаргахгүй. */
export async function shopReliability(shopId: string): Promise<ShopReliability> {
  const since = new Date(Date.now() - 180 * 864e5);
  const rows = await prisma.order.findMany({
    where: { shopId, createdAt: { gte: since }, deliveryDueAt: { gt: new Date(0) } },
    select: { status: true, deliveryDueAt: true, deliveredAt: true, refundReason: true },
    take: 2000,
  }).catch(() => []);
  const finished = rows.filter((r) => r.status === 'delivered' || r.status === 'cancelled');
  const delivered = finished.filter((r) => r.status === 'delivered');
  const onTime = delivered.filter((r) => r.deliveredAt && r.deliveryDueAt && r.deliveredAt <= r.deliveryDueAt).length;
  const cancelled = finished.length - delivered.length;
  const lateCancelled = finished.filter((r) => r.status === 'cancelled' && r.refundReason === LATE_REASON).length;
  return {
    orders: finished.length,
    onTimePct: finished.length >= 5 ? Math.round((onTime / finished.length) * 100) : null,
    lateCancelled,
    cancelledPct: finished.length >= 5 ? Math.round((cancelled / finished.length) * 100) : null,
  };
}

export const LATE_REASON = 'Хүргэлтийн хугацаа хэтэрсэн';

/** Төлбөр баталгаажих үед: дэлгүүрийн амласан хоногоор хүргэлтийн эцсийн хугацааг тавина (нэг удаа). */
export async function setDeliveryDue(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, shopId: true, deliveryDueAt: true, items: true } });
  if (!order?.shopId || order.deliveryDueAt) return;
  const shop = await prisma.shop.findUnique({ where: { id: order.shopId }, select: { deliveryDaysUB: true } });
  // Захиалгаар ирэх бараа байвал түүний ирэх хоног + хүргэлт; зөвхөн дижитал бол хүргэлтийн хугацаагүй
  const ids = (Array.isArray(order.items) ? order.items : [])
    .map((i) => { const it = i as { productId?: unknown; product?: unknown } | null; return typeof it?.productId === 'string' ? it.productId : typeof it?.product === 'string' ? it.product : ''; })
    .filter((v) => /^[a-f0-9]{24}$/i.test(v));
  const products = ids.length ? await prisma.product.findMany({ where: { id: { in: ids } }, select: { entityType: true, metadata: true } }).catch(() => []) : [];
  const physical = products.filter((p) => productKindOf(p) !== 'DIGITAL');
  if (products.length > 0 && physical.length === 0) return;
  const preorderDays = Math.max(0, ...physical.map((p) => (productKindOf(p) === 'PRE_ORDER' ? readPreorder(p.metadata)?.days || 0 : 0)));
  const ubDays = shop?.deliveryDaysUB && shop.deliveryDaysUB > 0 ? shop.deliveryDaysUB : 0;
  if (!ubDays && !preorderDays) return;
  const days = preorderDays ? preorderDays + (ubDays || 2) : ubDays;
  // Захиалгын маягт одоогоор зөвхөн Улаанбаатарын дүүрэгтэй — УБ-ын амлалтаар
  // Улаанбаатарын цагаар (UTC+8) тухайн өдрийн 23:59
  const ub = new Date(Date.now() + 8 * 3600e3 + days * 864e5);
  ub.setUTCHours(23, 59, 59, 0);
  const due = new Date(ub.getTime() - 8 * 3600e3);
  await prisma.order.update({ where: { id: order.id }, data: { deliveryDueAt: due } });
}

/** Итгэлийн 4 шаардлагыг хангасан (борлуулагчдад бараа нээх эрхтэй) дэлгүүрүүдийн id */
export async function affiliateReadyShopIds(shopIds: (string | null | undefined)[]): Promise<Set<string>> {
  const ids = [...new Set(shopIds.filter((v): v is string => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v)))];
  if (ids.length === 0) return new Set();
  const shops = await prisma.shop.findMany({
    where: { id: { in: ids } },
    select: { id: true, isBlocked: true, locationStatus: true, deliveryDaysUB: true, deliveryDaysAimag: true, registrationNumber: true, registrationDocUrl: true, paymentInfo: true },
  }).catch(() => []);
  const counts = await inStockCounts(shops.map((s) => s.id));
  return new Set(shops.filter((s) => !s.isBlocked && shopTrustChecklist(s, counts.get(s.id) || 0).ok).map((s) => s.id));
}

/** Барааг борлуулагчдад нээлттэй эсэх: бараа нээгдсэн + шимтгэлтэй + дэлгүүр шаардлага хангасан */
export function affiliateOpenRate(
  p: { allowAffiliate?: boolean | null; affiliateCommission?: number | null; shopId?: string | null },
  ready: Set<string>,
): number | undefined {
  const rate = Number(p.affiliateCommission) || 0;
  return p.allowAffiliate && rate > 0 && p.shopId && ready.has(p.shopId) ? Math.min(rate, 50) : undefined;
}

/** Дэлгүүр бүрийн нийтэд харагдах, нөөцтэй барааны тоо */
export async function inStockCounts(shopIds: string[]): Promise<Map<string, number>> {
  if (shopIds.length === 0) return new Map();
  const rows = await prisma.product.groupBy({
    by: ['shopId'],
    where: { AND: [{ shopId: { in: shopIds }, isActive: true, isDemo: false }, inStockWhere] },
    _count: { _all: true },
  }).catch(() => []);
  return new Map(rows.filter((r) => r.shopId).map((r) => [r.shopId as string, r._count._all]));
}

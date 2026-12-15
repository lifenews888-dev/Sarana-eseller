import { prisma } from '@/lib/prisma';

/** Утасны дугаарыг харьцуулахад: зөвхөн цифр, сүүлийн 8 */
export function phoneKey(v: unknown): string {
  const d = typeof v === 'string' ? v.replace(/\D/g, '') : '';
  return d.length >= 8 ? d.slice(-8) : '';
}

export async function flagFraud(input: {
  kind: string;
  detail: string;
  severity?: 'low' | 'medium' | 'high';
  orderId?: string | null;
  sellerProfileId?: string | null;
  userId?: string | null;
}): Promise<void> {
  await prisma.fraudFlag.create({
    data: {
      kind: input.kind,
      detail: input.detail.slice(0, 500),
      severity: input.severity || 'medium',
      orderId: input.orderId || null,
      sellerProfileId: input.sellerProfileId || null,
      userId: input.userId || null,
    },
  }).catch((e) => console.error('[fraud-guard] flag', e));
}

/**
 * Борлуулагч өөрөөсөө (эсвэл өөрийнхөө утсаар) худалдан авч шимтгэл гаргах гэж байна уу.
 * Шалтгааныг буцаана, асуудалгүй бол null.
 */
export async function selfDealingReason(order: {
  userId?: string | null;
  shopId?: string | null;
  delivery?: { phone?: string | null } | null;
}, affiliateUserId: string): Promise<string | null> {
  if (order.userId && order.userId === affiliateUserId) return 'Борлуулагч өөрөө худалдан авсан';

  const [affiliate, buyer, shop] = await Promise.all([
    prisma.user.findUnique({ where: { id: affiliateUserId }, select: { phone: true } }),
    order.userId ? prisma.user.findUnique({ where: { id: order.userId }, select: { phone: true } }) : null,
    order.shopId ? prisma.shop.findUnique({ where: { id: order.shopId }, select: { userId: true } }) : null,
  ]).catch(() => [null, null, null] as const);

  if (shop?.userId && shop.userId === affiliateUserId) return 'Дэлгүүрийн эзэн өөрийн барааг борлуулагчаар зарсан';
  const aff = phoneKey(affiliate?.phone);
  if (aff) {
    if (aff === phoneKey(buyer?.phone)) return 'Худалдан авагчийн утас борлуулагчийнхтай ижил';
    if (aff === phoneKey(order.delivery?.phone)) return 'Хүргэлтийн утас борлуулагчийнхтай ижил';
  }
  return null;
}

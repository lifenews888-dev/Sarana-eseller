import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isApprovedAffiliate } from '@/lib/affiliate-kyc';
import { flagFraud, selfDealingReason } from '@/lib/fraud-guard';
import { getPlatformFeePct, platformFeeOf } from '@/lib/platform-fee';

// Борлуулагчийн холбоосоор ирсэн худалдан авагчийг таних cookie.
// Утга нь AffiliateLink.code (бараа тус бүрийн) эсвэл SellerProfile.username (ерөнхий) байна.
export const REF_COOKIE = 'eseller_ref';
const LEGACY_COOKIES = ['eseller_aff'];
export const REF_MAX_AGE = 30 * 24 * 60 * 60;
const REF_PATTERN = /^[a-z0-9_.-]{3,40}$/i;

export function isValidRefCode(value: unknown): value is string {
  return typeof value === 'string' && REF_PATTERN.test(value);
}

export type Referral = {
  sellerProfileId: string;
  referralCode: string;
  affiliateUserId: string;
  linkId: string | null;
  /** link = холбоос/дэлгүүрээр шууд (бүтэн шимтгэл), owner = эзэмшсэн хэрэглэгчийн давтан захиалга (хагас) */
  type: 'link' | 'owner';
};

/** Эзэмшлийн хугацаа ба давтан захиалгын шимтгэлийн хувь (барааны шимтгэлийн) */
export const OWNERSHIP_MONTHS = 12;
export const OWNER_SHARE = 0.5;

/** Захиалга үүсэх үед cookie / body-оос борлуулагчийг олно. Өөрөөсөө худалдан авбал тооцохгүй. */
export async function resolveReferral(
  req: NextRequest,
  buyerId: string | null,
  bodyCode?: unknown,
): Promise<Referral | null> {
  const candidates = [
    bodyCode,
    req.cookies.get(REF_COOKIE)?.value,
    ...LEGACY_COOKIES.map((c) => req.cookies.get(c)?.value),
  ].filter(isValidRefCode);

  for (const code of candidates) {
    const link = await prisma.affiliateLink.findUnique({ where: { code }, select: { id: true, affiliateId: true } });
    const profile = link
      ? await prisma.sellerProfile.findUnique({ where: { userId: link.affiliateId }, select: { id: true, userId: true, isActive: true, kycStatus: true } })
      : await prisma.sellerProfile.findUnique({ where: { username: code.toLowerCase() }, select: { id: true, userId: true, isActive: true, kycStatus: true } });
    if (!profile || !isApprovedAffiliate(profile)) continue; // баталгаажаагүй борлуулагчид шимтгэл оноохгүй
    if (buyerId && profile.userId === buyerId) continue; // өөрийгөө урамшуулахгүй
    return { sellerProfileId: profile.id, referralCode: code, affiliateUserId: profile.userId, linkId: link?.id ?? null, type: 'link' };
  }

  // Шинэ холбоосгүй бол — энэ хэрэглэгчийг эзэмшдэг борлуулагч (12 сарын дотор)
  if (buyerId) {
    const own = await prisma.customerOwnership.findUnique({ where: { buyerId } }).catch(() => null);
    if (own && own.expiresAt.getTime() > Date.now()) {
      const profile = await prisma.sellerProfile.findUnique({ where: { id: own.sellerProfileId }, select: { id: true, userId: true, username: true, isActive: true, kycStatus: true } });
      if (profile && isApprovedAffiliate(profile) && profile.userId !== buyerId) {
        return { sellerProfileId: profile.id, referralCode: profile.username, affiliateUserId: profile.userId, linkId: null, type: 'owner' };
      }
    }
  }
  return null;
}

/** Холбоосоор анх худалдан авсан хэрэглэгчийг тухайн борлуулагчид 12 сар оноох (нэг л удаа, эхнийх нь эзэмшинэ) */
async function claimCustomer(buyerId: string | null | undefined, sellerProfileId: string, orderId: string): Promise<void> {
  if (!buyerId || !/^[a-f0-9]{24}$/i.test(buyerId)) return;
  const expiresAt = new Date();
  expiresAt.setMonth(expiresAt.getMonth() + OWNERSHIP_MONTHS);
  await prisma.customerOwnership.create({ data: { buyerId, sellerProfileId, firstOrderId: orderId, expiresAt } }).catch(() => null);
}


/**
 * Төлбөр баталгаажсаны дараа борлуулагчийн комиссыг бүртгэнэ.
 * Шимтгэлийг дэлгүүрийн тухайн барааны тохиргоогоор (allowAffiliate + affiliateCommission %) бараа бүрээр
 * тооцно — борлуулагчийн ерөнхий хувиар биш. Хүргэлтийн төлбөр комисст орохгүй.
 * SellerCommission.orderId unique тул давтан дуудахад аюулгүй.
 */
export async function recordAffiliateCommission(orderId: string): Promise<void> {
  const order = await prisma.order.findUnique({
    where: { id: orderId },
    select: { id: true, total: true, shopId: true, items: true, sellerProfileId: true, referralCode: true, status: true, attributionType: true, userId: true, delivery: true },
  });
  if (!order?.sellerProfileId || !order.total || order.status === 'cancelled') return;
  const exists = await prisma.sellerCommission.findUnique({ where: { orderId }, select: { id: true } });
  if (exists) return;

  const seller = await prisma.sellerProfile.findUnique({
    where: { id: order.sellerProfileId },
    select: { id: true, isActive: true, userId: true, kycStatus: true },
  });
  // Захиалга ба төлбөрийн хооронд эрх нь цуцлагдсан борлуулагчид шимтгэл оноохгүй
  if (!seller || !isApprovedAffiliate(seller)) return;

  // Шударга байдал: өөрөөсөө / өөрийн утсаар / өөрийн дэлгүүрээс авсан бол шимтгэлгүй, админд дохио
  const selfReason = await selfDealingReason(order, seller.userId);
  if (selfReason) {
    await flagFraud({ kind: 'self_dealing', severity: 'high', orderId, sellerProfileId: seller.id, userId: order.userId, detail: `${selfReason} — шимтгэл тооцоогүй` });
    return;
  }

  type Item = { productId?: unknown; product?: unknown; price?: unknown; quantity?: unknown; shopId?: unknown };
  const items: Item[] = (Array.isArray(order.items) ? (order.items as unknown[]) : [])
    .filter((i): i is Item => Boolean(i) && typeof i === 'object' && !Array.isArray(i));
  const productIds = items
    .map((i) => (typeof i.productId === 'string' ? i.productId : typeof i.product === 'string' ? i.product : null))
    .filter((v): v is string => !!v && /^[a-f0-9]{24}$/i.test(v));
  if (productIds.length === 0) return;
  const products = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, allowAffiliate: true, affiliateCommission: true, shopId: true },
  });
  const byId = new Map(products.map((p) => [p.id, p]));

  let eligibleAmount = 0;
  let sellerAmount = 0;
  for (const item of items) {
    const pid = typeof item.productId === 'string' ? item.productId : typeof item.product === 'string' ? item.product : '';
    const product = byId.get(pid);
    const rate = Number(product?.affiliateCommission) || 0;
    if (!product?.allowAffiliate || rate <= 0) continue; // дэлгүүр энэ барааг борлуулагчид нээгээгүй
    const lineAmount = (Number(item.price) || 0) * Math.max(1, Number(item.quantity) || 1);
    eligibleAmount += lineAmount;
    sellerAmount += lineAmount * Math.min(rate, 50) / 100;
  }
  // Эзэмшсэн хэрэглэгчийн давтан захиалга — шимтгэлийн хагас
  const isOwnerOrder = order.attributionType === 'owner';
  if (isOwnerOrder) sellerAmount *= OWNER_SHARE;
  sellerAmount = Math.round(sellerAmount);
  if (sellerAmount <= 0) return;

  // SellerCommission.shopId нь ObjectId — захиалгын эсвэл эхний барааны дэлгүүр
  const itemShop = items
    .map((i) => i.shopId)
    .find((v): v is string => typeof v === 'string' && /^[a-f0-9]{24}$/i.test(v));
  const shopId = order.shopId || itemShop || products.find((p) => p.shopId)?.shopId;
  if (!shopId) return;

  const platformAmount = platformFeeOf(order.total, await getPlatformFeePct());
  const effectiveRate = eligibleAmount > 0 ? Math.round((sellerAmount / eligibleAmount) * 1000) / 10 : 0;
  try {
    await prisma.sellerCommission.create({
      data: {
        orderId,
        sellerProfileId: seller.id,
        shopId,
        orderAmount: order.total,
        commissionRate: effectiveRate,
        commissionAmount: sellerAmount,
        platformFee: platformAmount,
        shopAmount: Math.max(0, Math.round(order.total - sellerAmount - platformAmount)),
        status: 'pending',
      },
    });
  } catch {
    return; // зэрэг дуудалт — нөгөө нь аль хэдийн бүртгэсэн
  }
  await prisma.sellerProfile.update({
    where: { id: seller.id },
    data: { totalSales: { increment: 1 }, totalEarned: { increment: sellerAmount } },
  }).catch(() => null);
  if (!isOwnerOrder) await claimCustomer(order.userId, seller.id, orderId);

  if (order.referralCode) {
    const link = await prisma.affiliateLink.findUnique({ where: { code: order.referralCode }, select: { id: true } });
    if (link) {
      await prisma.affiliateConversion.create({
        data: { linkId: link.id, orderId, commission: sellerAmount, status: 'pending' },
      }).catch(() => null);
    }
  }
}

/** Захиалга цуцлагдвал төлөгдөөгүй комиссыг хүчингүй болгож, борлуулагчийн дүнг буцаана. */
export async function voidAffiliateCommission(orderId: string): Promise<void> {
  const c = await prisma.sellerCommission.findUnique({ where: { orderId }, select: { id: true, status: true, sellerProfileId: true, commissionAmount: true } });
  if (!c || c.status === 'cancelled' || c.status === 'paid') return;
  const res = await prisma.sellerCommission.updateMany({ where: { id: c.id, status: { in: ['pending', 'confirmed'] } }, data: { status: 'cancelled' } });
  if (res.count === 0) return;
  await prisma.sellerProfile.update({
    where: { id: c.sellerProfileId },
    data: { totalSales: { decrement: 1 }, totalEarned: { decrement: c.commissionAmount } },
  }).catch(() => null);
  await prisma.affiliateConversion.updateMany({ where: { orderId }, data: { status: 'cancelled' } }).catch(() => null);
}

/**
 * Комисс баталгаажих: дундын данстай захиалгад зөвхөн escrow RELEASED (72ц маргаангүй / худалдан авагч баталгаажуулсан) үед,
 * шууд төлбөртэй захиалгад хүргэгдмэгц. Хүргэгдмэгц шууд баталгаажуулбал буцаалт/маргааны үед мөнгө алдагдана.
 */
export async function confirmAffiliateCommission(orderId: string, opts: { fromEscrowRelease?: boolean } = {}): Promise<void> {
  if (!opts.fromEscrowRelease) {
    const o = await prisma.order.findUnique({ where: { id: orderId }, select: { escrowStatus: true } }).catch(() => null);
    if (o?.escrowStatus === 'HOLDING' || o?.escrowStatus === 'DISPUTED') return;
  }
  await prisma.sellerCommission.updateMany({ where: { orderId, status: 'pending' }, data: { status: 'confirmed' } }).catch(() => null);
}

import { prisma } from './prisma';
import { getPlatformFeePct, platformFeeOf } from './platform-fee';

/**
 * Хүргэгдсэн захиалгын мөнгөний хуваарилалт — бусад бүх газартай ижил дүрмээр:
 *  - платформын шимтгэл: админы нэг тохиргоо (lib/platform-fee), багцаас хамаарахгүй
 *  - борлуулагчийн комисс: бараа бүрийн тохиргоогоор бүртгэгдсэн бодит дүн (SellerCommission), таамаг хувь биш
 *  - дэлгүүрт очих дүн = нийт − платформын шимтгэл. Борлуулагчийн комиссыг дэлгүүр өөрөө шилжүүлдэг
 *    (Мөнгө & комисс → «Төлсөн»), тиймээс энд дахин ХАСАХГҮЙ — эс бөгөөс дэлгүүр давхар төлнө.
 */
export async function calculateOrderCommission(orderId: string, orderTotal: number) {
  const platformRate = await getPlatformFeePct();
  const platformAmount = platformFeeOf(orderTotal, platformRate);
  const commission = await prisma.sellerCommission.findUnique({
    where: { orderId },
    select: { commissionAmount: true, status: true },
  }).catch(() => null);
  const affiliateAmount = commission && commission.status !== 'cancelled' ? Math.round(commission.commissionAmount) : 0;
  const sellerAmount = Math.max(0, Math.round(orderTotal - platformAmount));
  return {
    platformAmount,
    sellerAmount,
    affiliateAmount,
    platformRate,
    affiliateRate: orderTotal > 0 ? Math.round((affiliateAmount / orderTotal) * 1000) / 10 : 0,
  };
}

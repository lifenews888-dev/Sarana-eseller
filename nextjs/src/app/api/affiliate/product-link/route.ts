import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { isValidObjectId } from '@/lib/product-detail';
import { isApprovedAffiliate, kycStatusOf } from '@/lib/affiliate-kyc';

// GET /api/affiliate/product-link?productId=… — нэвтэрсэн борлуулагчийн тухайн бараан дээрх холбоос ба бодит үр дүн.
// Холбоос үүсгэхгүй (үүсгэх нь POST /api/affiliate/start). Холбоосгүй бол { link: null }.
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const productId = req.nextUrl.searchParams.get('productId') || '';
  if (!isValidObjectId(productId)) return errorJson('productId буруу');

  try {
    const prof = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { isActive: true, kycStatus: true } });
    const kyc = kycStatusOf(prof);
    const link = await prisma.affiliateLink.findFirst({
      where: { affiliateId: auth.id, productId },
      select: { code: true, clicks: true, createdAt: true },
    });
    if (!link) return json({ link: null, kyc, approved: isApprovedAffiliate(prof) });

    // Захиалга, шимтгэл нь энэ холбоосын кодоор ирсэн захиалгаас (Order.referralCode) тооцогдоно
    const orders = await prisma.order.findMany({
      where: { referralCode: link.code },
      select: { id: true },
      take: 500,
    });
    const commissions = orders.length
      ? await prisma.sellerCommission.findMany({
          where: { orderId: { in: orders.map((o) => o.id) }, status: { not: 'cancelled' } },
          select: { commissionAmount: true, status: true },
        })
      : [];
    const earned = commissions.reduce((s, c) => s + (Number(c.commissionAmount) || 0), 0);
    const paid = commissions.filter((c) => c.status === 'paid').reduce((s, c) => s + (Number(c.commissionAmount) || 0), 0);

    return json({
      link: `https://eseller.mn/r/${link.code}`,
      code: link.code,
      clicks: link.clicks,
      orders: commissions.length,
      earned: Math.round(earned),
      paid: Math.round(paid),
      createdAt: link.createdAt,
      kyc,
      approved: isApprovedAffiliate(prof),
    });
  } catch (err) {
    console.error('[affiliate/product-link]', err);
    return errorJson('Холбоосын мэдээлэл авахад алдаа гарлаа', 500);
  }
}

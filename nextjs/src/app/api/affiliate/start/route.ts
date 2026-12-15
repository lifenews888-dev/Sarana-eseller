import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { affiliateReadyShopIds } from '@/lib/shop-trust';
import { isApprovedAffiliate, kycStatusOf } from '@/lib/affiliate-kyc';

function generateCode(): string {
  return Math.random().toString(36).substring(2, 8);
}

// POST /api/affiliate/start - start selling a product as an approved affiliate/seller.
export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  try {
    const { productId } = await req.json();
    if (!productId) return errorJson('productId шаардлагатай');

    const product = await prisma.product.findFirst({
      where: { id: productId, isActive: true },
      select: { id: true, userId: true, shopId: true, allowAffiliate: true },
    });

    if (!product) return errorJson('Бараа олдсонгүй', 404);
    if (!product.allowAffiliate) {
      return errorJson('Энэ барааг борлуулагчаар борлуулах эрх нээгдээгүй байна', 403);
    }
    if (!product.shopId || !(await affiliateReadyShopIds([product.shopId])).has(product.shopId)) {
      return errorJson('Энэ дэлгүүр итгэлийн шаардлагаа (нөөцтэй бараа, байршил, хүргэлтийн хугацаа, escrow, регистр) бүрэн хангаагүй тул борлуулагчдад нээгдээгүй байна', 403);
    }

    const [dbUser, sellerProfile, ownedShop] = await Promise.all([
      prisma.user.findUnique({ where: { id: auth.id }, select: { role: true } }),
      prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { id: true, isActive: true, kycStatus: true } }),
      product.shopId
        ? prisma.shop.findFirst({ where: { id: product.shopId, userId: auth.id }, select: { id: true } })
        : Promise.resolve(null),
    ]);

    const role = dbUser?.role || auth.role;
    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes((role || '').toLowerCase());
    const hasActiveSellerProfile = isApprovedAffiliate(sellerProfile);
    const ownsProduct = product.userId === auth.id || Boolean(ownedShop);
    const isAllowedOperator =
      canSeeAffiliateSalesTools(role) && (hasActiveSellerProfile || ownsProduct || isAdmin);

    if (!isAllowedOperator) {
      return errorJson(
        kycStatusOf(sellerProfile) === 'pending' ? 'Таны борлуулагчийн өргөдөл хянагдаж байна. Батлагдмагц холбоос авах боломжтой.' : 'Борлуулагчийн эрх баталгаажаагүй байна. Өргөдлөө бөглөөд админ батлахыг хүлээнэ үү.',
        403
      );
    }

    const existing = await prisma.affiliateLink.findFirst({
      where: { affiliateId: auth.id, productId },
    });

    // Борлуулагчийн дэлгүүрт (нэр.eseller.mn) нэмнэ — дэлгүүр бараагаа нээсэн тул автоматаар зөвшөөрөгдөнө
    if (sellerProfile && isApprovedAffiliate(sellerProfile)) {
      const row = await prisma.sellerProduct.findFirst({ where: { sellerProfileId: sellerProfile.id, productId } });
      if (row) {
        if (!row.isApproved) await prisma.sellerProduct.update({ where: { id: row.id }, data: { isApproved: true, approvedAt: new Date() } });
      } else {
        await prisma.sellerProduct.create({ data: { sellerProfileId: sellerProfile.id, productId, isApproved: true, approvedAt: new Date() } });
      }
    }

    if (existing) {
      return json({
        code: existing.code,
        id: existing.id,
        link: `https://eseller.mn/r/${existing.code}`,
        message: 'Энэ барааг аль хэдийн борлуулж байна',
      });
    }

    let code = generateCode();
    while (await prisma.affiliateLink.findUnique({ where: { code } })) {
      code = generateCode();
    }

    const link = await prisma.affiliateLink.create({
      data: {
        affiliateId: auth.id,
        productId,
        code,
      },
    });

    return json({
      code: link.code,
      id: link.id,
      link: `https://eseller.mn/r/${link.code}`,
      message: 'Борлуулж эхэллээ!',
    }, 201);
  } catch (err) {
    console.error('[affiliate/start]', err);
    return errorJson('Борлуулагч линк үүсгэхэд алдаа гарлаа', 500);
  }
}

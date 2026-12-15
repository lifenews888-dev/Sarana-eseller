import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { getSafeImageList } from '@/lib/image-url';
import { filterPublicLaunchProducts, publicProductWhere } from '@/lib/product-visibility';
import { affiliateReadyShopIds } from '@/lib/shop-trust';

// GET /api/affiliate/catalog — дэлгүүрүүдийн борлуулагчид НЭЭСЭН (комисс тохируулсан) бараа.
// Өмнө нь бүх барааг харуулж, нээгээгүй бараанд холбоос үүсгэх гэхэд алдаа гардаг, комисс 10% гэж буруу харагддаг байв.
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  try {
    const rows = await prisma.product.findMany({
      where: publicProductWhere({ allowAffiliate: true, affiliateCommission: { gt: 0 } }),
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    // Дэлгүүр итгэлийн 5 шаардлага (нөөц, байршил, хүргэлт, escrow, регистр) хангаагүй бол «Борлуулж эхлэх» татгалзана —
    // тиймээс жагсаалтад ч харуулахгүй (өмнө нь харагдаад дарахад алдаа өгдөг байв)
    const listed = filterPublicLaunchProducts(rows);
    const ready = await affiliateReadyShopIds(listed.map((p) => p.shopId));
    const products = listed.filter((p) => p.shopId && ready.has(p.shopId));
    const shopIds = [...new Set(products.map((p) => p.shopId).filter((v): v is string => Boolean(v)))];
    const shops = shopIds.length
      ? await prisma.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, name: true, slug: true } })
      : [];
    const shopById = new Map(shops.map((s) => [s.id, s]));
    return json({
      products: products.map((p) => {
        const price = p.salePrice && p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price;
        const rate = Math.min(Number(p.affiliateCommission) || 0, 50);
        const shop = p.shopId ? shopById.get(p.shopId) : undefined;
        return {
          _id: p.id,
          id: p.id,
          name: p.name,
          price: p.price,
          salePrice: p.salePrice,
          images: getSafeImageList(p.images),
          category: p.category,
          stock: p.stock,
          commission: rate,
          commissionAmount: Math.round((price * rate) / 100),
          shopName: shop?.name || null,
          shopSlug: shop?.slug || null,
        };
      }),
    });
  } catch {
    return errorJson('Бараа ачааллаж чадсангүй', 500);
  }
}

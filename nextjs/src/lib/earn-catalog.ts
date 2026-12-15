import { prisma } from '@/lib/prisma';
import { affiliateOpenRate, affiliateReadyShopIds } from '@/lib/shop-trust';
import { getSafeImageList } from '@/lib/image-url';
import { filterPublicLaunchProducts, hasStock, publicProductWhere } from '@/lib/product-visibility';

/** eseller-ийн платформын шимтгэл (захиалгын дүнгээс) — affiliate-attribution.ts-тэй ижил */
export const PLATFORM_RATE = 2; // escrow.ts PLATFORM_FEE_RATE-тэй ижил (бодит суутгал)

export type EarnProduct = {
  _id: string;
  id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  images: string[];
  stock?: number | null;
  category?: string | null;
  entityType?: string | null;
  createdAt?: string;
  allowAffiliate: true;
  affiliateOpen: true;
  affiliateCommission: number;
  earn: number;
  store?: { name: string };
};

export type EarnSummary = {
  products: EarnProduct[];
  productCount: number;
  shopCount: number;
  maxEarn: number;
};

/**
 * Дэлгүүрүүдийн борлуулагчдад НЭЭСЭН бодит бараа — нэг борлуулалтаас олох шимтгэлээр (₮) эрэмбэлсэн.
 * Нэвтрэлт шаардахгүй: хэн ч хараад, борлуулагч болж орлого олох боломжоо шууд мэднэ.
 */
export async function getEarnCatalog(limit = 60): Promise<EarnSummary> {
  const rows = await prisma.product.findMany({
    where: publicProductWhere({ allowAffiliate: true, affiliateCommission: { gt: 0 } }),
    orderBy: { createdAt: 'desc' },
    take: 400,
  });
  const ready = await affiliateReadyShopIds(rows.map((p) => p.shopId));
  // Зөвхөн итгэлийн шаардлага хангасан дэлгүүрийн бараа
  const visible = filterPublicLaunchProducts(rows).filter((p) => affiliateOpenRate(p, ready) !== undefined);
  const shopIds = [...new Set(visible.map((p) => p.shopId).filter((v): v is string => Boolean(v)))];
  const shops = shopIds.length
    ? await prisma.shop.findMany({ where: { id: { in: shopIds }, isBlocked: { not: true } }, select: { id: true, name: true } })
    : [];
  const shopName = new Map(shops.map((s) => [s.id, s.name]));

  const products: EarnProduct[] = visible.map((p) => {
    const price = p.salePrice && p.salePrice > 0 && p.salePrice < p.price ? p.salePrice : p.price;
    const rate = Math.min(Number(p.affiliateCommission) || 0, 50);
    const name = p.shopId ? shopName.get(p.shopId) : undefined;
    return {
      _id: p.id,
      id: p.id,
      name: p.name,
      price: p.price,
      salePrice: p.salePrice,
      images: getSafeImageList(p.images),
      stock: p.stock,
      category: p.category,
      entityType: p.entityType,
      createdAt: p.createdAt.toISOString(),
      allowAffiliate: true as const,
      affiliateOpen: true as const,
      affiliateCommission: rate,
      earn: Math.round((price * rate) / 100),
      store: name ? { name } : undefined,
    };
  }).filter((p) => p.earn > 0 && hasStock(p));

  products.sort((a, b) => b.earn - a.earn);
  return {
    products: products.slice(0, limit),
    productCount: products.length,
    shopCount: new Set(visible.map((p) => p.shopId).filter(Boolean)).size,
    maxEarn: products[0]?.earn || 0,
  };
}

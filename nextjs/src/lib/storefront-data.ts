import { prisma } from '@/lib/prisma';
import { getSafeImageList } from '@/lib/image-url';
import { filterPublicLaunchProducts, publicProductWhere } from '@/lib/product-visibility';

/** /store каталог — /api/marketplace болон серверт урьдчилан рендерлэхэд хамтдаа ашиглана. */
export async function getMarketplaceItems(take = 60) {
  const products = await prisma.product.findMany({
    where: publicProductWhere(),
    take,
    orderBy: { createdAt: 'desc' },
  });
  return filterPublicLaunchProducts(products).map((p) => ({
    _id: p.id,
    id: p.id,
    type: 'product',
    name: p.name,
    title: p.name,
    price: p.price,
    salePrice: p.salePrice,
    description: p.description,
    category: p.category,
    emoji: p.emoji,
    images: getSafeImageList(p.images),
    stock: p.stock,
    rating: p.rating,
    reviewCount: p.reviewCount,
    isActive: p.isActive,
    createdAt: p.createdAt?.toISOString(),
  }));
}

export type MarketplaceItem = Awaited<ReturnType<typeof getMarketplaceItems>>[number];

/** Идэвхтэй баннерууд (нийтийн /api/banners/slot/[slot]-тай ижил шүүлт). */
export async function getActiveBanners(slot: string) {
  const now = new Date();
  return prisma.banner.findMany({
    where: { slot, status: 'ACTIVE', startsAt: { lte: now }, endsAt: { gte: now } },
    orderBy: { sortOrder: 'asc' },
    select: { id: true, title: true, imageUrl: true, imageMobile: true, linkUrl: true, altText: true, bgColor: true },
  });
}

export type ActiveBanner = Awaited<ReturnType<typeof getActiveBanners>>[number];

import { prisma } from '@/lib/prisma';
import { publicProductWhere } from '@/lib/product-visibility';
import { categoryPathInfo, normalizeMarketplaceCategory } from '@/lib/marketplaceCategories';

import type { CategoryCount } from '@/lib/category-links';
export { categoryHref, type CategoryCount } from '@/lib/category-links';

function rootOf(raw: string | null | undefined): string {
  if (!raw) return '';
  return categoryPathInfo(raw)?.rootKey || normalizeMarketplaceCategory(raw) || '';
}

/**
 * Үндсэн ангилал бүрт хэдэн бодит бараа (дэлгүүр), хэдэн идэвхтэй зар (зарын булан) байгааг тоолно.
 * Ангиллын дүрс/хуудас хаашаа хөтлөхийг үүгээр шийднэ — хоосон хуудас руу явуулахгүй.
 */
export async function getCategoryCounts(): Promise<Record<string, CategoryCount>> {
  const [productCats, feedCats] = await Promise.all([
    prisma.product.groupBy({ by: ['category'], where: publicProductWhere(), _count: { _all: true } }).catch(() => []),
    prisma.feedItem.groupBy({ by: ['category'], where: { status: 'active' }, _count: { _all: true } }).catch(() => []),
  ]);
  const out: Record<string, CategoryCount> = {};
  for (const r of productCats) {
    const k = rootOf(r.category);
    if (!k || k === 'adult') continue;
    (out[k] ||= { products: 0, listings: 0 }).products += r._count._all;
  }
  for (const r of feedCats) {
    const k = rootOf(r.category);
    if (!k || k === 'adult') continue;
    (out[k] ||= { products: 0, listings: 0 }).listings += r._count._all;
  }
  return out;
}

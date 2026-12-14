export type CategoryCount = { products: number; listings: number };

/** Ангиллын холбоос: бараа байвал дэлгүүр, зөвхөн зар байвал зарын булан */
export function categoryHref(key: string, c?: CategoryCount): string {
  if (c && c.products === 0 && c.listings > 0) return `/feed?category=${encodeURIComponent(key)}`;
  return `/store?category=${encodeURIComponent(key)}`;
}

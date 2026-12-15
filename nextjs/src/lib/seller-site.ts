import type { SellerProfile, Shop } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getSafeImageList, publicImageOrNull } from '@/lib/image-url';
import { filterPublicLaunchProducts, hasStock, publicProductWhere } from '@/lib/product-visibility';
import { isApprovedAffiliate } from '@/lib/affiliate-kyc';
import { affiliateOpenRate, affiliateReadyShopIds } from '@/lib/shop-trust';
import { loadShopSite, resolveShopSlug } from '@/lib/shop-site';
import { readShopTheme } from '@/lib/shop-theme';
import type { ShopSite } from '@/components/storefront/ShopSiteContext';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

/**
 * Борлуулагчийн дэлгүүрт байгаа барааны id:
 *  - SellerProduct мөр байвал түүний isApproved шийднэ (борлуулагч хассан / эзэн хассан бол false)
 *  - мөр байхгүй ч борлуулагч тухайн бараанаас холбоос авсан бол дэлгүүрт нь бий
 */
export async function sellerStoreProductIds(profile: Pick<SellerProfile, 'id' | 'userId'>): Promise<string[]> {
  const [rows, links] = await Promise.all([
    prisma.sellerProduct.findMany({ where: { sellerProfileId: profile.id }, select: { productId: true, isApproved: true }, orderBy: { sortOrder: 'asc' } }),
    prisma.affiliateLink.findMany({ where: { affiliateId: profile.userId }, select: { productId: true }, orderBy: { createdAt: 'desc' } }),
  ]).catch(() => [[], []] as const);
  const decided = new Map(rows.map((r) => [r.productId, r.isApproved]));
  const ids = new Set<string>();
  for (const r of rows) if (r.isApproved) ids.add(r.productId);
  for (const l of links) if (!decided.has(l.productId)) ids.add(l.productId);
  return [...ids].filter((id) => OBJECT_ID.test(id));
}

/** Борлуулагчийн дэлгүүрийн нийтэд харагдах бараа — зөвхөн одоо борлуулагчдад нээлттэй (дэлгүүр нь итгэлийн шаардлага хангасан) */
export async function sellerStoreProducts(profile: Pick<SellerProfile, 'id' | 'userId'>) {
  const ids = await sellerStoreProductIds(profile);
  if (ids.length === 0) return [];
  const rows = await prisma.product.findMany({
    where: publicProductWhere({ id: { in: ids } }),
    orderBy: { createdAt: 'desc' },
    take: 200,
  }).catch(() => []);
  const visible = filterPublicLaunchProducts(rows);
  const ready = await affiliateReadyShopIds(visible.map((p) => p.shopId));
  return visible
    // Дууссан барааг борлуулагчийн дэлгүүрт харуулахгүй
    .filter((p) => affiliateOpenRate(p, ready) !== undefined && hasStock(p))
    .map((p) => ({ ...p, _id: p.id, images: getSafeImageList(p.images), affiliateCommission: undefined, affiliateOpen: false }));
}

function sellerSiteInfo(profile: SellerProfile, viaHost: boolean): ShopSite {
  return {
    kind: 'seller',
    slug: profile.username,
    base: viaHost ? '' : `/s/${profile.username}`,
    name: profile.displayName || profile.username,
    logoUrl: publicImageOrNull(profile.avatar),
    primaryColor: '#16a34a',
    phone: '',
    email: '',
    location: '',
    footerText: '',
    theme: readShopTheme({}),
    announcement: '',
    hasBlog: false,
    about: (profile.bio || '').slice(0, 300),
    socials: [],
    hasFaq: false,
  };
}

/** Субдомайн / зам дээрх нэрээр батлагдсан борлуулагчийн дэлгүүр. Ижил нэртэй дэлгүүр байвал дэлгүүр давуу. */
export async function loadSellerSite(param: string): Promise<{ profile: SellerProfile; site: ShopSite } | null> {
  const slug = await resolveShopSlug(param);
  if (!slug || !/^[a-z0-9_.-]{3,40}$/i.test(slug)) return null;
  const profile = await prisma.sellerProfile.findUnique({ where: { username: slug.toLowerCase() } }).catch(() => null);
  if (!profile || !isApprovedAffiliate(profile)) return null;
  return { profile, site: sellerSiteInfo(profile, param === '_domain') };
}

export type AnySite =
  | { kind: 'shop'; shop: Shop; site: ShopSite }
  | { kind: 'seller'; profile: SellerProfile; site: ShopSite };

/** Дэлгүүрийн эсвэл борлуулагчийн сайт */
export async function loadAnySite(param: string): Promise<AnySite | null> {
  const shop = await loadShopSite(param);
  if (shop) return { kind: 'shop', ...shop };
  const seller = await loadSellerSite(param);
  return seller ? { kind: 'seller', ...seller } : null;
}

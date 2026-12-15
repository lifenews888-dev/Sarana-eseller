import { headers } from 'next/headers';
import { cleanStorefrontClaims } from '@/lib/honest-claims';
import type { Shop } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { districtLabel } from '@/lib/location/districtLabel';
import { publicImageOrNull } from '@/lib/image-url';
import { readShopTheme, type ShopTheme } from '@/lib/shop-theme';
import { readFaqs, readSocials, type Social } from '@/lib/shop-content';

/** Дэлгүүрийн вэбсайтын толгой/хөл болон доторх холбоосуудад хэрэгтэй нийтийн мэдээлэл. */
export type ShopSiteInfo = {
  slug: string;
  /** Сайтын доторх замын эхлэл: eseller.mn дээр "/s/slug", өөрийн домайн/дэд домайн дээр "" */
  base: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  phone: string;
  email: string;
  location: string;
  footerText: string;
  theme: ShopTheme;
  announcement: string;
  /** Нийтэлсэн нийтлэл байгаа эсэх — толгойд "Нийтлэл" цэс */
  hasBlog: boolean;
  about: string;
  socials: Social[];
  hasFaq: boolean;
};

/**
 * Өөрийн домайн (shop.mn) эсвэл дэд домайн (shop.eseller.mn)-ээр ирсэн хүсэлт proxy-оор "/s/_domain/…" болж ирнэ.
 * Хост → баталгаажсан домайн → дэлгүүрийн slug.
 */
export async function resolveShopSlug(shopSlug: string): Promise<string | null> {
  if (shopSlug !== '_domain') return shopSlug;
  const h = await headers();
  const host = (h.get('x-shop-host') || h.get('host') || '').toLowerCase().split(':')[0].replace(/^www\./, '');
  if (!host) return null;
  const sub = host.match(/^([a-z0-9][a-z0-9-]*)\.eseller\.mn$/);
  if (sub) return sub[1];
  const rec = await prisma.shopDomain.findFirst({
    where: { domain: host, verified: true },
    select: { shop: { select: { slug: true, storefrontSlug: true } } },
  }).catch(() => null);
  return rec?.shop ? (rec.shop.storefrontSlug || rec.shop.slug) : null;
}

export function shopSiteInfo(shop: Shop, viaHost: boolean, hasBlog = false): ShopSiteInfo {
  const cfg = cleanStorefrontClaims((shop.storefrontConfig || {}) as Record<string, unknown>);
  const contact = (cfg.contactInfo || {}) as Record<string, string>;
  const s = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const slug = shop.storefrontSlug || shop.slug;
  return {
    slug,
    base: viaHost ? '' : `/s/${slug}`,
    name: shop.name,
    logoUrl: publicImageOrNull(cfg.logoUrl) || publicImageOrNull(shop.logo),
    primaryColor: s(cfg.primaryColor) || '#E8242C',
    phone: s(contact.phone) || shop.phone || '',
    email: s(contact.email),
    location: [districtLabel(shop.district), s(contact.address) || shop.address || ''].filter(Boolean).join(', '),
    footerText: s(cfg.footerText),
    theme: readShopTheme(cfg),
    announcement: cfg.showAnnouncement === true ? s(cfg.announcement) : '',
    hasBlog,
    about: s(cfg.heroSubtitle) || s(cfg.description).slice(0, 300),
    socials: readSocials(cfg),
    hasFaq: readFaqs(cfg).length > 0,
  };
}

/** /s/[shopSlug]/… хуудсуудад: дэлгүүр + сайтын мэдээлэл. Хаагдсан/олдоогүй бол null. */
export async function loadShopSite(shopSlugParam: string): Promise<{ shop: Shop; site: ShopSiteInfo } | null> {
  const slug = await resolveShopSlug(shopSlugParam);
  if (!slug) return null;
  const shop = await prisma.shop.findFirst({
    where: { OR: [{ slug }, { storefrontSlug: slug }] },
  }).catch(() => null);
  if (!shop || shop.isBlocked) return null;
  const posts = await prisma.shopPost.count({ where: { shopId: shop.id, published: true } }).catch(() => 0);
  return { shop, site: shopSiteInfo(shop, shopSlugParam === '_domain', posts > 0) };
}

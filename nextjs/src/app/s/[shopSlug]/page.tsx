import { notFound, redirect } from 'next/navigation';
import { headers } from 'next/headers';
import { shopProductWhere } from '@/lib/shop-products';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getShopBySlug } from '@/lib/shop-data';
import { SERVICE_INDUSTRIES } from '@/lib/types/service';
import ServiceProfileClient from '@/components/service-profile/ServiceProfileClient';
import StorefrontClient from '@/components/storefront/StorefrontClient';
import { storefrontCover, storefrontPaymentFacts, toPublicShop } from '@/lib/storefront-public';

type Props = { params: Promise<{ shopSlug: string }> };

/**
 * Өөрийн домайн (shop.mn) эсвэл дэд домайн (shop.eseller.mn)-ээр ирсэн хүсэлт proxy-оор "/s/_domain" болж ирнэ.
 * Хост → баталгаажсан домайн → дэлгүүрийн slug.
 */
async function resolveSlug(shopSlug: string): Promise<string | null> {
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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shopSlug = await resolveSlug((await params).shopSlug);
  if (!shopSlug) return { title: 'eseller.mn' };

  try {
    const shop = await prisma.shop.findFirst({
      where: { OR: [{ slug: shopSlug }, { storefrontSlug: shopSlug }] },
      select: { name: true, address: true, logo: true, industry: true, slug: true, storefrontConfig: true },
    });
    if (!shop) return { title: 'Олдсонгүй — eseller.mn' };

    // SEO табын гарчиг/тайлбар (өмнө нь хадгалагддаг ч хэрэглэгддэггүй байв)
    const cfg = (shop.storefrontConfig || {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
    const title = s(cfg.metaTitle) || `${shop.name} — eseller.mn`;
    const description = (s(cfg.metaDescription) || s(cfg.description) || shop.address || shop.name).slice(0, 300);
    const image = s(cfg.coverImage) || s(cfg.logoUrl) || shop.logo || '';
    return {
      title,
      description,
      alternates: { canonical: `https://eseller.mn/s/${shop.slug}` },
      openGraph: {
        title,
        description,
        url: `https://eseller.mn/s/${shop.slug}`,
        images: image ? [{ url: image }] : [],
      },
    };
  } catch {
    return { title: 'eseller.mn' };
  }
}

export default async function ShopProfilePage({ params }: Props) {
  const shopSlug = await resolveSlug((await params).shopSlug);
  if (!shopSlug) notFound();

  // Find the shop — simplified query to avoid relation issues
  let shop;
  try {
    shop = await prisma.shop.findFirst({
      where: { OR: [{ slug: shopSlug }, { storefrontSlug: shopSlug }] },
    });
  } catch (e) {
    console.error('[/s/ page] DB error:', (e as Error).message);
    notFound();
  }

  // Хаагдсан дэлгүүрийг нийтэд харуулахгүй
  if (!shop || shop.isBlocked) notFound();

  // Detect service shop by industry
  const serviceIndustries = ['salon', 'service', 'clinic', 'gym', 'spa', 'beauty'];
  const isService = serviceIndustries.includes(shop.industry || '');

  if (isService) {
    const data = await getShopBySlug(shopSlug);
    if (!data) notFound();
    return <ServiceProfileClient data={data} />;
  }

  // Product-type shop → StorefrontClient
  const productWhere = await shopProductWhere(shop);
  const [products, totalProducts] = await Promise.all([
    prisma.product.findMany({ where: productWhere, take: 60, orderBy: { createdAt: 'desc' } }),
    prisma.product.count({ where: productWhere }),
  ]);
  const workingHours = await prisma.workingHours
    .findMany({ where: { shopId: shop.id }, select: { dayOfWeek: true, openTime: true, closeTime: true, isClosed: true }, orderBy: { dayOfWeek: 'asc' } })
    .catch(() => []);

  const clientProducts = products.map(p => ({ ...p, _id: p.id }));

  return (
    <StorefrontClient
      shop={JSON.parse(JSON.stringify(toPublicShop(shop)))}
      products={JSON.parse(JSON.stringify(clientProducts))}
      totalProducts={totalProducts}
      payment={storefrontPaymentFacts(shop)}
      coverImage={storefrontCover(shop)}
      workingHours={workingHours}
    />
  );
}

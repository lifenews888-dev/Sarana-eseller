import { notFound, redirect } from 'next/navigation';
import { shopProductWhere } from '@/lib/shop-products';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import { getShopBySlug } from '@/lib/shop-data';
import { SERVICE_INDUSTRIES } from '@/lib/types/service';
import ServiceProfileClient from '@/components/service-profile/ServiceProfileClient';
import StorefrontClient from '@/components/storefront/StorefrontClient';
import { resolveShopSlug as resolveSlug } from '@/lib/shop-site';
import { loadSellerSite, sellerStoreProducts } from '@/lib/seller-site';
import SellerStoreHome from '@/components/storefront/SellerStoreHome';
import { postExcerpt } from '@/lib/shop-posts';
import { storefrontCover, storefrontPaymentFacts, toPublicShop } from '@/lib/storefront-public';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const shopSlug = await resolveSlug((await params).shopSlug);
  if (!shopSlug) return { title: 'eseller.mn' };

  try {
    const shop = await prisma.shop.findFirst({
      where: { OR: [{ slug: shopSlug }, { storefrontSlug: shopSlug }] },
      select: { name: true, address: true, logo: true, industry: true, slug: true, storefrontConfig: true },
    });
    if (!shop) {
      const seller = await loadSellerSite((await params).shopSlug);
      if (!seller) return { title: 'Олдсонгүй — eseller.mn' };
      const title = seller.site.name;
      const description = seller.site.about || `${seller.site.name} — баталгаажсан дэлгүүрүүдийн сонгосон бараа`;
      return { title: { absolute: title }, description, openGraph: { title, description, images: seller.site.logoUrl ? [{ url: seller.site.logoUrl }] : [] } };
    }

    // SEO табын гарчиг/тайлбар (өмнө нь хадгалагддаг ч хэрэглэгддэггүй байв)
    const cfg = (shop.storefrontConfig || {}) as Record<string, unknown>;
    const s = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '');
    const title = s(cfg.metaTitle) || shop.name;
    const description = (s(cfg.metaDescription) || s(cfg.description) || shop.address || shop.name).slice(0, 300);
    const image = s(cfg.coverImage) || s(cfg.logoUrl) || shop.logo || '';
    return {
      // Дэлгүүрийн сайтын табын гарчиг зөвхөн дэлгүүрийн нэрээр (" | Eseller.mn" загвар нэмэгдэхгүй)
      title: { absolute: title },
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
  const slugParam = (await params).shopSlug;
  const shopSlug = await resolveSlug(slugParam);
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

  // Ижил нэртэй дэлгүүр байхгүй бол батлагдсан борлуулагчийн дэлгүүр
  if (!shop) {
    const seller = await loadSellerSite(slugParam);
    if (!seller) notFound();
    const products = await sellerStoreProducts(seller.profile);
    return (
      <SellerStoreHome
        site={seller.site}
        products={JSON.parse(JSON.stringify(products))}
        shopCount={new Set(products.map((p) => p.shopId).filter(Boolean)).size}
      />
    );
  }
  // Хаагдсан дэлгүүрийг нийтэд харуулахгүй
  if (shop.isBlocked) notFound();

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
  // Нүүрэнд сүүлийн 3 нийтлэл
  const posts = await prisma.shopPost
    .findMany({ where: { shopId: shop.id, published: true }, orderBy: { publishedAt: 'desc' }, take: 3, select: { id: true, title: true, excerpt: true, content: true, coverImage: true, publishedAt: true } })
    .catch(() => []);
  const postCards = posts.map((p) => ({ id: p.id, title: p.title, excerpt: postExcerpt(p, 140), coverImage: p.coverImage, publishedAt: p.publishedAt?.toISOString() || null }));

  return (
    <StorefrontClient
      shop={JSON.parse(JSON.stringify(toPublicShop(shop)))}
      products={JSON.parse(JSON.stringify(clientProducts))}
      totalProducts={totalProducts}
      payment={storefrontPaymentFacts(shop)}
      coverImage={storefrontCover(shop)}
      workingHours={workingHours}
      posts={postCards}
      base={slugParam === '_domain' ? '' : `/s/${shop.storefrontSlug || shop.slug}`}
    />
  );
}

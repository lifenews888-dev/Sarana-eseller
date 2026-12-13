import { notFound } from 'next/navigation';
import { shopProductWhere } from '@/lib/shop-products';
import { prisma } from '@/lib/prisma';
import StorefrontClient from '@/components/storefront/StorefrontClient';
import { storefrontCover, storefrontPaymentFacts, toPublicShop } from '@/lib/storefront-public';

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const shop = await prisma.shop.findFirst({
    where: { OR: [{ storefrontSlug: slug }, { slug }] },
  });
  if (!shop) return {};
  return {
    title: `${shop.name} — eseller.mn`,
    description: shop.address || `${shop.name} дэлгүүр`,
    openGraph: { title: shop.name, images: shop.logo ? [shop.logo] : [] },
  };
}

export default async function StorefrontPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;

  const shop = await prisma.shop.findFirst({
    where: { OR: [{ storefrontSlug: slug }, { slug }] },
  });

  // Хаагдсан дэлгүүрийг нийтэд харуулахгүй
  if (!shop || shop.isBlocked) notFound();

  const productWhere = await shopProductWhere(shop);
  const [products, totalProducts] = await Promise.all([
    prisma.product.findMany({ where: productWhere, take: 60, orderBy: { createdAt: 'desc' } }),
    prisma.product.count({ where: productWhere }),
  ]);
  const workingHours = await prisma.workingHours
    .findMany({ where: { shopId: shop.id }, select: { dayOfWeek: true, openTime: true, closeTime: true, isClosed: true }, orderBy: { dayOfWeek: 'asc' } })
    .catch(() => []);

  // Map Prisma `id` to `_id` for client compatibility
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

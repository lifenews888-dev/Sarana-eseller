import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import JsonLdScript from '@/components/shared/JsonLdScript';
import ProductDetailClient, { type DetailProduct } from '@/components/product/ProductDetailClient';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import type { Product } from '@/lib/api';
import { getSafeImageList } from '@/lib/image-url';
import { shopProductWhere } from '@/lib/shop-products';
import { loadAnySite, sellerStoreProducts, type AnySite } from '@/lib/seller-site';
import SellerRefBeacon from '@/components/storefront/SellerRefBeacon';
import { buildProductJsonLd, isValidObjectId, loadProductDetail } from '@/lib/product-detail';

type Props = { params: Promise<{ shopSlug: string; id: string }> };

/** Энэ сайтын барааны хүрээ: дэлгүүр бол өөрийн бараа, борлуулагч бол дэлгүүрт нь нэмсэн (нээлттэй) бараа */
async function siteScope(loaded: AnySite): Promise<Prisma.ProductWhereInput> {
  if (loaded.kind === 'shop') return shopProductWhere(loaded.shop);
  const ids = (await sellerStoreProducts(loaded.profile)).map((p) => p.id);
  return { id: { in: ids } };
}

/** Бараа энэ сайтынх мөн эсэх (өөр барааг энэ сайтын брэндээр харуулахгүй) */
async function belongs(loaded: AnySite, id: string) {
  if (!isValidObjectId(id)) return false;
  const where = await siteScope(loaded);
  return (await prisma.product.count({ where: { AND: [where, { id }] } }).catch(() => 0)) > 0;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shopSlug, id } = await params;
  const loaded = await loadAnySite(shopSlug);
  if (!loaded || !(await belongs(loaded, id))) return { title: 'Олдсонгүй' };
  const product = await prisma.product.findUnique({
    where: { id },
    select: { name: true, description: true, images: true },
  }).catch(() => null);
  if (!product) return { title: 'Олдсонгүй' };
  const url = `https://eseller.mn/s/${loaded.site.slug}/p/${id}`;
  const description = product.description?.slice(0, 160) || product.name;
  return {
    // Дэлгүүрийн сайт дээр гарчиг нь дэлгүүрийн нэрээр (eseller.mn биш)
    title: { absolute: `${product.name} — ${loaded.site.name}` },
    description,
    alternates: { canonical: url },
    openGraph: { title: product.name, description, url, images: getSafeImageList(product.images)?.slice(0, 1) },
  };
}

export default async function ShopProductPage({ params }: Props) {
  const { shopSlug, id } = await params;
  const loaded = await loadAnySite(shopSlug);
  if (!loaded) notFound();
  if (!(await belongs(loaded, id))) notFound();

  const data = await loadProductDetail(id, { relatedScope: await siteScope(loaded) });
  if (!data) notFound();
  const { product, clientProduct, relatedProducts, relatedTitle, safeImages } = data;

  return (
    <ShopSiteShell site={loaded.site}>
      {loaded.kind === 'seller' && <SellerRefBeacon code={loaded.site.slug} />}
      <JsonLdScript
        id={`product-jsonld-${product.id}`}
        data={buildProductJsonLd({ ...product, images: safeImages }, `https://eseller.mn/s/${loaded.site.slug}/p/${product.id}`)}
      />
      <ProductDetailClient product={clientProduct as unknown as DetailProduct} relatedProducts={relatedProducts as unknown as Product[]} relatedTitle={relatedTitle} />
    </ShopSiteShell>
  );
}

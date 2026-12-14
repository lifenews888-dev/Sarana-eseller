import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import JsonLdScript from '@/components/shared/JsonLdScript';
import ProductDetailClient, { type DetailProduct } from '@/components/product/ProductDetailClient';
import type { Product } from '@/lib/api';
import type { Metadata } from 'next';
import { getSafeImageList } from '@/lib/image-url';
import { isPublicLaunchProduct } from '@/lib/product-visibility';
import { buildProductJsonLd, isValidObjectId, loadProductDetail } from '@/lib/product-detail';

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  // Зохиомол (demo) бараа харуулахгүй.
  if (!isValidObjectId(id)) return { title: 'Олдсонгүй' };

  let product;
  try {
    product = await prisma.product.findUnique({
      where: { id },
      select: { name: true, description: true, images: true, price: true, salePrice: true, isActive: true, isDemo: true },
    });
  } catch { return { title: 'Олдсонгүй' }; }
  if (!product || !isPublicLaunchProduct(product)) return { title: 'Олдсонгүй' };
  return {
    title: `${product.name} - eseller.mn`,
    description: product.description?.slice(0, 160) || product.name,
    openGraph: {
      title: product.name,
      description: product.description?.slice(0, 160) || product.name,
      images: getSafeImageList(product.images)?.slice(0, 1),
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { id } = await params;
  const data = await loadProductDetail(id);
  if (!data) notFound();
  const { product, clientProduct, relatedProducts, relatedTitle, safeImages } = data;

  return (
    <>
      <JsonLdScript id={`product-jsonld-${product.id}`} data={buildProductJsonLd({ ...product, images: safeImages })} />
      <ProductDetailClient product={clientProduct as unknown as DetailProduct} relatedProducts={relatedProducts as unknown as Product[]} relatedTitle={relatedTitle} />
    </>
  );
}

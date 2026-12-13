import { notFound } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import JsonLdScript from '@/components/shared/JsonLdScript';
import ProductDetailClient, { type DetailProduct } from '@/components/product/ProductDetailClient';
import type { Product } from '@/lib/api';
import type { Metadata } from 'next';
import { DEMO_PRODUCTS } from '@/lib/utils';
import { getSafeImageList, getSafeImageUrl, publicImageOrNull } from '@/lib/image-url';
import { filterPublicLaunchProducts, isPublicLaunchProduct, publicProductWhere } from '@/lib/product-visibility';
import { shopProductWhere } from '@/lib/shop-products';
import { storefrontPaymentFacts } from '@/lib/storefront-public';
import { isDemoMode } from '@/lib/payment/qpay';

type DemoProduct = (typeof DEMO_PRODUCTS)[number] & { images?: string[] };

interface Props {
  params: Promise<{ id: string }>;
}

function isValidObjectId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}

function demoProduct(id: string) {
  return (DEMO_PRODUCTS as DemoProduct[]).find((product) => product._id === id) || null;
}

function demoDetailProduct(product: NonNullable<ReturnType<typeof demoProduct>>) {
  const images = getSafeImageList(product.images || []);

  return {
    ...product,
    id: product._id,
    _id: product._id,
    images,
    media: images.map((url: string, sortOrder: number) => ({
      id: `${product._id}-${sortOrder}`,
      type: 'IMAGE' as const,
      url,
      sortOrder,
    })),
    entityType: 'STORE',
    categoryRef: product.category ? { name: product.category } : null,
    user: product.store
      ? { id: 'demo-seller', _id: 'demo-seller', name: product.store.name, username: 'demo', phone: null }
      : null,
  };
}

function demoRelatedProducts(id: string) {
  return (DEMO_PRODUCTS as DemoProduct[])
    .filter((product) => product._id !== id)
    .slice(0, 4)
    .map((product) => ({
      ...product,
      id: product._id,
      _id: product._id,
      images: product.images || [],
    }));
}

interface ProductJsonLdInput {
  id: string;
  name: string;
  description?: string | null;
  images?: string[] | null;
  price: number;
  salePrice?: number | null;
  stock?: number | null;
  rating?: number | null;
  reviewCount?: number | null;
}

function buildProductJsonLd(product: ProductJsonLdInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description || product.name,
    image: product.images?.[0] || undefined,
    offers: {
      '@type': 'Offer',
      price: product.salePrice || product.price,
      priceCurrency: 'MNT',
      availability: (product.stock ?? 0) > 0
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      url: `https://eseller.mn/product/${product.id}`,
    },
    ...(product.rating ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: product.rating,
        reviewCount: product.reviewCount || 1,
      },
    } : {}),
  };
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
  if (!isValidObjectId(id)) notFound();

  let product;
  try {
    product = await prisma.product.findUnique({
      where: { id },
      include: {
        categoryRef: true,
        shop: { select: { id: true, name: true, slug: true, logo: true } },
        user: {
          select: {
            name: true,
            id: true,
            username: true,
            phone: true,
            shops: {
              select: { id: true, name: true },
              orderBy: { createdAt: 'asc' },
              take: 1,
            },
          },
        },
      },
    });
  } catch { notFound(); }

  if (!product || !isPublicLaunchProduct(product)) notFound();

  const media = await prisma.entityMedia.findMany({
    where: { productId: id },
    orderBy: { sortOrder: 'asc' },
  });

  let related = product.categoryId
    ? await prisma.product.findMany({
        where: publicProductWhere({
          categoryId: product.categoryId,
          id: { not: id },
        }),
        take: 4,
        orderBy: { createdAt: 'desc' },
      })
    : [];

  if (related.length < 4) {
    const fallback = await prisma.product.findMany({
      where: publicProductWhere({
        id: { notIn: [id, ...related.map(r => r.id)] },
      }),
      take: 4 - related.length,
      orderBy: { createdAt: 'desc' },
    });
    related = [...related, ...fallback];
  }

  const resolvedShopId =
    product.shopId ||
    product.shop?.id ||
    product.user?.shops?.[0]?.id ||
    null;

  // Худалдагч дэлгүүрийн нийтийн мэдээлэл (лого, холбоос, барааны тоо) — итгэл төрүүлэх карт
  const sellerShopRecord = resolvedShopId
    ? await prisma.shop.findUnique({ where: { id: resolvedShopId } }).catch(() => null)
    : null;
  const sellerShop = sellerShopRecord && !sellerShopRecord.isBlocked
    ? {
        slug: sellerShopRecord.storefrontSlug || sellerShopRecord.slug,
        name: sellerShopRecord.name,
        logo: publicImageOrNull((sellerShopRecord.storefrontConfig as Record<string, unknown> | null)?.logoUrl) || publicImageOrNull(sellerShopRecord.logo),
        productCount: await prisma.product.count({ where: await shopProductWhere(sellerShopRecord) }).catch(() => 0),
        joinedAt: sellerShopRecord.createdAt.toISOString(),
        verified: sellerShopRecord.locationStatus === 'verified',
      }
    : null;
  const facts = sellerShopRecord ? storefrontPaymentFacts(sellerShopRecord) : { escrow: !isDemoMode(), bank: false, qpayQr: false, ebarimt: false };
  const purchase = { escrow: facts.escrow, direct: facts.bank || facts.qpayQr };

  const safeImages = getSafeImageList(product.images);
  const clientProduct = {
    sellerShop,
    purchase,
    ...product,
    _id: product.id,
    affiliateCommission: undefined,
    shopId: resolvedShopId,
    shop: product.shop
      ? { ...product.shop, _id: product.shop.id }
      : resolvedShopId
        ? { id: resolvedShopId, _id: resolvedShopId, name: product.user?.name }
        : null,
    images: safeImages,
    media: media.map(m => ({
      id: m.id,
      type: m.type as 'IMAGE' | 'VIDEO' | 'VIRTUAL_TOUR' | 'FLOOR_PLAN',
      url: getSafeImageUrl(m.url),
      thumbnail: m.thumbnail ? getSafeImageUrl(m.thumbnail) : m.thumbnail,
      caption: m.caption,
      sortOrder: m.sortOrder,
    })),
    user: product.user ? { ...product.user, _id: product.user.id } : null,
  };

  const relatedProducts = filterPublicLaunchProducts(related).map(r => ({
    ...r,
    _id: r.id,
    affiliateCommission: undefined,
    images: getSafeImageList(r.images),
  }));

  return (
    <>
      <JsonLdScript id={`product-jsonld-${product.id}`} data={buildProductJsonLd({ ...product, images: safeImages })} />
      <ProductDetailClient product={clientProduct as unknown as DetailProduct} relatedProducts={relatedProducts as unknown as Product[]} />
    </>
  );
}

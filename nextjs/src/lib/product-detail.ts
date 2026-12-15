import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { getSafeImageList, getSafeImageUrl, publicImageOrNull } from '@/lib/image-url';
import { filterPublicLaunchProducts, isPublicLaunchProduct, publicProductWhere } from '@/lib/product-visibility';
import { shopProductWhere } from '@/lib/shop-products';
import { storefrontPaymentFacts } from '@/lib/storefront-public';
import { isDemoMode } from '@/lib/payment/qpay';
import { affiliateOpenRate, affiliateReadyShopIds, shopReliability } from '@/lib/shop-trust';

export function isValidObjectId(id: string): boolean {
  return /^[a-f\d]{24}$/i.test(id);
}

export interface ProductJsonLdInput {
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

export function buildProductJsonLd(product: ProductJsonLdInput, url?: string): Record<string, unknown> {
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
      url: url || `https://eseller.mn/product/${product.id}`,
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

const SELLER_KIND_LABEL: Record<string, string> = { producer: 'Үйлдвэрлэгч', herder: 'Малчин', craft: 'Гар урлал', wholesale: 'Бөөний худалдаа' };

/** Барааны дэлгэрэнгүй хуудсанд хэрэгтэй өгөгдөл (eseller.mn/product/:id ба дэлгүүрийн сайтын /p/:id). Олдохгүй бол null. */
export async function loadProductDetail(id: string, opts: { relatedScope?: Prisma.ProductWhereInput } = {}) {
  if (!isValidObjectId(id)) return null;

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
  } catch { return null; }

  if (!product || !isPublicLaunchProduct(product)) return null;

  const media = await prisma.entityMedia.findMany({
    where: { productId: id },
    orderBy: { sortOrder: 'asc' },
  });

  // Дэлгүүрийн вэбсайт дээр "ижил төстэй" бараа зөвхөн тухайн дэлгүүрээс
  const scope = (w: Prisma.ProductWhereInput): Prisma.ProductWhereInput =>
    opts.relatedScope ? { AND: [opts.relatedScope, publicProductWhere(w)] } : publicProductWhere(w);
  // Санал болгох бараа: эхлээд ижил ангилал, дараа нь ижил дэлгүүр, эцэст нь шинэ бараа.
  // Гарчиг нь бодит эх сурвалжийг илэрхийлнэ — ангилал өөр барааг "Ижил төстэй" гэж нэрлэхгүй.
  const taken = new Set<string>([id]);
  const pick = async (w: Prisma.ProductWhereInput, n: number) => {
    if (n <= 0) return [];
    const rows = await prisma.product.findMany({
      where: scope({ ...w, id: { notIn: [...taken] } }),
      take: n,
      orderBy: { createdAt: 'desc' },
    }).catch(() => []);
    rows.forEach((r) => taken.add(r.id));
    return rows;
  };
  const similar = [
    ...(product.categoryId ? await pick({ categoryId: product.categoryId }, 4) : []),
  ];
  if (similar.length < 4 && product.category && product.category !== 'other') {
    similar.push(...await pick({ category: product.category }, 4 - similar.length));
  }
  const ownerShopId = product.shopId || product.shop?.id || product.user?.shops?.[0]?.id || null;
  const fromShop = ownerShopId && !opts.relatedScope ? await pick({ shopId: ownerShopId }, 4 - similar.length) : [];
  const newest = await pick({}, 4 - similar.length - fromShop.length);
  const related = [...similar, ...fromShop, ...newest];
  const relatedTitle =
    similar.length === related.length ? 'Ижил төстэй бараа'
      : fromShop.length === related.length ? 'Энэ дэлгүүрийн бусад бараа'
        : newest.length === related.length ? (opts.relatedScope ? 'Бусад бараа' : 'Шинэ бараа')
          : 'Танд санал болгох';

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
        // Дэлгүүрийн амласан хүргэлтийн хугацаа ба бодит захиалгаас тооцсон найдвартай байдал
        // Хэн зардаг вэ — Малчин, Үйлдвэрлэгч, Гар урлал, Бөөний (нээх үед сонгосон)
        kind: SELLER_KIND_LABEL[String(((sellerShopRecord.storefrontConfig || {}) as Record<string, unknown>).sellerKind || '')] || null,
        deliveryDaysUB: sellerShopRecord.deliveryDaysUB ?? null,
        deliveryDaysAimag: sellerShopRecord.deliveryDaysAimag ?? null,
        reliability: await shopReliability(sellerShopRecord.id).catch(() => null),
      }
    : null;
  const readyShops = await affiliateReadyShopIds([resolvedShopId, ...related.map((r) => r.shopId)]);
  const rawRate = Number(product.affiliateCommission) || 0;
  const facts = sellerShopRecord ? storefrontPaymentFacts(sellerShopRecord) : { escrow: !isDemoMode(), bank: false, qpayQr: false, ebarimt: false };
  const purchase = { escrow: facts.escrow, direct: facts.bank || facts.qpayQr };

  const safeImages = getSafeImageList(product.images);
  const clientProduct = {
    sellerShop,
    purchase,
    ...product,
    _id: product.id,
    // Борлуулагчид нээсэн бол шимтгэлийн хувь (борлуулагч хэдийг олохыг харуулна), үгүй бол нуух
    affiliateCommission: affiliateOpenRate({ ...product, shopId: resolvedShopId }, readyShops),
    // Эзэнд: борлуулагчдад нээсэн эсэх, дэлгүүр шаардлага хангасан эсэх
    affiliateSetup: { open: Boolean(product.allowAffiliate && rawRate > 0), rate: Math.min(rawRate, 50), shopReady: Boolean(resolvedShopId && readyShops.has(resolvedShopId)) },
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
    affiliateOpen: affiliateOpenRate(r, readyShops) !== undefined,
    affiliateCommission: affiliateOpenRate(r, readyShops),
    images: getSafeImageList(r.images),
  }));

  return { product, clientProduct, relatedProducts, relatedTitle, safeImages, resolvedShopId };
}

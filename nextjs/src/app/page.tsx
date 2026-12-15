import { prisma } from '@/lib/prisma';
import { isPublicShopName, isSellableProduct, normalizePublicPricing, publicProductWhere, inStockWhere } from '@/lib/product-visibility';
import { getEffectiveUnitPrice } from '@/lib/utils';
import { categoryLabel } from '@/lib/marketplaceCategories';

// Нүүр хуудсыг build үед нэг удаа үүсгээд орхихгүй — 60 секунд тутамд шинэ бараа/зарыг татна.
export const revalidate = 60;
import { Lock, Megaphone, Store } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';
import HeroSearch from '@/components/home/HeroSearch';
import HeroVideoSlider from '@/components/home/HeroVideoSlider';
import CategoryIcons from '@/components/home/CategoryIcons';
import FeedPreview from '@/components/home/FeedPreview';
import PromoSection from '@/components/home/PromoSection';
import FeaturedShops from '@/components/home/FeaturedShops';
import HomeNewProducts from '@/components/home/HomeNewProducts';
import HomeEarnSection from '@/components/home/HomeEarnSection';
import { getEarnCatalog } from '@/lib/earn-catalog';
import { affiliateOpenRate, affiliateReadyShopIds } from '@/lib/shop-trust';
import { getCategoryCounts, type CategoryCount } from '@/lib/category-counts';
import { getSafeImageList } from '@/lib/image-url';
import type { Product } from '@/lib/api';
import GoldPromoBanner from '@/components/home/GoldPromoBanner';
import SellerSection from '@/components/home/SellerSection';
import StatsBar from '@/components/home/StatsBar';
import LiveSection from '@/components/LiveSection';
import { SocialFeedSection } from '@/components/SocialFeedSection';
import { HerderSection } from '@/components/HerderSection';

const KNOWN_BAD_IMAGE_REPLACEMENTS: Record<string, string> = {
  'https://images.unsplash.com/photo-1696446702183-cbd29e23b9c0?w=800':
    'https://images.unsplash.com/photo-1601784551446-20c9e07cdbdb?w=800',
  'https://images.unsplash.com/photo-1695048133142-1a20484429be?w=800':
    'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?w=800',
};

function publicImageUrl(url?: string | null) {
  if (!url) return null;
  const value = url.trim();
  const replacement = KNOWN_BAD_IMAGE_REPLACEMENTS[value];
  if (replacement) return replacement;
  if (value.startsWith('/')) return value;

  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? value : null;
  } catch {
    return null;
  }
}

async function getHomeData() {
  try {
    const [
      feedPosts, shops, products,
      heroBanners, sections,
      featuredProductRows, featuredShopRows, configs,
    ] = await Promise.all([
      prisma.feedItem.findMany({
        where: { status: 'active' },
        orderBy: { createdAt: 'desc' },
        take: 8,
        include: { media: true },
      }),
      prisma.shop.findMany({
        where: { isBlocked: false, isDemo: false },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.product.findMany({
        where: publicProductWhere({ salePrice: { not: null } }),
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      prisma.heroBanner.findMany({
        where: { isActive: true },
        orderBy: { order: 'asc' },
      }),
      prisma.homepageSection.findMany({
        orderBy: { order: 'asc' },
      }),
      prisma.featuredProduct.findMany({
        where: { isActive: true },
        orderBy: { order: 'asc' },
      }),
      prisma.featuredShop.findMany({
        where: { isActive: true },
        orderBy: { order: 'asc' },
      }),
      prisma.homepageConfig.findMany(),
    ]);

    // Нүүрний "Шинэ бараа": бүх дэлгүүрийн хамгийн сүүлийн бодит бараа
    const newRows = await prisma.product.findMany({
      where: publicProductWhere(),
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { shop: { select: { name: true } } },
    }).catch(() => []);
    const readyShops = await affiliateReadyShopIds(newRows.map((p) => p.shopId));
    const newProducts = newRows
      .filter(isSellableProduct)
      .map((p) => normalizePublicPricing(p))
      .filter((p) => getSafeImageList(p.images).length > 0)
      .slice(0, 10)
      .map((p) => JSON.parse(JSON.stringify({
        _id: p.id, id: p.id, name: p.name, price: p.price, salePrice: p.salePrice, images: getSafeImageList(p.images),
        stock: p.stock, rating: p.rating, reviewCount: p.reviewCount, createdAt: p.createdAt,
        affiliateOpen: affiliateOpenRate(p, readyShops) !== undefined, affiliateCommission: affiliateOpenRate(p, readyShops) ?? 0,
        store: { name: (p as { shop?: { name?: string } | null }).shop?.name || '' },
      })) as Product);

    // Бараа/зартай үндсэн ангиллууд (бараа, зарыг тусад нь тоолно — дүрс хаашаа хөтлөхийг шийднэ)
    const categoryCounts = await getCategoryCounts().catch(() => ({} as Record<string, CategoryCount>));
    const activeCategoryKeys = Object.entries(categoryCounts)
      .sort((x, y) => (y[1].products + y[1].listings) - (x[1].products + x[1].listings))
      .map(([k]) => k);

    // Map feedItems
    const mappedPosts = feedPosts.map((p) => ({
      id: p.id,
      title: p.title,
      price: p.price,
      district: p.district,
      media: p.media,
      category: p.category ? { name: categoryLabel(p.category) } : null,
    }));

    // Дэлгүүр бүрийн бодит барааны тоо — 0 бараатай, тест нэртэй дэлгүүрийг
    // "Онцлох" хэсэгт гаргахгүй.
    const candidateShopIds = Array.from(new Set([
      ...shops.map((s) => s.id),
      ...featuredShopRows.map((f) => f.shopId),
    ]));
    const productCounts = candidateShopIds.length
      ? await prisma.product.groupBy({
          by: ['shopId'],
          where: { AND: [{ shopId: { in: candidateShopIds }, isActive: true, isDemo: false }, inStockWhere] },
          _count: { _all: true },
        })
      : [];
    const countByShop = new Map(productCounts.map((c) => [c.shopId, c._count._all]));
    // Дэлгүүрийн картад харуулах барааны 3 зураг
    const thumbRows = candidateShopIds.length
      ? await prisma.product.findMany({
          where: { shopId: { in: candidateShopIds }, isActive: true, isDemo: false },
          orderBy: { createdAt: 'desc' },
          take: 200,
          select: { shopId: true, images: true },
        }).catch(() => [])
      : [];
    const thumbsByShop = new Map<string, string[]>();
    for (const r of thumbRows) {
      if (!r.shopId) continue;
      const img = getSafeImageList(r.images)[0];
      if (!img) continue;
      const list = thumbsByShop.get(r.shopId) || [];
      if (list.length < 3) { list.push(img); thumbsByShop.set(r.shopId, list); }
    }

    const mappedShops = shops
      .filter((s) => isPublicShopName(s.name) && (countByShop.get(s.id) || 0) > 0)
      .slice(0, 6)
      .map((s) => ({
        id: s.id,
        name: s.name,
        logoUrl: publicImageUrl(s.logo),
        storefrontSlug: s.storefrontSlug || s.slug,
        rating: null,
        _count: { products: countByShop.get(s.id) || 0 },
        thumbs: thumbsByShop.get(s.id) || [],
      }));

    // Map products — зөвхөн бодит хямдралтай, тест биш бараа
    const saleProducts = products
      .filter(isSellableProduct)
      .map(normalizePublicPricing)
      .filter((p) => p.salePrice != null && p.salePrice > 0 && p.salePrice < p.price)
      .slice(0, 8);
    const mappedProducts = saleProducts.map((p) => {
      const imageUrl = publicImageUrl(p.images?.[0]);
      return {
        id: p.id,
        name: p.name,
        price: getEffectiveUnitPrice(p.price, p.salePrice),
        media: imageUrl ? [{ url: imageUrl }] : [],
        entity: null,
      };
    });

    // Resolve featured products
    const fpIds = featuredProductRows.map((f) => f.productId);
    const fpProducts = fpIds.length
      ? await prisma.product.findMany({
          where: { id: { in: fpIds }, isActive: true, isDemo: false },
          select: { id: true, name: true, description: true, price: true, salePrice: true, images: true, isActive: true, isDemo: true },
        })
      : [];
    const fpMap = new Map(fpProducts.map((p) => [p.id, p]));
    const featuredProducts = featuredProductRows
      .map((f) => {
        const raw = fpMap.get(f.productId);
        if (!raw || !isSellableProduct(raw)) return null;
        const p = normalizePublicPricing(raw);
        const imageUrl = publicImageUrl(p.images?.[0]);
        return {
          id: p.id,
          name: p.name,
          price: getEffectiveUnitPrice(p.price, p.salePrice),
          media: imageUrl ? [{ url: imageUrl }] : [],
          entity: null,
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    // Resolve featured shops
    const fsIds = featuredShopRows.map((f) => f.shopId);
    const fsShops = fsIds.length
      ? await prisma.shop.findMany({
          where: { id: { in: fsIds }, isBlocked: false },
          select: { id: true, name: true, logo: true, slug: true, storefrontSlug: true },
        })
      : [];
    const fsMap = new Map(fsShops.map((s) => [s.id, s]));
    const featuredShopsMapped = featuredShopRows
      .map((f) => {
        const s = fsMap.get(f.shopId);
        if (!s || !isPublicShopName(s.name)) return null;
        return {
          id: s.id,
          name: s.name,
          logoUrl: publicImageUrl(s.logo),
          storefrontSlug: s.storefrontSlug || s.slug,
          rating: null,
          _count: { products: countByShop.get(s.id) || 0 },
          thumbs: thumbsByShop.get(s.id) || [],
        };
      })
      .filter((s): s is NonNullable<typeof s> => s !== null);

    // Статистик — үргэлж бодит тоо. Бага үед (итгэл унагаахгүйн тулд) харуулахгүй.
    const [productCount, shopCount, userCount] = await Promise.all([
      prisma.product.count({ where: { isActive: true, isDemo: false } }),
      prisma.shop.count({ where: { isBlocked: false, isDemo: false } }),
      prisma.user.count(),
    ]);
    const minProducts = Number(configs.find((c) => c.key === 'stats_min_products')?.value) || 100;
    const stats = productCount >= minProducts
      ? {
          useRealData: true,
          products: productCount.toLocaleString() + '+',
          shops: shopCount.toLocaleString() + '+',
          users: userCount.toLocaleString() + '+',
        }
      : null;

    // Build section map for active checks
    const sectionMap = new Map(sections.map((s) => [s.key, s]));

    return {
      feedPosts: mappedPosts,
      entities: mappedShops,
      products: mappedProducts,
      heroBanners,
      activeCategoryKeys,
      sections: sections.filter((s) => s.isActive).sort((a, b) => a.order - b.order),
      sectionMap,
      featuredProducts,
      featuredShopsMapped,
      stats,
      newProducts,
      categoryCounts,
    };
  } catch {
    return {
      feedPosts: [], entities: [], products: [],
      heroBanners: [], activeCategoryKeys: [] as string[], sections: [], sectionMap: new Map(),
      featuredProducts: [], featuredShopsMapped: [], stats: null, newProducts: [] as Product[], categoryCounts: {} as Record<string, CategoryCount>,
    };
  }
}

export default async function HomePage() {
  const {
    feedPosts, entities, products,
    heroBanners, activeCategoryKeys, sections, sectionMap,
    featuredProducts, featuredShopsMapped, stats, newProducts, categoryCounts,
  } = await getHomeData();
  // Зараад орлого ол — борлуулагчдад нээсэн бодит бараа
  const earn = process.env.DATABASE_URL ? await getEarnCatalog(5).catch(() => null) : null;
  const hasDatabaseConfig = Boolean(process.env.DATABASE_URL);

  // Helper to check if section is active
  const isActive = (key: string) => {
    const s = sectionMap.get(key);
    return s ? s.isActive : true; // default active if not in DB yet
  };

  // Render sections in order from DB
  const renderSection = (key: string) => {
    if (!isActive(key)) return null;
    switch (key) {
      case 'hero':
        return <HeroVideoSlider key="hero" banners={heroBanners} />;
      case 'categories':
        // Ангиллын дараа шууд бодит бараа
        return [<CategoryIcons key="categories" activeKeys={activeCategoryKeys} counts={categoryCounts} />, <HomeNewProducts key="new_products" products={newProducts} />, <HomeEarnSection key="earn" earn={earn} />];
      case 'featured_products':
        return featuredProducts.length > 0
          ? <PromoSection key="featured_products" products={featuredProducts} title="Онцлох бараа" />
          : null;
      case 'promo':
        return <PromoSection key="promo" products={products} />;
      case 'featured_shops':
        return featuredShopsMapped.length > 0
          ? <FeaturedShops key="featured_shops" entities={featuredShopsMapped} />
          : <FeaturedShops key="featured_shops_default" entities={entities} />;
      case 'stats':
        return stats ? <StatsBar key="stats" stats={stats} /> : null;
      case 'gold':
        return <GoldPromoBanner key="gold" />;
      case 'seller':
        return <SellerSection key="seller" />;
      default:
        return null;
    }
  };

  return (
    <>
      <Navbar />
      <main className="pb-20 md:pb-0">
        {/* If sections exist in DB, render in DB order */}
        {sections.length > 0 ? (
          <>
            {/* Hero → хайлт → итгэлийн тэмдэг → бусад хэсэг (хайлт хамгийн дээр байх ёстой) */}
            {sections.filter((s) => s.key === 'hero').map((s) => renderSection(s.key))}
            <HeroSearch activeKeys={activeCategoryKeys} />
            <TrustBadges />
            {sections.filter((s) => s.key !== 'hero').map((s) => renderSection(s.key))}
            {/* Feed is always shown */}
            <FeedPreview posts={feedPosts} />
          </>
        ) : (
          <>
            {/* Fallback: original static order */}
            <HeroVideoSlider banners={heroBanners} />
            <HeroSearch activeKeys={activeCategoryKeys} />
            <TrustBadges />
            {hasDatabaseConfig ? <LiveSection /> : null}
            <CategoryIcons activeKeys={activeCategoryKeys} counts={categoryCounts} />
            <HomeNewProducts products={newProducts} />
            <HomeEarnSection earn={earn} />
            <SocialFeedSection />
            <FeedPreview posts={feedPosts} />
            <HerderSection />
            <PromoSection products={products} />
            <FeaturedShops entities={entities} />
            <GoldPromoBanner />
            <SellerSection />
          </>
        )}
      </main>
      <Footer />
      <MobileNav />
    </>
  );
}

function TrustBadges() {
  // Зөвхөн бодитоор ажиллаж буй зүйлсийг амлана (хүргэлт/буцаалтын бодлого батлагдаагүй).
  const badges = [
    { icon: <Lock className="w-5 h-5 text-[var(--esl-accent,#E8242C)]" />, text: 'Дэлгүүрт шууд төлбөр' },
    { icon: <Megaphone className="w-5 h-5 text-[var(--esl-accent,#E8242C)]" />, text: 'Үнэгүй зар байршуулах' },
    { icon: <Store className="w-5 h-5 text-[var(--esl-accent,#E8242C)]" />, text: 'Олон дэлгүүр нэг дор' },
  ];
  return (
    <div className="bg-[var(--esl-bg-card)] border-y border-[var(--esl-border)]">
      <div className="max-w-[1200px] mx-auto px-4 py-3 flex justify-around flex-wrap gap-2">
        {badges.map((b, i) => (
          <div key={i} className="flex items-center gap-2 px-3 py-1.5">
            {b.icon}
            <span className="text-[var(--esl-text-secondary)] text-[13px] font-medium">{b.text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

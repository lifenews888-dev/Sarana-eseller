'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Star, Truck, Clock, Phone, MapPin, Calendar, Fuel, Gauge, Settings2, Building2, Download, FileText, HardDrive, Timer, ChevronDown, ChevronUp, Package, MessageCircle, Ruler, BedDouble, Building, MapPinned, ShoppingCart, ShieldCheck, Check } from 'lucide-react';
import type { Product } from '@/lib/api';
import { formatPrice, discountPercent, cn, getEffectiveUnitPrice } from '@/lib/utils';
import { isValidPublicImageUrl } from '@/lib/image-url';
import { ENTITY_CARD_CONFIG, type EntityType } from '@/lib/cards/entityCardConfig';
import MediaCarousel, { type MediaItem } from './MediaCarousel';
import AddToCartButton from './AddToCartButton';
import { productKindOf, readPreorder } from '@/lib/product-kind';
import AffiliatePanel from './AffiliatePanel';
import ShareWishlistBar from './ShareWishlistBar';
import ReviewSection from './ReviewSection';
import SafeImage from '@/components/ui/SafeImage';
import ProductCard from '@/components/store/ProductCard';
import { useToast } from '@/components/shared/Toast';
import { useCartStore } from '@/lib/cart';
import EsellerWordmark from '@/components/shared/EsellerWordmark';
import { useShopSite, useSitePath } from '@/components/storefront/ShopSiteContext';
import { categoryPathInfo, categoryLabel } from '@/lib/marketplaceCategories';
import { FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from '@/lib/order-pricing-constants';

/** Ангиллын түлхүүрийг ойлгомжтой нэр болгоно: "beauty-health-арьс-арчилгаа" → "Гоо сайхан › Арьс арчилгаа" */
function readableCategory(product: { categoryRef?: { name: string } | null; category?: string | null }): string {
  if (product.categoryRef?.name) return product.categoryRef.name;
  const v = product.category;
  if (!v) return '';
  const path = categoryPathInfo(v);
  const segs = (path?.segments || []) as { label?: string }[];
  if (segs.length > 0) return segs.map((s) => s.label).filter(Boolean).join(' › ');
  const label = categoryLabel(v);
  return label === 'Ангилалгүй' ? '' : label;
}

export type DetailProduct = Product & {
  media?: MediaItem[];
  categoryRef?: { name: string } | null;
  shopId?: string | null;
  shop?: { id?: string; _id?: string; name?: string } | null;
  user?: {
    name: string;
    _id: string;
    id?: string;
    username?: string;
    phone?: string | null;
    shops?: { id: string; name?: string }[];
  } | null;
  sellerShop?: {
    slug: string; name: string; logo: string | null; productCount: number; joinedAt: string; verified: boolean;
    kind?: string | null;
    deliveryDaysUB?: number | null; deliveryDaysAimag?: number | null;
    reliability?: { orders: number; onTimePct: number | null; lateCancelled: number; cancelledPct: number | null } | null;
  } | null;
  affiliateSetup?: { open: boolean; rate: number; shopReady: boolean };
  purchase?: { escrow: boolean; direct: boolean };
};

interface ProductDetailClientProps {
  product: DetailProduct;
  relatedProducts?: Product[];
  /** "Ижил төстэй" хэсгийн гарчиг — бодит эх сурвалжаас (ангилал / дэлгүүр / шинэ) */
  relatedTitle?: string;
}

type CtaMode = 'commerce' | 'contact' | 'booking' | 'preorder' | 'download';

function resolveCtaMode(et: EntityType): CtaMode {
  if (et === 'REAL_ESTATE' || et === 'AUTO' || et === 'CONSTRUCTION') return 'contact';
  if (et === 'SERVICE') return 'booking';
  if (et === 'PRE_ORDER') return 'preorder';
  if (et === 'DIGITAL') return 'download';
  return 'commerce';
}

export default function ProductDetailClient({ product, relatedProducts = [], relatedTitle = 'Ижил төстэй бараа' }: ProductDetailClientProps) {
  const router = useRouter();
  const toast = useToast();
  const site = useShopSite();
  const sitePath = useSitePath();
  const addToCart = useCartStore((s) => s.add);
  const [chatLoading, setChatLoading] = useState(false);
  const [stickyAdded, setStickyAdded] = useState(false);

  const et = (product.entityType || 'STORE') as EntityType;
  const config = ENTITY_CARD_CONFIG[et] || ENTITY_CARD_CONFIG.STORE;
  const ctaMode = resolveCtaMode(et);
  const ownerPhoneHref = phoneHref(product.user?.phone);
  const isContactListing = ctaMode === 'contact';
  // Энгийн бараа (дэлгүүрийн бараа): тайлбар, үзүүлэлтийг доор өргөн хэсэгт харуулна
  const isGoods = !['REAL_ESTATE', 'AUTO', 'SERVICE', 'CONSTRUCTION', 'PRE_ORDER', 'DIGITAL'].includes(et);
  const accent = site?.primaryColor || config.color;

  const media: MediaItem[] = product.media && product.media.length > 0
    ? product.media.filter((m) => isValidPublicImageUrl(m.url))
    : (product.images || [])
        .filter(isValidPublicImageUrl)
        .map((url, i) => ({ type: 'IMAGE' as const, url, sortOrder: i }));

  const price = getEffectiveUnitPrice(product.price, product.salePrice);
  const hasDiscount = !!(product.salePrice && product.salePrice > 0 && product.salePrice < product.price);
  const discount = discountPercent(product.price, product.salePrice);
  const outOfStock = product.stock !== undefined && product.stock <= 0;

  function handleBack() {
    if (canUseSameSiteBack()) router.back();
    else router.push(sitePath('/store'));
  }

  const handleSellerChat = async () => {
    const token = localStorage.getItem('token');
    const returnTo = `${window.location.pathname}${window.location.search}`;

    if (!token) {
      toast.show('Чатлахын тулд нэвтэрнэ үү', 'warn');
      router.push(`${sitePath('/login')}?redirect=${encodeURIComponent(returnTo)}`);
      return;
    }

    const shopId =
      product.shopId ||
      product.shop?.id ||
      product.shop?._id ||
      product.user?.shops?.[0]?.id ||
      product.user?._id ||
      product.user?.id;

    if (!shopId) {
      toast.show('Борлуулагчийн чатны мэдээлэл олдсонгүй', 'warn');
      return;
    }

    setChatLoading(true);
    try {
      const user = parseTokenUser(token);
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          shopId,
          customerName: user.name || 'Хэрэглэгч',
          productName: product.name,
          productPrice: product.salePrice ?? product.price,
        }),
      });
      const data = await res.json().catch(() => ({})) as {
        error?: string;
        message?: string;
        id?: string;
      };
      if (!res.ok) throw new Error(data.error || data.message || 'Чат үүсгэж чадсангүй');
      // Дэлгүүрийн сайт дээр чат сайт дотроо нээгдэнэ
      if (site) router.push(data.id ? `${sitePath('/chat')}?c=${data.id}` : sitePath('/chat'));
      else router.push(data.id ? `/dashboard/chat?c=${data.id}` : '/dashboard/chat');
    } catch (error) {
      toast.show(error instanceof Error ? error.message : 'Чат үүсгэж чадсангүй', 'error');
    } finally {
      setChatLoading(false);
    }
  };

  const handleStickyPrimary = () => {
    if (ctaMode === 'contact') return;
    if (ctaMode === 'commerce' || ctaMode === 'download' || ctaMode === 'preorder') {
      if (outOfStock) {
        toast.show('Бараа дууссан', 'warn');
        return;
      }
      addToCart(product, 1);
      setStickyAdded(true);
      toast.show(`${product.name} сагсанд нэмэгдлээ`, 'ok');
      window.setTimeout(() => setStickyAdded(false), 3000);
      return;
    }
    // booking — open chat as fallback action on mobile
    void handleSellerChat();
  };

  const stickyPrimaryLabel = (() => {
    if (ctaMode === 'contact') {
      if (et === 'REAL_ESTATE') return 'Холбогдох';
      if (et === 'AUTO') return 'Залгах';
      return config.primaryCta;
    }
    if (stickyAdded) return 'Нэмэгдлээ';
    if (outOfStock) return 'Дууссан';
    if (ctaMode === 'commerce') return 'Сагсанд нэмэх';
    return config.primaryCta;
  })();

  const stickySubtitle = (() => {
    if (et === 'REAL_ESTATE' && product.area) {
      return `м² · ${formatPrice(Math.round(price / product.area))}`;
    }
    if (hasDiscount) return `-${discount}% хямдрал`;
    if (product.stock !== undefined && product.stock > 0 && product.stock <= 5) {
      return `Үлдсэн ${product.stock} ширхэг`;
    }
    if (product.district) return product.district;
    return null;
  })();

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)] pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] lg:pb-8">
      {site ? (
        // Дэлгүүрийн вэбсайт дээр: дэлгүүрийн толгой аль хэдийн байгаа тул зөвхөн замын мөр
        <nav className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-3 pt-4 text-xs text-[var(--esl-text-muted)] sm:px-4">
          <Link href={site.base || '/'} className="flex shrink-0 items-center gap-1 font-semibold no-underline hover:text-[var(--esl-text-primary)]">
            <ArrowLeft size={14} /> {site.name}
          </Link>
          {readableCategory(product) && (
            <>
              <span>›</span>
              <span className="truncate">{readableCategory(product)}</span>
            </>
          )}
          <span>›</span>
          <span className="truncate font-medium text-[var(--esl-text-primary)]">{product.name}</span>
        </nav>
      ) : (
      <>
      {/* Sticky header — all product types */}
        <div className="sticky top-0 z-50 border-b border-[var(--esl-border)] bg-[var(--esl-bg-page)]/90 backdrop-blur-xl">
          <div className="mx-auto flex h-12 max-w-6xl items-center gap-2.5 px-3 sm:h-14 sm:gap-3 sm:px-4">
            <button
              type="button"
              onClick={handleBack}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--esl-border)] bg-[var(--esl-bg-card)] text-[var(--esl-text-primary)] transition-colors hover:bg-[var(--esl-bg-section)]"
              aria-label="Буцах"
            >
              <ArrowLeft size={18} />
            </button>
            <Link href="/" className="hidden shrink-0 items-center gap-1 no-underline sm:flex">
              <EsellerWordmark size={24} />
            </Link>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-[var(--esl-text-primary)]">{product.name}</p>
              <p className="truncate text-[11px] text-[var(--esl-text-muted)] sm:hidden">
                {formatPrice(price)}
                {product.district ? ` · ${product.district}` : ''}
              </p>
            </div>
            <span
              className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
              style={{ background: config.color }}
            >
              {config.badge}
            </span>
          </div>
          <nav className="mx-auto hidden max-w-6xl items-center gap-1.5 overflow-x-auto px-4 py-2 text-xs text-[var(--esl-text-muted)] md:flex">
            <Link href="/" className="no-underline hover:text-[var(--esl-text-primary)]">Нүүр</Link>
            <span>›</span>
            <Link href="/store" className="no-underline hover:text-[var(--esl-text-primary)]">Дэлгүүр</Link>
            {readableCategory(product) && (
              <>
                <span>›</span>
                <span className="truncate">{readableCategory(product)}</span>
              </>
            )}
            <span>›</span>
            <span className="truncate font-medium text-[var(--esl-text-primary)]">{product.name}</span>
          </nav>
        </div>
      </>
      )}

      <div className="mx-auto max-w-6xl px-3 py-4 sm:px-4 sm:py-6">
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-8">
          <div className="space-y-5 lg:self-start">
            <MediaCarousel
              media={media}
              layout={isContactListing && media.length >= 3 ? 'grid' : 'carousel'}
              aspectRatio={isContactListing ? 'aspect-[4/3] sm:aspect-[5/4]' : 'aspect-square'}
              mediaLabel={product.name}
              accent={accent}
            />
            {/* Том дэлгэц: зургийн доор хүргэлт/баталгаа, дэлгүүр, тайлбар — баруун карт богино, хоосон зай үлдэхгүй */}
            {isGoods && (
              <div className="hidden space-y-5 lg:block">
                <PurchaseFacts product={product} price={price} accent={accent} />
                {!site && <SellerCard product={product} contactHref={ownerPhoneHref} accent={config.color} />}
                <ProductAbout product={product} className="" />
              </div>
            )}
          </div>

          <div className={isGoods ? 'space-y-5 self-start rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5 sm:p-7' : 'space-y-4 sm:space-y-5'}>
            {isGoods && (
              <StoreLayout product={product} price={price} hasDiscount={hasDiscount} discount={discount} accent={accent} />
            )}
            {et === 'REAL_ESTATE' && (
              <RealEstateLayout product={product} price={price} config={config} contactHref={ownerPhoneHref} />
            )}
            {et === 'AUTO' && (
              <AutoLayout product={product} price={price} config={config} contactHref={ownerPhoneHref} />
            )}
            {et === 'SERVICE' && (
              <ServiceLayout product={product} price={price} config={config} />
            )}
            {et === 'CONSTRUCTION' && (
              <ConstructionLayout product={product} price={price} config={config} contactHref={ownerPhoneHref} />
            )}
            {et === 'PRE_ORDER' && (
              <PreOrderLayout product={product} price={price} config={config} />
            )}
            {et === 'DIGITAL' && (
              <DigitalLayout product={product} price={price} config={config} />
            )}

            {/* Борлуулагчийн самбар — eseller-ийн онлайн борлуулагчдын гол хэрэгсэл */}
            {!site && (
              <AffiliatePanel
                productId={product._id}
                productName={product.name}
                price={price}
                rate={product.affiliateCommission || undefined}
                ownerUserId={(product as { userId?: string | null }).userId || product.user?._id || null}
                setup={product.affiliateSetup}
                image={media.find((m) => m.type === 'IMAGE')?.url}
              />
            )}

            {isGoods && <div className="space-y-5 lg:hidden"><PurchaseFacts product={product} price={price} accent={accent} /></div>}

            {!site && <div className={isGoods ? 'lg:hidden' : ''}><SellerCard product={product} contactHref={ownerPhoneHref} accent={config.color} /></div>}

            {/* Нэмэлт үйлдэл: чатлах, (зар бол) залгах, хуваалцах, хадгалах — нэг мөрөнд */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSellerChat}
                disabled={chatLoading}
                className="flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-4 text-sm font-semibold text-[var(--esl-text-primary)] transition hover:border-[var(--esl-text-muted)] disabled:opacity-60"
              >
                <MessageCircle size={16} />
                {chatLoading ? 'Нээж байна…' : 'Асуух / Чатлах'}
              </button>
              {isContactListing && ownerPhoneHref && (
                <a href={ownerPhoneHref} className="flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white no-underline" style={{ background: config.color }}>
                  <Phone size={16} /> Залгах
                </a>
              )}
              <ShareWishlistBar title={product.name} productId={product._id || product.id} />
            </div>

          </div>
        </div>

        {isGoods && <div className="lg:hidden"><ProductAbout product={product} /></div>}

        {relatedProducts.length > 0 && (
          <div className="mt-10 sm:mt-12">
            <h2 className="mb-3 text-base font-bold text-[var(--esl-text-primary)] sm:mb-4 sm:text-lg">{relatedTitle}</h2>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-5">
              {relatedProducts.slice(0, 4).map((rp) => (
                <ProductCard key={rp._id} product={rp} href={sitePath(`/product/${rp._id}`)} subtitle={site ? undefined : rp.store?.name} accent={site?.primaryColor} />
              ))}
            </div>
          </div>
        )}

        <div className="mt-10 sm:mt-12">
          <h2 className="mb-3 text-base font-bold text-[var(--esl-text-primary)] sm:mb-4 sm:text-lg">Үнэлгээ & Тойм</h2>
          <ReviewSection productId={product._id} />
        </div>
      </div>

      {/* Mobile sticky CTA — all product types */}
      <div
        className="fixed inset-x-0 z-[10020] border-t border-[var(--esl-border)] bg-[var(--esl-bg-card)]/95 px-3 pt-2.5 backdrop-blur-xl sm:hidden"
        style={{ bottom: site ? 'env(safe-area-inset-bottom, 0px)' : 'calc(3.5rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <div className="mx-auto flex max-w-lg items-center gap-2 pb-1">
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-black text-[#E8242C]">{formatPrice(price)}</p>
            {stickySubtitle && (
              <p className="truncate text-[10px] text-[var(--esl-text-muted)]">{stickySubtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={handleSellerChat}
            disabled={chatLoading}
            className="flex h-11 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 text-xs font-bold text-[var(--esl-text-primary)] disabled:opacity-60"
          >
            <MessageCircle size={16} />
            Чат
          </button>
          {isContactListing && ownerPhoneHref ? (
            <a
              href={ownerPhoneHref}
              className="flex h-11 min-w-[7.5rem] shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white no-underline"
              style={{ background: config.color }}
            >
              <Phone size={16} />
              {stickyPrimaryLabel}
            </a>
          ) : (
            <button
              type="button"
              onClick={handleStickyPrimary}
              disabled={chatLoading || (ctaMode !== 'booking' && outOfStock)}
              className="flex h-11 min-w-[7.5rem] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-bold text-white disabled:opacity-60"
              style={{ background: config.color }}
            >
              {ctaMode === 'download' ? <Download size={16} /> : ctaMode === 'booking' ? <Clock size={16} /> : stickyAdded ? <Check size={16} /> : <ShoppingCart size={16} />}
              {stickyPrimaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════
   Shared building blocks (all entity types)
   ═══════════════════════════════════════════ */

function ProductTitle({
  name,
  chips,
}: {
  name: string;
  chips?: { label: string; color?: string; outline?: boolean }[];
}) {
  return (
    <div className="space-y-2">
      {chips && chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          {chips.map((c) =>
            c.outline ? (
              <span
                key={c.label}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--esl-text-secondary)]"
              >
                {c.label}
              </span>
            ) : (
              <span
                key={c.label}
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                style={{ background: c.color || '#E8242C' }}
              >
                {c.label}
              </span>
            ),
          )}
        </div>
      )}
      <h1 className="text-xl font-bold leading-snug text-[var(--esl-text-primary)] sm:text-2xl">{name}</h1>
    </div>
  );
}

function PriceBlock({
  price,
  originalPrice,
  hasDiscount,
  discount,
  accent,
  subtitle,
}: {
  price: number;
  originalPrice?: number;
  hasDiscount?: boolean;
  discount?: number;
  accent: string;
  subtitle?: string | null;
}) {
  return (
    <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
      <div className="flex flex-wrap items-end gap-2.5">
        <p className="text-3xl font-black leading-none" style={{ color: accent }}>{formatPrice(price)}</p>
        {hasDiscount && originalPrice != null && (
          <>
            <span className="text-base text-[var(--esl-text-muted)] line-through">{formatPrice(originalPrice)}</span>
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-600 dark:bg-red-900/30 dark:text-red-400">
              -{discount}%
            </span>
          </>
        )}
      </div>
      {subtitle && (
        <p className="mt-1.5 text-sm text-[var(--esl-text-muted)]">{subtitle}</p>
      )}
    </div>
  );
}

/** Худалдагчийн барааны маягтад оруулсан үзүүлэлтүүд (metadata.specs) — өмнө нь хадгалагддаггүй, харагддаггүй байв */
function SpecsCard({ metadata, bare = false }: { metadata?: unknown; bare?: boolean }) {
  const raw = (metadata && typeof metadata === 'object' ? (metadata as { specs?: unknown }).specs : null);
  const specs = Array.isArray(raw)
    ? raw.filter((x): x is { key: string; value: string } =>
        !!x && typeof (x as { key?: unknown }).key === 'string' && typeof (x as { value?: unknown }).value === 'string'
        && Boolean((x as { key: string }).key.trim()) && Boolean((x as { value: string }).value.trim())).slice(0, 20)
    : [];
  if (!specs.length) return null;
  return (
    <div className={bare ? '' : 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4'}>
      {!bare && <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">Үзүүлэлт</p>}
      <dl className="m-0 divide-y divide-[var(--esl-border)]">
        {specs.map((sp, i) => (
          <div key={i} className="flex justify-between gap-4 py-2 text-sm">
            <dt className="text-[var(--esl-text-muted)]">{sp.key}</dt>
            <dd className="m-0 text-right font-medium text-[var(--esl-text-primary)]">{sp.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function DescriptionCard({
  text,
  accent,
  title = 'Тайлбар',
  clamp = 4,
}: {
  text?: string | null;
  accent: string;
  title?: string;
  clamp?: number;
}) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  return (
    <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
      <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">{title}</p>
      <p
        className={cn(
          'text-sm leading-relaxed text-[var(--esl-text-secondary)]',
          !expanded && (clamp === 3 ? 'line-clamp-3' : 'line-clamp-4'),
        )}
      >
        {text}
      </p>
      {text.length > 120 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-2 flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-semibold"
          style={{ color: accent }}
        >
          {expanded ? <><ChevronUp size={14} /> Хураах</> : <><ChevronDown size={14} /> Дэлгэрэнгүй</>}
        </button>
      )}
    </div>
  );
}

function SellerCard({
  product,
  contactHref,
  accent,
}: {
  product: DetailProduct;
  contactHref: string | null;
  accent: string;
}) {
  const shop = product.sellerShop;
  if (shop) {
    const year = new Date(shop.joinedAt).getFullYear();
    return (
      <Link
        href={`/s/${shop.slug}`}
        className="group flex items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3.5 no-underline transition hover:border-[#E8242C]/50 sm:p-4"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-[var(--esl-border)] bg-white">
          {shop.logo ? (
            <SafeImage src={shop.logo} alt={shop.name} className="h-full w-full object-cover" />
          ) : (
            <span className="text-lg font-black" style={{ color: accent }}>{shop.name[0]?.toUpperCase()}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-[var(--esl-text-primary)]">
            {shop.name}
            {shop.verified && <ShieldCheck size={14} className="shrink-0 text-emerald-500" aria-label="Баталгаажсан" />}
          </p>
          <p className="text-xs text-[var(--esl-text-muted)]">
            {shop.productCount} бараа{Number.isFinite(year) ? ` · ${year} оноос` : ''}
          </p>
          {shop.kind && (
            <span className="mt-0.5 inline-block rounded-full bg-[#16a34a]/12 px-2 py-0.5 text-[11px] font-bold text-[#16a34a]">{shop.kind}</span>
          )}
          {shop.reliability && (
            <p className="m-0 mt-0.5 text-xs font-semibold" style={{ color: shop.reliability.onTimePct === null ? 'var(--esl-text-muted)' : shop.reliability.onTimePct >= 90 ? '#16a34a' : shop.reliability.onTimePct >= 70 ? '#f59e0b' : '#ef4444' }}>
              {shop.reliability.onTimePct === null
                ? 'Шинэ дэлгүүр — хүргэлтийн үнэлгээ хуримтлагдаж байна'
                : `Хугацаандаа хүргэсэн ${shop.reliability.onTimePct}% · ${shop.reliability.orders} захиалга`}
            </p>
          )}
        </div>
        <span className="shrink-0 rounded-lg border border-[var(--esl-border)] px-3 py-1.5 text-xs font-semibold text-[var(--esl-text-primary)] group-hover:border-[#E8242C]/50">
          Дэлгүүр үзэх
        </span>
      </Link>
    );
  }

  const name = product.shop?.name || product.user?.name || product.store?.name;
  if (!name && !product.user) return null;
  const display = name || 'Борлуулагч';

  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3.5 sm:p-4">
      <div
        className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-base font-bold text-white"
        style={{ background: accent }}
      >
        {display[0]?.toUpperCase() || '?'}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--esl-text-primary)]">{display}</p>
        <p className="text-xs text-[var(--esl-text-muted)]">{product.shop?.name ? 'Дэлгүүр' : 'Борлуулагч'}</p>
      </div>
      {contactHref ? (
        <a
          href={contactHref}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full no-underline"
          style={{ background: accent }}
          aria-label="Залгах"
        >
          <Phone size={18} className="text-white" />
        </a>
      ) : null}
    </div>
  );
}

function RatingRow({ rating, reviewCount }: { rating?: number; reviewCount?: number }) {
  // Сэтгэгдэлгүй бол "4.8 (0)" гэх мэт хуурамч үнэлгээ харуулахгүй
  if (!rating || !reviewCount || reviewCount <= 0) {
    return <p className="text-sm text-[var(--esl-text-muted)]">Үнэлгээ хараахан алга</p>;
  }
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <Star
            key={s}
            size={14}
            className={s <= Math.round(rating) ? 'fill-amber-400 text-amber-400' : 'text-[var(--esl-border-strong)]'}
          />
        ))}
      </div>
      <span className="text-sm text-[var(--esl-text-muted)]">
        {Number(rating).toFixed(1)} · {reviewCount} үнэлгээ
      </span>
    </div>
  );
}

function InfoStrip({
  items,
}: {
  items: { icon: React.ReactNode; label: string; value: string }[];
}) {
  if (items.length === 0) return null;
  return (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="flex items-center gap-3 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3.5 py-3"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--esl-bg-section)] text-[var(--esl-text-secondary)]">
            {item.icon}
          </span>
          <div className="min-w-0">
            <p className="text-[11px] text-[var(--esl-text-muted)]">{item.label}</p>
            <p className="truncate text-sm font-semibold text-[var(--esl-text-primary)]">{item.value}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

function TrustBadges({ accent, purchase }: { accent: string; purchase?: { escrow: boolean; direct: boolean } }) {
  // Зөвхөн бодитоор ажиллаж буй баталгааг харуулна
  const badges = [
    purchase?.escrow ? { icon: <ShieldCheck size={14} />, text: 'QPay · дундын данс' } : null,
    purchase?.escrow ? { icon: <Package size={14} />, text: '72 цагт буцаалт хүсэх' } : null,
    !purchase?.escrow && purchase?.direct ? { icon: <ShieldCheck size={14} />, text: 'Дэлгүүрт шууд төлнө' } : null,
    { icon: <Truck size={14} />, text: 'Хүргэлттэй' },
  ].filter(Boolean) as { icon: React.ReactNode; text: string }[];
  return (
    <div className="flex flex-wrap gap-2">
      {badges.map((b) => (
        <span
          key={b.text}
          className="inline-flex items-center gap-1.5 rounded-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-1 text-[11px] font-semibold text-[var(--esl-text-secondary)]"
        >
          <span style={{ color: accent }}>{b.icon}</span>
          {b.text}
        </span>
      ))}
    </div>
  );
}

/* ═══════════════════════════════════════════
   STORE / DEFAULT — энгийн бараа
   Нэр → үнэ → нөөц → сагслах → хүргэлт/төлбөр/буцаалт. Тайлбар, үзүүлэлт нь доор (ProductAbout).
   ═══════════════════════════════════════════ */
function StoreLayout({ product, price, hasDiscount, discount, accent }: {
  product: DetailProduct;
  price: number;
  hasDiscount: boolean;
  discount: number;
  accent: string;
}) {
  const category = readableCategory(product);
  const stock = product.stock;
  const kind = productKindOf(product as { entityType?: string | null });
  const pre = kind === 'PRE_ORDER' ? readPreorder((product as { metadata?: unknown }).metadata) : null;
  const stockLine = kind === 'DIGITAL'
    ? { text: 'Дижитал файл · төлбөр баталгаажмагц татаж авна', color: '#8b5cf6' }
    : kind === 'PRE_ORDER'
      ? { text: `Захиалгаар${pre?.from ? ` · ${pre.from}-оос` : ''}${pre ? ` · ${pre.days} хоногт ирнэ` : ''}`, color: '#3b82f6' }
      : stock === undefined || stock === null
    ? null
    : stock <= 0
      ? { text: 'Дууссан', color: '#ef4444' }
      : stock <= 5
        ? { text: `Цөөн үлдсэн — ${stock} ширхэг`, color: '#f59e0b' }
        : { text: `Бэлэн байгаа · ${stock} ширхэг`, color: '#10b981' };
  const shortDesc = (product.description || '').trim();

  return (
    <>
      <div>
        {category && <p className="m-0 mb-1.5 text-sm text-[var(--esl-text-muted)]">{category}</p>}
        <h1 className="m-0 text-2xl font-black leading-tight tracking-tight text-[var(--esl-text-primary)] sm:text-3xl">{product.name}</h1>
        {product.rating && product.reviewCount ? (
          <div className="mt-2"><RatingRow rating={product.rating} reviewCount={product.reviewCount} /></div>
        ) : null}
        {/* Тайлбарын эхний хэсэг — юу зарж байгааг шууд ойлгуулна */}
        {shortDesc && (
          <p className="m-0 mt-3 line-clamp-3 whitespace-pre-line text-[15px] leading-relaxed text-[var(--esl-text-secondary)]">{shortDesc}</p>
        )}
      </div>

      <div className="border-y border-[var(--esl-border)] py-4">
      {hasDiscount && (
        <p className="m-0 mb-1.5 text-sm font-bold" style={{ color: accent }}>Хэмнэлт: {formatPrice(product.price - price)}</p>
      )}
      <div className="flex flex-wrap items-end gap-x-3 gap-y-1">
        <p className="m-0 text-4xl font-black leading-none tracking-tight" style={{ color: hasDiscount ? accent : 'var(--esl-text-primary)' }}>{formatPrice(price)}</p>
        {hasDiscount && (
          <>
            <span className="text-lg text-[var(--esl-text-muted)] line-through">{formatPrice(product.price)}</span>
            <span className="rounded-full px-2.5 py-0.5 text-sm font-bold text-white" style={{ background: accent }}>-{discount}%</span>
          </>
        )}
      </div>
      </div>

      {stockLine && (
        <p className="m-0 flex items-center gap-2 text-sm font-semibold" style={{ color: stockLine.color }}>
          <span className="h-2 w-2 rounded-full" style={{ background: stockLine.color }} /> {stockLine.text}
        </p>
      )}

      <div className="hidden sm:block">
        <AddToCartButton product={product} label={kind === 'PRE_ORDER' ? 'Урьдчилан захиалах' : kind === 'DIGITAL' ? 'Худалдаж авах' : 'Сагсанд нэмэх'} buyNow />
      </div>

    </>
  );
}

/** Барааны нэмэлт мэдээллийн хэсгүүд (metadata.sections) — дэлгүүр өөрөө нэмдэг: хэрэглэх заавар, анхааруулга гэх мэт */
/** Хүргэлт, төлбөрийн баталгаа, буцаалт, байршил — бодит тохиргооноос */
function PurchaseFacts({ product, price, accent }: { product: DetailProduct; price: number; accent: string }) {
  const facts: { icon: React.ReactNode; title: string; text: string }[] = [
    {
      icon: <Truck size={18} />,
      title: price >= FREE_DELIVERY_THRESHOLD ? 'Үнэгүй хүргэлт' : `Хүргэлт ${formatPrice(DELIVERY_FEE)}`,
      text: price >= FREE_DELIVERY_THRESHOLD
        ? 'Энэ барааны хүргэлт үнэгүй'
        : `${formatPrice(FREE_DELIVERY_THRESHOLD)}-өөс дээш захиалгад үнэгүй`,
    },
  ];
  // Дэлгүүрийн амласан хүргэлтийн хугацаа — хэтрүүлбэл худалдан авагч мөнгөө буцааж авна
  const ub = product.sellerShop?.deliveryDaysUB;
  const aimag = product.sellerShop?.deliveryDaysAimag;
  if (ub) {
    facts.unshift({
      icon: <Clock size={18} />,
      title: `Улаанбаатарт ${ub} хоногт хүргэнэ${aimag ? ` · орон нутагт ${aimag} хоногт` : ''}`,
      text: product.purchase?.escrow
        ? 'Төлбөр орсноос хойш энэ хугацаанд хүргэгдээгүй бол захиалгаа цуцалж мөнгөө буцааж авна'
        : 'Дэлгүүрийн амласан хугацаа',
    });
  }
  if (product.purchase?.escrow) {
    facts.push({ icon: <ShieldCheck size={18} />, title: 'Аюулгүй төлбөр', text: 'QPay-ээр төлсөн мөнгө бараагаа авах хүртэл дундын дансанд хадгалагдана' });
    facts.push({ icon: <Package size={18} />, title: 'Буцаалт', text: 'Хүлээн авснаас хойш 72 цагийн дотор буцаалт хүсэх боломжтой' });
  } else if (product.purchase?.direct) {
    facts.push({ icon: <ShieldCheck size={18} />, title: 'Төлбөр', text: 'Захиалга өгсний дараа дэлгүүрт шууд төлнө' });
  }
  if (product.district) facts.push({ icon: <MapPin size={18} />, title: 'Байршил', text: product.district });

  return (
    <ul className="m-0 list-none divide-y divide-[var(--esl-border)] rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-0">
        {facts.map((f) => (
          <li key={f.title} className="flex items-start gap-3 px-4 py-3">
            <span className="mt-0.5 shrink-0" style={{ color: accent }}>{f.icon}</span>
            <div className="min-w-0">
              <p className="m-0 text-sm font-semibold text-[var(--esl-text-primary)]">{f.title}</p>
              <p className="m-0 text-xs leading-relaxed text-[var(--esl-text-muted)]">{f.text}</p>
            </div>
          </li>
        ))}
    </ul>
  );
}

export function readInfoSections(metadata: unknown): { title: string; body: string }[] {
  const raw = metadata && typeof metadata === 'object' ? (metadata as { sections?: unknown }).sections : null;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((x): x is { title: string; body: string } =>
      !!x && typeof (x as { title?: unknown }).title === 'string' && typeof (x as { body?: unknown }).body === 'string'
      && Boolean((x as { title: string }).title.trim()) && Boolean((x as { body: string }).body.trim()))
    .slice(0, 8);
}

/** Энгийн барааны дэлгэрэнгүй — нээгддэг/хаагддаг хэсгүүд (тайлбар, үзүүлэлт, дэлгүүрийн нэмсэн хэсгүүд) */
function ProductAbout({ product, className = 'mt-10 sm:mt-12' }: { product: DetailProduct; className?: string }) {
  const text = (product.description || '').trim();
  const meta = (product as { metadata?: unknown }).metadata;
  const rawSpecs = meta && typeof meta === 'object' ? (meta as { specs?: unknown }).specs : null;
  const hasSpecs = Array.isArray(rawSpecs) && rawSpecs.some((x) => x && typeof x === 'object' && String((x as { value?: unknown }).value || '').trim());
  const sections = readInfoSections(meta);
  const items: { key: string; title: string; content: React.ReactNode }[] = [];
  // Богино тайлбар дээд хэсэгт бүтнээрээ харагдсан тул доор давтахгүй
  if (text.length > 180) items.push({ key: 'desc', title: 'Барааны тайлбар', content: <p className="m-0 whitespace-pre-line text-[15px] leading-7 text-[var(--esl-text-secondary)]">{text}</p> });
  if (hasSpecs) items.push({ key: 'specs', title: 'Үзүүлэлт', content: <SpecsCard metadata={meta} bare /> });
  sections.forEach((sec, i) => items.push({ key: `s${i}`, title: sec.title, content: <p className="m-0 whitespace-pre-line text-[15px] leading-7 text-[var(--esl-text-secondary)]">{sec.body}</p> }));
  if (items.length === 0) return null;
  return (
    <section className={`${className} rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-5 sm:px-7`}>
      {items.map((it, i) => (
        <details key={it.key} open={i === 0} className="group border-b border-[var(--esl-border)] last:border-b-0">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-base font-bold text-[var(--esl-text-primary)] [&::-webkit-details-marker]:hidden">
            {it.title}
            <span className="text-xl leading-none text-[var(--esl-text-muted)] transition group-open:rotate-45">+</span>
          </summary>
          <div className="pb-5">{it.content}</div>
        </details>
      ))}
    </section>
  );
}

/* ═══════════════════════════════════════════
   REAL_ESTATE
   ═══════════════════════════════════════════ */
function RealEstateLayout({ product, price, config, contactHref }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string };
  contactHref: string | null;
}) {
  const propertyType = inferRealEstateType(product);
  const pricePerSqm =
    product.pricePerSqm && product.pricePerSqm > 0
      ? product.pricePerSqm
      : product.area && product.area > 0
        ? Math.round(price / product.area)
        : null;
  const mapsHref = product.district
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${product.district} ${product.name}`)}`
    : null;

  const specs: { icon: React.ReactNode; label: string; value: string }[] = [];
  if (product.area) specs.push({ icon: <Ruler size={18} className="text-[var(--esl-text-muted)]" />, label: 'Талбай', value: `${product.area}м²` });
  if (product.rooms != null && product.rooms > 0) {
    specs.push({ icon: <BedDouble size={18} className="text-[var(--esl-text-muted)]" />, label: 'Өрөө', value: String(product.rooms) });
  }
  if (product.floor != null && product.floor > 0) {
    specs.push({
      icon: <Building size={18} className="text-[var(--esl-text-muted)]" />,
      label: 'Давхар',
      value: `${product.floor}${product.totalFloors ? `/${product.totalFloors}` : ''}`,
    });
  }
  if (product.district) {
    specs.push({ icon: <MapPinned size={18} className="text-[var(--esl-text-muted)]" />, label: 'Дүүрэг', value: product.district });
  }

  return (
    <>
      <ProductTitle
        name={product.name}
        chips={[
          ...(propertyType ? [{ label: propertyType, color: config.color }] : []),
          ...(product.district ? [{ label: `📍 ${product.district}`, outline: true }] : []),
        ]}
      />
      <PriceBlock
        price={price}
        accent={config.color}
        subtitle={pricePerSqm != null ? `м² үнэ: ${formatPrice(pricePerSqm)}` : null}
      />
      {specs.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          {specs.map((s) => (
            <SpecCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
          ))}
        </div>
      )}
      <DescriptionCard text={product.description} accent={config.color} />
      {mapsHref && (
        <a
          href={mapsHref}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 no-underline transition hover:border-blue-400/40"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600">
            <MapPinned size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--esl-text-primary)]">Байршил харах</p>
            <p className="truncate text-xs text-[var(--esl-text-muted)]">{product.district} · газрын зураг</p>
          </div>
        </a>
      )}
      <div className="hidden sm:block">
        <ContactCta href={contactHref} color={config.color} icon={<Phone size={18} />} label={config.primaryCta} />
      </div>
    </>
  );
}

function inferRealEstateType(product: DetailProduct): string | null {
  const blob = `${product.name || ''} ${product.description || ''} ${product.category || ''}`.toLowerCase();
  if (/газар|талбай|зуслан|хашаа/.test(blob) && !/байр|орон\s*сууц|өртөө/.test(blob)) return 'Газар';
  if (/орон\s*сууц|байр|студи|пентхаус/.test(blob)) return 'Орон сууц';
  if (/хаус|байшин|гэр/.test(blob)) return 'Хаус';
  if (/оффис|office/.test(blob)) return 'Оффис';
  if (/агуулах|garage|гараж/.test(blob)) return 'Агуулах';
  if (product.rooms && product.rooms > 0) return 'Орон сууц';
  if (product.area && !product.rooms) return 'Газар';
  return 'Үл хөдлөх';
}

/* ═══════════════════════════════════════════
   AUTO
   ═══════════════════════════════════════════ */
function AutoLayout({ product, price, config, contactHref }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string; badge: string };
  contactHref: string | null;
}) {
  const chips = [
    { label: config.badge, color: config.color },
    ...(product.brand ? [{ label: product.brand, outline: true }] : []),
    ...(product.year ? [{ label: String(product.year), outline: true }] : []),
  ];

  const specs: { icon: React.ReactNode; label: string; value: string }[] = [];
  if (product.year) specs.push({ icon: <Calendar size={18} className="text-[var(--esl-text-muted)]" />, label: 'Он', value: String(product.year) });
  if (product.mileage) specs.push({ icon: <Gauge size={18} className="text-[var(--esl-text-muted)]" />, label: 'Гүйлт', value: `${(product.mileage / 1000).toFixed(0)} мян км` });
  if (product.fuelType) specs.push({ icon: <Fuel size={18} className="text-[var(--esl-text-muted)]" />, label: 'Шатахуун', value: product.fuelType });
  if (product.transmission) specs.push({ icon: <Settings2 size={18} className="text-[var(--esl-text-muted)]" />, label: 'Хурдны хайрцаг', value: product.transmission });
  if (product.district) specs.push({ icon: <MapPin size={18} className="text-[var(--esl-text-muted)]" />, label: 'Байршил', value: product.district });

  return (
    <>
      <ProductTitle name={product.name} chips={chips} />
      <PriceBlock price={price} accent={config.color} />
      {specs.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5">
          {specs.map((s) => (
            <SpecCard key={s.label} icon={s.icon} label={s.label} value={s.value} />
          ))}
        </div>
      )}
      <DescriptionCard text={product.description} accent={config.color} title="Техникийн үзүүлэлт" />
      <div className="hidden sm:block">
        <ContactCta href={contactHref} color={config.color} icon={<Calendar size={18} />} label={config.primaryCta} />
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   SERVICE
   ═══════════════════════════════════════════ */
function ServiceLayout({ product, price, config }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string; badge: string };
}) {
  const chips = [
    { label: config.badge, color: config.color },
    ...(product.district ? [{ label: product.district, outline: true }] : []),
  ];

  const info: { icon: React.ReactNode; label: string; value: string }[] = [];
  if (product.duration) info.push({ icon: <Timer size={16} />, label: 'Үргэлжлэх', value: `${product.duration} мин` });
  if (product.district) info.push({ icon: <MapPin size={16} />, label: 'Байршил', value: product.district });
  if (product.availableSlots != null) {
    info.push({ icon: <Calendar size={16} />, label: 'Слот', value: `${product.availableSlots}` });
  }

  return (
    <>
      <ProductTitle name={product.name} chips={chips} />
      <RatingRow rating={product.rating} reviewCount={product.reviewCount} />
      <PriceBlock price={price} accent={config.color} subtitle="Үйлчилгээний үнэ" />
      <InfoStrip items={info} />
      <DescriptionCard text={product.description} accent={config.color} />
      <div className="hidden rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 sm:block">
        <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-[var(--esl-text-primary)]">
          <Calendar size={16} /> Цаг сонгох
        </p>
        <input
          type="date"
          className="w-full rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[var(--esl-border-focus)]"
        />
        <button
          type="button"
          className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white"
          style={{ background: config.color }}
        >
          <Clock size={18} /> {config.primaryCta}
        </button>
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   CONSTRUCTION
   ═══════════════════════════════════════════ */
function ConstructionLayout({ product, price, config, contactHref }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string; badge: string };
  contactHref: string | null;
}) {
  const sold = product.soldUnits || 0;
  const total = product.totalUnits || 1;
  const progress = Math.min(100, Math.round((sold / total) * 100));

  return (
    <>
      <ProductTitle name={product.name} chips={[{ label: config.badge, color: config.color }]} />
      <PriceBlock
        price={price}
        accent={config.color}
        subtitle={product.pricePerSqm ? `м²-ийн үнэ: ${formatPrice(product.pricePerSqm)}` : null}
      />
      <div className="space-y-2 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <div className="flex justify-between text-sm">
          <span className="font-medium text-[var(--esl-text-primary)]">Борлуулалтын явц</span>
          <span className="font-bold text-[var(--esl-text-primary)]">{sold}/{total} нэгж</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-[var(--esl-bg-section)]">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, background: config.color }} />
        </div>
        <p className="text-xs text-[var(--esl-text-muted)]">{progress}% борлуулагдсан</p>
      </div>
      {product.completionDate && (
        <InfoStrip items={[{ icon: <Building2 size={16} />, label: 'Ашиглалтад орох', value: product.completionDate }]} />
      )}
      <DescriptionCard text={product.description} accent={config.color} />
      <div className="hidden sm:block">
        <ContactCta href={contactHref} color={config.color} icon={<Package size={18} />} label={config.primaryCta} />
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   PRE_ORDER
   ═══════════════════════════════════════════ */
function PreOrderLayout({ product, price, config }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string; badge: string };
}) {
  const current = product.currentBatch || 0;
  const min = product.minBatch || 1;
  const progress = Math.min(Math.round((current / min) * 100), 100);
  const [now] = useState(() => Date.now());
  const deadline = product.deliveryEstimate ? new Date(product.deliveryEstimate) : null;
  const daysLeft = deadline ? Math.max(0, Math.ceil((deadline.getTime() - now) / 86400000)) : null;

  return (
    <>
      <ProductTitle name={product.name} chips={[{ label: config.badge, color: config.color }]} />
      <PriceBlock
        price={price}
        accent={config.color}
        subtitle={
          product.advancePercent
            ? `Урьдчилгаа ${product.advancePercent}% · ${formatPrice(Math.round((price * product.advancePercent) / 100))}`
            : 'Урьдчилсан захиалга'
        }
      />
      <div className="space-y-2 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <div className="flex justify-between text-sm">
          <span className="font-medium text-[var(--esl-text-primary)]">Захиалга цугласан</span>
          <span className="font-bold text-[var(--esl-text-primary)]">{current}/{min}</span>
        </div>
        <div className="h-3 overflow-hidden rounded-full bg-[var(--esl-bg-section)]">
          <div className="h-full rounded-full transition-all duration-500" style={{ width: `${progress}%`, background: config.color }} />
        </div>
        {daysLeft !== null && (
          <p className="text-xs text-[var(--esl-text-muted)]">{daysLeft} хоног үлдсэн</p>
        )}
      </div>
      <DescriptionCard text={product.description} accent={config.color} />
      <div className="hidden sm:block">
        <AddToCartButton product={product} label={config.primaryCta} />
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════
   DIGITAL
   ═══════════════════════════════════════════ */
function DigitalLayout({ product, price, config }: {
  product: DetailProduct;
  price: number;
  config: { color: string; primaryCta: string; badge: string };
}) {
  const chips = [{ label: config.badge, color: config.color }];
  const info: { icon: React.ReactNode; label: string; value: string }[] = [];
  if (product.fileType) info.push({ icon: <FileText size={16} />, label: 'Төрөл', value: product.fileType });
  if (product.fileSize) info.push({ icon: <HardDrive size={16} />, label: 'Хэмжээ', value: product.fileSize });
  if (product.downloadCount !== undefined) {
    info.push({ icon: <Download size={16} />, label: 'Татсан', value: `${product.downloadCount}` });
  }

  return (
    <>
      <ProductTitle name={product.name} chips={chips} />
      <PriceBlock price={price} accent={config.color} subtitle="Дижитал бүтээгдэхүүн · шууд татах" />
      <InfoStrip items={info} />
      <DescriptionCard text={product.description} accent={config.color} />
      <TrustBadges accent={config.color} purchase={product.purchase} />
      <div className="hidden sm:block">
        <AddToCartButton product={product} label={config.primaryCta} />
      </div>
    </>
  );
}

/* ═══ Shared helpers ═══ */

function parseTokenUser(token: string): { id?: string; userId?: string; name?: string } {
  try {
    return JSON.parse(atob(token.split('.')[1])) as { id?: string; userId?: string; name?: string };
  } catch {
    return {};
  }
}

function ContactCta({ href, color, icon, label }: { href: string | null; color: string; icon: React.ReactNode; label: string }) {
  const className = 'flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-semibold text-white';

  if (!href) {
    return (
      <button disabled className={`${className} cursor-not-allowed opacity-60`} style={{ background: color }} type="button">
        {icon} Холбогдох утас алга
      </button>
    );
  }

  return (
    <a href={href} className={`${className} no-underline`} style={{ background: color }}>
      {icon} {label}
    </a>
  );
}

function phoneHref(phone?: string | null): string | null {
  if (!phone) return null;
  const normalized = phone.replace(/[^\d+]/g, '');
  return normalized ? `tel:${normalized}` : null;
}

function canUseSameSiteBack(): boolean {
  if (typeof window === 'undefined') return false;
  if (window.history.length <= 1) return false;
  if (!document.referrer) return false;
  try {
    return new URL(document.referrer).origin === window.location.origin;
  } catch {
    return false;
  }
}

function SpecCard({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--esl-bg-section)]">{icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] text-[var(--esl-text-muted)]">{label}</p>
        <p className="truncate text-sm font-bold text-[var(--esl-text-primary)]">{value}</p>
      </div>
    </div>
  );
}

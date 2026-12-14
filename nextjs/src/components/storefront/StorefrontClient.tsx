'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck, CalendarDays, Clock, CreditCard, ExternalLink, Lock, Mail, MapPin, MessageCircle, Package,
  Phone, RotateCcw, Search, Share2, Store, Truck, Users, X,
} from 'lucide-react';
import { ShareModal } from '@/components/shared/ShareModal';
import { ShopSiteHeader, ShopSiteFooter } from './ShopSiteChrome';
import Toast, { useToast } from '@/components/shared/Toast';
import ProductCard from '@/components/store/ProductCard';
import SafeImage from '@/components/ui/SafeImage';
import { readTryOn } from '@/lib/tryon';
import { useCartStore } from '@/lib/cart';
import { useHydrated } from '@/lib/hooks/useHydrated';
import type { Product } from '@/lib/api';
import { districtLabel } from '@/lib/location/districtLabel';
import { categoryPathInfo, categoryLabel } from '@/lib/marketplaceCategories';
import type { PublicShop, PublicWorkingHour, StorefrontPaymentFacts } from '@/lib/storefront-public';
import { FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from '@/lib/order-pricing-constants';

const WL_KEY = 'eseller_wishlist';
const EMPTY_SET: Set<string> = new Set();
function loadWishlist(): Set<string> {
  try {
    const raw = localStorage.getItem(WL_KEY);
    return raw ? new Set(JSON.parse(raw) as string[]) : new Set();
  } catch {
    return new Set();
  }
}

interface ProductData {
  metadata?: unknown;
  _id: string; id?: string; name: string; price: number; salePrice?: number | null;
  images?: string[]; emoji?: string | null; category?: string | null;
  rating?: number | null; reviewCount?: number | null; stock?: number | null; createdAt?: string;
}

type StorefrontBannerData = { imageUrl?: string; title?: string; subtitle?: string; ctaText?: string; ctaHref?: string };

const TYPE_LABELS: Record<string, string> = {
  store: 'Онлайн дэлгүүр',
  general: 'Онлайн дэлгүүр',
  preorder: 'Захиалгын дэлгүүр',
  order: 'Захиалгат үйлдвэрлэл',
  digital: 'Дижитал бараа',
  service: 'Үйлчилгээ',
  agent: 'ҮХХ агент',
  company: 'Барилгын компани',
  auto_dealer: 'Авто худалдаа',
};

const DAY_NAMES = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];

type SortKey = 'newest' | 'price_asc' | 'price_desc';

/** "beauty-health-арьс-арчилгаа" → "Арьс арчилгаа" (хамгийн нарийн түвшин) */
export function productCategoryName(value?: string | null): string {
  if (!value) return '';
  const path = categoryPathInfo(value);
  const last = path?.segments?.at(-1) as { label?: string } | undefined;
  return last?.label || path?.label || categoryLabel(value);
}

function joinedLabel(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()} оны ${d.getMonth() + 1}-р сараас`;
}

export default function StorefrontClient({
  shop, products, totalProducts, payment, coverImage, workingHours = [], base,
}: {
  /** Сайтын доторх замын эхлэл: eseller.mn дээр "/s/slug", өөрийн домайн дээр "" */
  base?: string;
  shop: PublicShop;
  products: ProductData[];
  totalProducts?: number;
  payment?: StorefrontPaymentFacts;
  coverImage?: string | null;
  workingHours?: PublicWorkingHour[];
}) {
  const router = useRouter();
  const siteBase = base ?? `/s/${shop.slug}`;
  const cart = useCartStore();
  const toast = useToast();
  const hydrated = useHydrated();
  const [wishOverride, setWishOverride] = useState<Set<string> | null>(null);
  const wishlist = wishOverride ?? (hydrated ? loadWishlist() : EMPTY_SET);
  const [shareOpen, setShareOpen] = useState(false);
  const [chatLoading, setChatLoading] = useState(false);
  const [query, setQuery] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [sort, setSort] = useState<SortKey>('newest');

  const cfg = (shop.storefrontConfig || {}) as Record<string, unknown>;
  const primaryColor = (typeof cfg.primaryColor === 'string' && cfg.primaryColor) || '#E8242C';
  const heroTitle = typeof cfg.heroTitle === 'string' ? cfg.heroTitle : '';
  const description = (typeof cfg.heroSubtitle === 'string' && cfg.heroSubtitle) || (typeof cfg.description === 'string' ? cfg.description : '');
  const banners = Array.isArray(cfg.banners) ? (cfg.banners as StorefrontBannerData[]) : [];
  const socialLinks = (cfg.socialLinks as Record<string, string>) || {};
  const contactInfo = (cfg.contactInfo as Record<string, string>) || {};
  const logoUrl = (typeof cfg.logoUrl === 'string' && cfg.logoUrl) || shop.logo;
  // Тохиргооны "Зарлал" ба "Хөлийн текст" өмнө нь хадгалагддаг ч хаана ч харагддаггүй байв
  const announcement = cfg.showAnnouncement === true && typeof cfg.announcement === 'string' ? cfg.announcement.trim() : '';
  const footerText = typeof cfg.footerText === 'string' ? cfg.footerText.trim() : '';
  const preorder = (cfg.preorder ?? null) as
    | { sourceCountry?: string | null; deliveryDays?: number | null; minimumOrderQty?: number | null; advancePaymentPct?: number | null }
    | null;

  const phone = contactInfo.phone || shop.phone || '';
  const district = districtLabel(shop.district);
  const location = [district, contactInfo.address || shop.address].filter(Boolean).join(', ');
  const productTotal = totalProducts ?? products.length;
  const typeLabel = TYPE_LABELS[shop.industry || 'store'] || TYPE_LABELS.store;
  const verified = shop.locationStatus === 'verified';
  const hasShowroom = products.some((p) => readTryOn(p.metadata) !== null);
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/s/${shop.slug}` : `https://eseller.mn/s/${shop.slug}`;

  // Ангиллын шүүлтүүр — зөвхөн энэ дэлгүүрийн бараанд байгаа ангиллууд
  const categories = useMemo(() => {
    const counts = new Map<string, { label: string; count: number }>();
    for (const p of products) {
      const label = productCategoryName(p.category);
      if (!label || label === 'Ангилалгүй') continue;
      const cur = counts.get(label);
      counts.set(label, { label, count: (cur?.count || 0) + 1 });
    }
    return [...counts.values()].sort((a, b) => b.count - a.count);
  }, [products]);

  const visibleProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = products.filter((p) => {
      if (activeCat !== 'all' && productCategoryName(p.category) !== activeCat) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
    const price = (p: ProductData) => p.salePrice || p.price;
    if (sort === 'price_asc') list.sort((a, b) => price(a) - price(b));
    if (sort === 'price_desc') list.sort((a, b) => price(b) - price(a));
    return list;
  }, [products, query, activeCat, sort]);

  const quickAdd = useCallback((p: Product) => {
    cart.add(p, 1);
    toast.show(`${p.name} сагсанд нэмэгдлээ`, 'ok');
  }, [cart, toast]);

  const toggleWish = useCallback((id: string) => {
    setWishOverride((prev) => {
      const n = new Set(prev ?? loadWishlist());
      if (n.has(id)) n.delete(id); else n.add(id);
      try { localStorage.setItem(WL_KEY, JSON.stringify([...n])); } catch { /* ignore */ }
      return n;
    });
  }, []);

  const startChat = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      toast.show('Чатлахын тулд нэвтэрнэ үү', 'warn');
      router.push(`/login?redirect=${encodeURIComponent(`/s/${shop.slug}`)}`);
      return;
    }
    setChatLoading(true);
    try {
      const res = await fetch('/api/chat/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ shopId: shop.id, customerName: 'Хэрэглэгч' }),
      });
      const data = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok) throw new Error(data.error || 'Чат үүсгэж чадсангүй');
      router.push(data.id ? `/dashboard/chat?c=${data.id}` : '/dashboard/chat');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Чат үүсгэж чадсангүй', 'error');
    } finally {
      setChatLoading(false);
    }
  }, [router, shop.id, shop.slug, toast]);

  // Баталгааны мэдээлэл — дэлгүүрийн бодит төлбөрийн аргаас хамаарна (худал амлалт өгөхгүй)
  const payMethods = [
    payment?.escrow ? 'QPay' : null,
    payment?.bank ? 'дансаар шилжүүлэг' : null,
    payment?.qpayQr ? 'дэлгүүрийн QPay QR' : null,
  ].filter(Boolean) as string[];
  const guarantees = [
    payment?.escrow
      ? { icon: Lock, title: 'Дундын данс', text: 'QPay-ээр төлсөн мөнгө тань хадгалагдаж, бараагаа хүлээн авсны дараа дэлгүүрт шилжинэ.' }
      : null,
    { icon: Truck, title: 'Хүргэлт', text: `${FREE_DELIVERY_THRESHOLD.toLocaleString()}₮-өөс дээш захиалгад үнэгүй, бусад тохиолдолд ${DELIVERY_FEE.toLocaleString()}₮.` },
    payMethods.length > 0
      ? { icon: CreditCard, title: 'Төлбөр', text: `${payMethods.join(', ')}${payment?.ebarimt ? ' · еБаримт олгоно' : ''}` }
      : null,
    payment?.escrow
      ? { icon: RotateCcw, title: 'Буцаалт', text: 'Хүргэгдсэнээс хойш 72 цагийн дотор захиалгаасаа буцаалт хүснэ.' }
      : { icon: RotateCcw, title: 'Буцаалт', text: 'Буцаалт, солилтыг дэлгүүртэй шууд тохиролцоно.' },
  ].filter(Boolean) as { icon: typeof Lock; title: string; text: string }[];

  const todayHours = hydrated ? workingHours.find((h) => h.dayOfWeek === new Date().getDay()) : undefined;

  return (
    <div id="top" className="min-h-screen" style={{ background: 'var(--esl-bg-page)', scrollBehavior: 'smooth' }}>
      <ShopSiteHeader name={shop.name} logoUrl={logoUrl} primaryColor={primaryColor} cartCount={hydrated ? cart.items.reduce((n, i) => n + (i.qty || 1), 0) : 0} base={siteBase} onHome />
      {announcement && (
        <div className="px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm" style={{ background: primaryColor }}>
          {announcement}
        </div>
      )}

      {/* ═══ COVER ═══ */}
      <div className="relative h-44 overflow-hidden sm:h-64 lg:h-80" style={{ background: `linear-gradient(120deg, #111 0%, #1c1c24 45%, ${primaryColor} 140%)` }}>
        {coverImage ? (
          <>
            <SafeImage src={coverImage} alt={`${shop.name} cover`} className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />
          </>
        ) : (
          // Cover оруулаагүй дэлгүүрт брэндийн өнгөтэй цэвэр дэвсгэр (барааны зургийг баннер болгохгүй)
          <div
            className="absolute inset-0 opacity-[.18]"
            style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.55) 1px, transparent 1px)', backgroundSize: '18px 18px' }}
          />
        )}
      </div>

      {/* ═══ ДЭЛГҮҮРИЙН МЭДЭЭЛЭЛ ═══ */}
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <section
          className="relative -mt-12 rounded-2xl border p-5 sm:-mt-16 sm:p-6"
          style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', boxShadow: 'var(--esl-shadow-card)' }}
        >
          <div className="flex flex-col gap-5 md:flex-row md:items-start">
            <div className="flex min-w-0 flex-1 gap-4">
              <div
                className="-mt-12 flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border-4 sm:-mt-14 sm:h-24 sm:w-24"
                style={{ borderColor: 'var(--esl-bg-card)', background: logoUrl ? '#fff' : primaryColor }}
              >
                {logoUrl ? (
                  <SafeImage src={logoUrl} alt={shop.name} className="h-full w-full object-cover" />
                ) : (
                  <span className="text-3xl font-black text-white">{shop.name.charAt(0).toUpperCase()}</span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-black leading-tight sm:text-2xl" style={{ color: 'var(--esl-text-primary)' }}>
                    {heroTitle || shop.name}
                  </h1>
                  {verified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-500">
                      <BadgeCheck className="h-3.5 w-3.5" /> Баталгаажсан
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm" style={{ color: 'var(--esl-text-muted)' }}>
                  <Store className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />{typeLabel}
                  {shop.joinedAt ? <> · eseller.mn-д {joinedLabel(shop.joinedAt)}</> : null}
                </p>
                {description && (
                  <p className="mt-3 max-w-2xl text-sm leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{description}</p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 md:justify-end">
              <button
                type="button"
                onClick={startChat}
                disabled={chatLoading}
                className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border-0 px-4 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                style={{ background: primaryColor }}
              >
                <MessageCircle className="h-4 w-4" /> {chatLoading ? 'Нээж байна…' : 'Чатлах'}
              </button>
              {phone && (
                <a
                  href={`tel:${phone}`}
                  className="inline-flex h-10 items-center gap-2 rounded-xl border px-4 text-sm font-semibold no-underline transition hover:bg-[var(--esl-bg-section)]"
                  style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
                >
                  <Phone className="h-4 w-4" /> Залгах
                </a>
              )}
              <button
                type="button"
                onClick={() => setShareOpen(true)}
                aria-label="Хуваалцах"
                className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border bg-transparent transition hover:bg-[var(--esl-bg-section)]"
                style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Тоон үзүүлэлт */}
          <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-4 sm:grid-cols-4" style={{ borderColor: 'var(--esl-border)' }}>
            <Stat icon={Package} label="Бараа" value={`${productTotal}`} />
            <Stat icon={MapPin} label="Байршил" value={district || (shop.address ? 'Улаанбаатар' : '—')} />
            <Stat icon={Clock} label="Өнөөдөр" value={todayHours ? (todayHours.isClosed ? 'Амарна' : `${todayHours.openTime}–${todayHours.closeTime}`) : 'Онлайн захиалга'} />
            <Stat icon={CalendarDays} label="Нэгдсэн" value={shop.joinedAt ? `${new Date(shop.joinedAt).getFullYear()} он` : '—'} />
          </div>

          {(preorder || shop.allowSellers || hasShowroom) && (
            <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
              {preorder?.sourceCountry && <Pill>Захиалах улс: {preorder.sourceCountry.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '').trim()}</Pill>}
              {preorder?.deliveryDays ? <Pill>~{preorder.deliveryDays} хоногт ирнэ</Pill> : null}
              {preorder?.advancePaymentPct ? <Pill>Урьдчилгаа {preorder.advancePaymentPct}%</Pill> : null}
              {shop.allowSellers && (
                <Pill><Users className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />Борлуулагч болох боломжтой — {shop.sellerCommission || 10}% комисс</Pill>
              )}
              {hasShowroom && (
                <Link href={`/s/${shop.slug}/showroom`} className="no-underline"><Pill>3D шоурум · өмсөж үзэх →</Pill></Link>
              )}
            </div>
          )}
        </section>
      </div>

      {banners.length > 0 && (
        <div className="mx-auto mt-6 max-w-6xl px-4 sm:px-6">
          <BannerSlider banners={banners} primaryColor={primaryColor} />
        </div>
      )}

      {/* ═══ БАРАА ═══ */}
      <section id="products" className="scroll-mt-16 mx-auto max-w-6xl px-4 pb-10 pt-8 sm:px-6">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-black" style={{ color: 'var(--esl-text-primary)' }}>
            Бүх бараа <span className="text-sm font-semibold" style={{ color: 'var(--esl-text-muted)' }}>({productTotal})</span>
          </h2>
          {products.length > 0 && (
            <div className="flex gap-2">
              <label className="relative flex-1 sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--esl-text-muted)' }} />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Дэлгүүрээс хайх"
                  aria-label="Дэлгүүрээс бараа хайх"
                  className="h-10 w-full rounded-xl border pl-9 pr-8 text-sm outline-none focus:border-[#E8242C]"
                  style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
                />
                {query && (
                  <button type="button" onClick={() => setQuery('')} aria-label="Цэвэрлэх" className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1" style={{ color: 'var(--esl-text-muted)' }}>
                    <X className="h-4 w-4" />
                  </button>
                )}
              </label>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as SortKey)}
                aria-label="Эрэмбэлэх"
                className="h-10 rounded-xl border px-3 text-sm outline-none"
                style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
              >
                <option value="newest">Шинэ эхэндээ</option>
                <option value="price_asc">Үнэ өсөхөөр</option>
                <option value="price_desc">Үнэ буурахаар</option>
              </select>
            </div>
          )}
        </div>

        {categories.length > 1 && (
          <div className="mb-5 flex gap-2 overflow-x-auto pb-1">
            {[{ label: 'Бүгд', count: products.length, key: 'all' }, ...categories.map((c) => ({ ...c, key: c.label }))].map((c) => {
              const active = activeCat === c.key;
              return (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setActiveCat(c.key)}
                  className="shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition"
                  style={active
                    ? { background: primaryColor, borderColor: primaryColor, color: '#fff' }
                    : { background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-secondary)' }}
                >
                  {c.label} <span className="opacity-70">{c.count}</span>
                </button>
              );
            })}
          </div>
        )}

        {products.length === 0 ? (
          <div className="rounded-2xl border px-6 py-16 text-center" style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)' }}>
            <Package className="mx-auto mb-3 h-10 w-10" style={{ color: 'var(--esl-text-muted)' }} />
            <p className="text-lg font-bold" style={{ color: 'var(--esl-text-primary)' }}>Энэ дэлгүүр бараагаа удахгүй нэмнэ</p>
            {phone && <p className="mx-auto mt-2 max-w-sm text-sm" style={{ color: 'var(--esl-text-muted)' }}>Асуух зүйл байвал <a href={`tel:${phone}`} className="font-semibold no-underline" style={{ color: primaryColor }}>{phone}</a> утсаар холбогдоорой</p>}
          </div>
        ) : visibleProducts.length === 0 ? (
          <p className="py-12 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>Хайлтад тохирох бараа олдсонгүй</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
            {visibleProducts.map((p) => {
              const id = p._id || p.id || '';
              return (
                <ProductCard
                  key={id}
                  product={p as unknown as Product}
                  subtitle={productCategoryName(p.category)}
                  onClick={(pid) => router.push(`${siteBase}/p/${pid}`)}
                  onQuickAdd={quickAdd}
                  isWished={wishlist.has(id)}
                  onToggleWish={toggleWish}
                />
              );
            })}
          </div>
        )}
        {productTotal > products.length && (
          <p className="mt-6 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>
            Сүүлийн {products.length} бараа харагдаж байна · нийт {productTotal}
          </p>
        )}
      </section>

      {/* ═══ ДЭЛГҮҮРИЙН ТУХАЙ ═══ */}
      <section id="about" className="scroll-mt-16 border-t" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-section)' }}>
        <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:px-6 lg:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 id="contact" className="scroll-mt-20 mb-4 text-lg font-black" style={{ color: 'var(--esl-text-primary)' }}>Бидний тухай · Холбоо барих</h2>
            <div className="space-y-3 rounded-2xl border p-5 text-sm" style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-secondary)' }}>
              {location && (
                <InfoRow icon={MapPin}>
                  {location}
                  {shop.mapUrl && (
                    <a href={shop.mapUrl} target="_blank" rel="noopener" className="ml-2 inline-flex items-center gap-0.5 text-xs font-semibold no-underline" style={{ color: primaryColor }}>
                      Газрын зураг <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </InfoRow>
              )}
              {phone && <InfoRow icon={Phone}><a href={`tel:${phone}`} className="no-underline" style={{ color: 'var(--esl-text-primary)' }}>{phone}</a></InfoRow>}
              {contactInfo.email && <InfoRow icon={Mail}>{contactInfo.email}</InfoRow>}
              {workingHours.length > 0 ? (
                <InfoRow icon={Clock}>
                  <ul className="m-0 grid list-none grid-cols-2 gap-x-6 gap-y-1 p-0">
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                      const h = workingHours.find((w) => w.dayOfWeek === d);
                      if (!h) return null;
                      return (
                        <li key={d} className="flex justify-between gap-3 text-xs">
                          <span>{DAY_NAMES[d]}</span>
                          <span style={{ color: 'var(--esl-text-primary)' }}>{h.isClosed ? 'Амарна' : `${h.openTime}–${h.closeTime}`}</span>
                        </li>
                      );
                    })}
                  </ul>
                </InfoRow>
              ) : contactInfo.workingHours ? (
                <InfoRow icon={Clock}>{contactInfo.workingHours}</InfoRow>
              ) : null}
              {shop.joinedAt && <InfoRow icon={CalendarDays}>eseller.mn-д {joinedLabel(shop.joinedAt)} худалдаалж байна</InfoRow>}
              <SocialLinks links={socialLinks} />
            </div>
          </div>

          <div>
            <h2 className="mb-4 text-lg font-black" style={{ color: 'var(--esl-text-primary)' }}>Худалдан авалтын нөхцөл</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              {guarantees.map(({ icon: Icon, title, text }) => (
                <div key={title} className="rounded-2xl border p-4" style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)' }}>
                  <Icon className="mb-2 h-5 w-5" style={{ color: primaryColor }} />
                  <p className="text-sm font-bold" style={{ color: 'var(--esl-text-primary)' }}>{title}</p>
                  <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--esl-text-muted)' }}>{text}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-xs" style={{ color: 'var(--esl-text-muted)' }}>
              Дэлгэрэнгүйг <Link href="/terms" className="underline" style={{ color: 'var(--esl-text-secondary)' }}>үйлчилгээний нөхцөл</Link>,{' '}
              <Link href="/help" className="underline" style={{ color: 'var(--esl-text-secondary)' }}>тусламж</Link>-аас үзнэ үү.
            </p>
          </div>
        </div>
      </section>

      <ShopSiteFooter name={shop.name} phone={phone} email={contactInfo.email} location={location} footerText={footerText} primaryColor={primaryColor} />

      <Toast />
      <ShareModal isOpen={shareOpen} onClose={() => setShareOpen(false)} url={shareUrl} title={shop.name} description={`${shop.name} — eseller.mn дэлгүүр`} />
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: typeof Package; label: string; value: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: 'var(--esl-bg-section)', color: 'var(--esl-text-secondary)' }}>
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px]" style={{ color: 'var(--esl-text-muted)' }}>{label}</p>
        <p className="truncate text-sm font-bold" style={{ color: 'var(--esl-text-primary)' }}>{value}</p>
      </div>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full border px-3 py-1" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-section)', color: 'var(--esl-text-secondary)' }}>
      {children}
    </span>
  );
}

function InfoRow({ icon: Icon, children }: { icon: typeof Package; children: React.ReactNode }) {
  return (
    <div className="flex gap-3">
      <Icon className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--esl-text-muted)' }} />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

function SocialLinks({ links }: { links: Record<string, string> }) {
  const items = [
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'tiktok', label: 'TikTok' },
    { key: 'youtube', label: 'YouTube' },
  ].filter((i) => typeof links[i.key] === 'string' && /^https?:\/\//i.test(links[i.key]));
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2 pt-1">
      {items.map((i) => (
        <a
          key={i.key}
          href={links[i.key]}
          target="_blank"
          rel="noopener"
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold no-underline"
          style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
        >
          {i.label} <ExternalLink className="h-3 w-3" />
        </a>
      ))}
    </div>
  );
}

/* ═══ Banner Slider ═══ */
function BannerSlider({ banners, primaryColor }: { banners: StorefrontBannerData[]; primaryColor: string }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    if (banners.length <= 1) return;
    const timer = setInterval(() => setActive((i) => (i + 1) % banners.length), 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  const b = banners[active];
  if (!b) return null;

  return (
    <section className="relative overflow-hidden rounded-2xl" style={{ height: 260 }}>
      {b.imageUrl && <SafeImage src={b.imageUrl} alt={b.title || ''} className="absolute inset-0 h-full w-full object-cover" />}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 p-6">
        {b.title && <h2 className="mb-2 text-2xl font-black text-white md:text-3xl">{b.title}</h2>}
        {b.subtitle && <p className="mb-4 max-w-lg text-sm text-white/80">{b.subtitle}</p>}
        {b.ctaText && (
          <a href={b.ctaHref || '#products'} className="inline-block rounded-xl px-6 py-3 text-sm font-bold text-white no-underline" style={{ background: primaryColor }}>
            {b.ctaText}
          </a>
        )}
      </div>
      {banners.length > 1 && (
        <div className="absolute bottom-3 right-6 flex gap-1.5">
          {banners.map((_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Баннер ${i + 1}`}
              onClick={() => setActive(i)}
              className="h-2 w-2 cursor-pointer rounded-full border-none transition-all"
              style={{ background: i === active ? '#fff' : 'rgba(255,255,255,0.4)' }}
            />
          ))}
        </div>
      )}
    </section>
  );
}

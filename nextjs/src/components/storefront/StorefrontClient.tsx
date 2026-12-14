'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  BadgeCheck, Clock, CreditCard, ExternalLink, Lock, Mail, MapPin, MessageCircle, Package,
  Phone, RotateCcw, Search, Share2, Truck, Users, X,
} from 'lucide-react';
import { ShareModal } from '@/components/shared/ShareModal';
import { ShopSiteHeader, ShopSiteFooter } from './ShopSiteChrome';
import ProductSpotlight from './ProductSpotlight';
import { readShopTheme, shopThemeStyle } from '@/lib/shop-theme';
import { readFaqs, readPolicies, readSocials } from '@/lib/shop-content';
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
  soldUnits?: number | null; description?: string | null;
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

type TabKey = 'all' | 'new' | 'sale' | 'best';

/** "beauty-health-арьс-арчилгаа" → "Арьс арчилгаа" (хамгийн нарийн түвшин) */
export function productCategoryName(value?: string | null): string {
  if (!value) return '';
  const path = categoryPathInfo(value);
  const last = path?.segments?.at(-1) as { label?: string } | undefined;
  return last?.label || path?.label || categoryLabel(value);
}

function isOnSale(p: { price: number; salePrice?: number | null }): boolean {
  return !!(p.salePrice && p.salePrice > 0 && p.salePrice < p.price);
}

export default function StorefrontClient({
  shop, products, totalProducts, payment, coverImage, workingHours = [], base, posts = [],
}: {
  /** Сүүлийн нийтлэлүүд (нүүрэнд) */
  posts?: { id: string; title: string; excerpt: string; coverImage: string | null; publishedAt: string | null }[];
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
  // Бараа 12-оор харуулж "Үргэлжлүүлэх"-ээр нэмнэ
  const [shown, setShown] = useState(12);
  // Толгойн "Хямдрал" (?tab=sale) холбоосоор ирвэл тэр табаар эхэлнэ
  const [tab, setTab] = useState<TabKey>(() => {
    if (typeof window === 'undefined') return 'all';
    const t = new URLSearchParams(window.location.search).get('tab');
    return t === 'sale' || t === 'new' || t === 'best' ? t : 'all';
  });
  // "Хайх" (?focus=search) холбоос
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('focus') === 'search') {
      window.setTimeout(() => document.getElementById('shop-search')?.focus(), 300);
    }
  }, []);

  const cfg = (shop.storefrontConfig || {}) as Record<string, unknown>;
  const primaryColor = (typeof cfg.primaryColor === 'string' && cfg.primaryColor) || '#E8242C';
  const heroTitle = typeof cfg.heroTitle === 'string' ? cfg.heroTitle : '';
  const heroSubtitle = typeof cfg.heroSubtitle === 'string' ? cfg.heroSubtitle.trim() : '';
  const aboutRaw = typeof cfg.description === 'string' ? cfg.description.trim() : '';
  const ctaText = (typeof cfg.ctaText === 'string' && cfg.ctaText.trim()) || 'Бараа үзэх';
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
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}${siteBase || '/'}` : `https://eseller.mn/s/${shop.slug}`;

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
      if (tab === 'sale' && !isOnSale(p)) return false;
      if (tab === 'best' && !(p.soldUnits && p.soldUnits > 0)) return false;
      return true;
    });
    if (tab === 'new') list.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    if (tab === 'best') list.sort((a, b) => (b.soldUnits || 0) - (a.soldUnits || 0));
    return list;
  }, [products, query, activeCat, tab]);
  const saleCount = useMemo(() => products.filter(isOnSale).length, [products]);
  const bestCount = useMemo(() => products.filter((p) => p.soldUnits && p.soldUnits > 0).length, [products]);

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

  // Чат дэлгүүрийн сайт дотроо нээгдэнэ (нэвтрээгүй бол сайтын нэвтрэх хуудас руу)
  const startChat = useCallback(() => {
    setChatLoading(true);
    router.push(`${siteBase}/chat`);
  }, [router, siteBase]);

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

  // Дэлгүүрийн өөрөө бичсэн нөхцөл (хоосон бол системийн бодит дүрэм), түгээмэл асуулт
  const policies = readPolicies(cfg);
  const faqs = readFaqs(cfg);
  const terms = [
    { icon: Truck, title: 'Хүргэлтийн нөхцөл', text: policies.delivery || `${FREE_DELIVERY_THRESHOLD.toLocaleString()}₮-өөс дээш захиалгад хүргэлт үнэгүй, бусад тохиолдолд ${DELIVERY_FEE.toLocaleString()}₮.` },
    { icon: CreditCard, title: 'Төлбөрийн мэдээлэл', text: policies.payment || (payMethods.length ? `Төлбөрийн арга: ${payMethods.join(', ')}.${payment?.ebarimt ? ' еБаримт олгоно.' : ''}` : 'Захиалга өгөхөд төлбөрийн заавар харагдана.') },
    { icon: RotateCcw, title: 'Үйлчилгээний нөхцөл', text: policies.service || (payment?.escrow ? 'QPay-ээр төлсөн мөнгө бараагаа авах хүртэл дундын дансанд хадгалагдана. Хүргэгдсэнээс хойш 72 цагийн дотор буцаалт хүсэх боломжтой.' : 'Буцаалт, солилтыг дэлгүүртэй шууд тохиролцоно.') },
  ];

  // Нүүрний төрөл: "products" = онцлох барааны слайдер (zerofit маягийн), "cover" = нүүр зураг + дэлгүүрийн гарчиг.
  // Тохируулаагүй бол: нүүр зураг байвал cover, үгүй бол бараа.
  const spotlight = [...products]
    .filter((p) => p.images?.[0])
    .sort((a, b) => Number(isOnSale(b)) - Number(isOnSale(a)) || (b.soldUnits || 0) - (a.soldUnits || 0))
    .slice(0, 3)
    .map((p) => ({ _id: p._id, name: p.name, price: p.price, salePrice: p.salePrice, images: p.images, description: p.description }));
  const heroMode = cfg.heroMode === 'cover' || cfg.heroMode === 'products' ? cfg.heroMode : (coverImage ? 'cover' : 'products');
  const useSpotlight = heroMode === 'products' && spotlight.length > 0;
  // Hero-д харуулах дэлгүүрийн өөрийн барааны зураг (cover байхгүй үед)
  const showcase = products.filter((p) => p.images?.[0]).slice(0, 4);
  // Ангиллын хавтан: ангилал бүрийн эхний барааны зураг
  const categoryTiles = categories.slice(0, 8).map((c) => ({
    ...c,
    image: products.find((p) => productCategoryName(p.category) === c.label && p.images?.[0])?.images?.[0] || null,
  }));
  const heroBg = coverImage
    ? '#111'
    : `linear-gradient(135deg, color-mix(in srgb, ${primaryColor} 88%, #000) 0%, color-mix(in srgb, ${primaryColor} 45%, #000) 55%, #0b0b0f 100%)`;
  const pickCategory = (key: string) => {
    setActiveCat(key);
    setShown(12);
    document.getElementById('products')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const fallbackText = `${shop.name} — ${typeLabel.toLowerCase()}. Бараагаа онлайнаар захиалж, гэрээрээ хүлээн аваарай.`;
  // Нүүр: товч танилцуулга; "Бидний тухай": дэлгэрэнгүй тайлбар (байхгүй бол нөгөөг нь)
  const heroText = heroSubtitle || aboutRaw || fallbackText;
  const aboutText = aboutRaw || heroSubtitle || fallbackText;

  return (
    <div id="top" className="min-h-screen" style={{ background: 'var(--esl-bg-page)', scrollBehavior: 'smooth', ...shopThemeStyle(primaryColor, readShopTheme(cfg)) }}>
      <ShopSiteHeader name={shop.name} logoUrl={logoUrl} primaryColor={primaryColor} cartCount={hydrated ? cart.items.reduce((n, i) => n + (i.qty || 1), 0) : 0} base={siteBase} onHome announcement={announcement} hasSale={saleCount > 0} hasBlog={posts.length > 0} />

      {useSpotlight ? (
        <ProductSpotlight products={spotlight} accent={primaryColor} onOpen={(id) => router.push(`${siteBase}/p/${id}`)} />
      ) : (
      <section className="relative overflow-hidden" style={{ background: heroBg }}>
        {coverImage ? (
          <>
            <SafeImage src={coverImage} alt="" className="absolute inset-0 h-full w-full object-cover" />
            <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/20" />
          </>
        ) : (
          <div className="absolute inset-0 opacity-[.12]" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,.6) 1px, transparent 1px)', backgroundSize: '22px 22px' }} />
        )}
        <div className={`relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 sm:px-6 sm:py-20 lg:py-24 ${!coverImage && showcase.length > 0 ? 'lg:grid-cols-[1.15fr_1fr]' : ''}`}>
          <div className="max-w-2xl">
            <div className="mb-5 flex items-center gap-3">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl ring-2 ring-white/25" style={{ background: logoUrl ? '#fff' : 'rgba(255,255,255,.15)' }}>
                {logoUrl
                  ? <SafeImage src={logoUrl} alt={shop.name} className="h-full w-full object-cover" />
                  : <span className="text-2xl font-black text-white">{shop.name.charAt(0).toUpperCase()}</span>}
              </span>
              <div className="min-w-0">
                <p className="m-0 truncate text-sm font-bold text-white">{shop.name}</p>
                <p className="m-0 flex items-center gap-1 text-xs text-white/70">
                  {typeLabel}
                  {verified && <><span>·</span><BadgeCheck className="h-3.5 w-3.5 text-emerald-300" /> Байршил баталгаажсан</>}
                </p>
              </div>
            </div>
            <h1 className="m-0 text-4xl font-black leading-[1.05] tracking-tight text-white sm:text-5xl lg:text-6xl">
              {heroTitle || shop.name}
            </h1>
            <p className="m-0 mt-5 line-clamp-4 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg">{heroText}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#products" className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-bold no-underline transition hover:brightness-95" style={{ color: '#111' }}>
                <Package className="h-4 w-4" /> {ctaText}
              </a>
              <button type="button" onClick={startChat} disabled={chatLoading}
                className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-white/40 bg-white/10 px-6 text-sm font-bold text-white backdrop-blur transition hover:bg-white/20 disabled:opacity-60">
                <MessageCircle className="h-4 w-4" /> {chatLoading ? 'Нээж байна…' : 'Чатлах'}
              </button>
              {phone && (
                <a href={`tel:${phone}`} className="inline-flex h-12 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-white/90 no-underline hover:text-white">
                  <Phone className="h-4 w-4" /> {phone}
                </a>
              )}
            </div>
          </div>

          {!coverImage && showcase.length > 0 && (
            <div className="hidden grid-cols-2 gap-3 lg:grid">
              {showcase.map((p, i) => (
                <button key={p._id} type="button" onClick={() => router.push(`${siteBase}/p/${p._id}`)}
                  className={`group relative cursor-pointer overflow-hidden rounded-2xl border-0 bg-white/10 p-0 ${i === 0 && showcase.length !== 2 ? 'row-span-2' : ''}`}
                  style={{ aspectRatio: i === 0 && showcase.length !== 2 ? undefined : '1 / 1' }}>
                  <SafeImage src={p.images![0]} alt={p.name} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
                  <span className="absolute inset-x-2 bottom-2 truncate rounded-lg bg-black/55 px-2.5 py-1.5 text-left text-xs font-semibold text-white backdrop-blur">
                    {p.name} · {(p.salePrice || p.price).toLocaleString()}₮
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      )}

      {/* ═══ ДАВУУ ТАЛ ═══ */}
      <section className="border-b" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-card)' }}>
        <div className="mx-auto grid max-w-6xl gap-px px-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          {[...guarantees, todayHours && !todayHours.isClosed
            ? { icon: Clock, title: 'Өнөөдөр нээлттэй', text: `${todayHours.openTime}–${todayHours.closeTime}` }
            : null].filter(Boolean).slice(0, 4).map((g) => {
            const { icon: Icon, title, text } = g as { icon: typeof Lock; title: string; text: string };
            return (
              <div key={title} className="flex items-start gap-3 py-5 sm:px-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl" style={{ background: `color-mix(in srgb, ${primaryColor} 14%, transparent)`, color: primaryColor }}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="m-0 text-sm font-bold" style={{ color: 'var(--esl-text-primary)' }}>{title}</p>
                  <p className="m-0 mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--esl-text-muted)' }}>{text}</p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {banners.length > 0 && (
        <div className="mx-auto mt-8 max-w-6xl px-4 sm:px-6">
          <BannerSlider banners={banners} primaryColor={primaryColor} />
        </div>
      )}

      {/* ═══ АНГИЛАЛ ═══ */}
      {categoryTiles.length > 1 && (
        <section className="mx-auto max-w-6xl px-4 pt-12 sm:px-6">
          <h2 className="m-0 mb-5 text-2xl font-black tracking-tight" style={{ color: 'var(--esl-text-primary)' }}>Ангилал</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {categoryTiles.map((c) => (
              <button key={c.label} type="button" onClick={() => pickCategory(c.label)}
                className="group relative h-32 cursor-pointer overflow-hidden rounded-2xl border p-0 text-left sm:h-40"
                style={{ borderColor: 'var(--esl-border)', background: `color-mix(in srgb, ${primaryColor} 12%, var(--esl-bg-card))` }}>
                {c.image && <SafeImage src={c.image} alt="" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute inset-x-3 bottom-3">
                  <p className="m-0 truncate text-sm font-bold text-white sm:text-base">{c.label}</p>
                  <p className="m-0 text-xs text-white/75">{c.count} бараа</p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* ═══ БАРАА ═══ */}
      <section id="products" className="scroll-mt-20 mx-auto max-w-6xl px-4 pb-14 pt-12 sm:px-6">
        <h2 className="m-0 mb-5 text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--esl-text-primary)' }}>Бүтээгдэхүүн</h2>
        {products.length > 0 && (
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {([
                { key: 'all', label: 'Бүгд', show: true },
                { key: 'new', label: 'Шинэ', show: products.length > 1 },
                { key: 'sale', label: `Хямдрал${saleCount ? ` ${saleCount}` : ''}`, show: saleCount > 0 },
                { key: 'best', label: 'Их зарагдсан', show: bestCount > 0 },
              ] as { key: TabKey; label: string; show: boolean }[]).filter((t) => t.show).map((t) => {
                const active = tab === t.key;
                return (
                  <button key={t.key} type="button" onClick={() => { setTab(t.key); setShown(12); }}
                    className="shrink-0 cursor-pointer rounded-full border px-4 py-2 text-sm font-semibold transition"
                    style={active
                      ? { borderColor: primaryColor, color: 'var(--esl-text-primary)', background: `color-mix(in srgb, ${primaryColor} 22%, transparent)` }
                      : { borderColor: 'var(--esl-border)', color: 'var(--esl-text-secondary)', background: 'transparent' }}>
                    {t.label}
                  </button>
                );
              })}
              {activeCat !== 'all' && (
                <button type="button" onClick={() => setActiveCat('all')}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border-0 px-4 py-2 text-sm font-semibold text-white" style={{ background: primaryColor }}>
                  {activeCat} <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <label className="relative sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: 'var(--esl-text-muted)' }} />
              <input
                id="shop-search"
                value={query}
                onChange={(e) => { setQuery(e.target.value); setShown(12); }}
                placeholder="Бараа хайх"
                aria-label="Дэлгүүрээс бараа хайх"
                className="h-10 w-full rounded-full border pl-9 pr-8 text-sm outline-none"
                style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}
              />
              {query && (
                <button type="button" onClick={() => setQuery('')} aria-label="Цэвэрлэх" className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1" style={{ color: 'var(--esl-text-muted)' }}>
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
          </div>
        )}

        {products.length === 0 ? (
          <div className="rounded-2xl border px-6 py-16 text-center" style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)' }}>
            <Package className="mx-auto mb-3 h-10 w-10" style={{ color: 'var(--esl-text-muted)' }} />
            <p className="text-lg font-bold" style={{ color: 'var(--esl-text-primary)' }}>Энэ дэлгүүр бараагаа удахгүй нэмнэ</p>
            {phone && <p className="mx-auto mt-2 max-w-sm text-sm" style={{ color: 'var(--esl-text-muted)' }}>Асуух зүйл байвал <a href={`tel:${phone}`} className="font-semibold no-underline" style={{ color: primaryColor }}>{phone}</a> утсаар холбогдоорой</p>}
          </div>
        ) : visibleProducts.length === 0 ? (
          <p className="py-12 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>Тохирох бараа олдсонгүй</p>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {visibleProducts.slice(0, shown).map((p) => {
              const id = p._id || p.id || '';
              return (
                <ProductCard
                  key={id}
                  product={p as unknown as Product}
                  subtitle={productCategoryName(p.category)}
                  onClick={(pid) => router.push(`${siteBase}/p/${pid}`)}
                  accent={primaryColor}
                  onQuickAdd={quickAdd}
                  isWished={wishlist.has(id)}
                  onToggleWish={toggleWish}
                />
              );
            })}
          </div>
        )}
        {visibleProducts.length > shown && (
          <div className="mt-8 text-center">
            <button type="button" onClick={() => setShown((n) => n + 12)}
              className="cursor-pointer rounded-full border bg-transparent px-6 py-2.5 text-sm font-semibold"
              style={{ borderColor: 'var(--esl-border-strong)', color: 'var(--esl-text-primary)' }}>
              Үргэлжлүүлэх ({visibleProducts.length - shown})
            </button>
          </div>
        )}
        {productTotal > products.length && visibleProducts.length <= shown && (
          <p className="mt-6 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>
            Сүүлийн {products.length} бараа харагдаж байна · нийт {productTotal}
          </p>
        )}
      </section>

      {/* ═══ НИЙТЛЭЛ ═══ */}
      {posts.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
          <div className="mb-5 flex items-end justify-between gap-3">
            <h2 className="m-0 text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--esl-text-primary)' }}>Нийтлэл</h2>
            <Link href={`${siteBase}/blog`} className="text-sm font-semibold no-underline" style={{ color: 'var(--esl-text-secondary)' }}>Бүгдийг үзэх →</Link>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <Link key={p.id} href={`${siteBase}/blog/${p.id}`} className="group no-underline">
                <div className="aspect-[16/10] overflow-hidden rounded-2xl" style={{ background: `color-mix(in srgb, ${primaryColor} 14%, var(--esl-bg-section))` }}>
                  {p.coverImage && <SafeImage src={p.coverImage} alt={p.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />}
                </div>
                <h3 className="m-0 mt-3 text-lg font-black leading-snug" style={{ color: 'var(--esl-text-primary)' }}>{p.title}</h3>
                <p className="m-0 mt-1.5 line-clamp-2 text-sm leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{p.excerpt}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ═══ ТҮГЭЭМЭЛ АСУУЛТ ═══ */}
      {faqs.length > 0 && (
        <section id="faq" className="scroll-mt-20 mx-auto max-w-3xl px-4 pb-14 sm:px-6">
          <h2 className="m-0 mb-5 text-center text-2xl font-black tracking-tight sm:text-3xl" style={{ color: 'var(--esl-text-primary)' }}>Түгээмэл асуулт</h2>
          <div className="rounded-3xl border px-5 sm:px-7" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-card)' }}>
            {faqs.map((f, i) => (
              <details key={i} className="group border-b last:border-b-0" style={{ borderColor: 'var(--esl-border)' }}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 py-5 text-[15px] font-bold [&::-webkit-details-marker]:hidden" style={{ color: 'var(--esl-text-primary)' }}>
                  {f.q}
                  <span className="text-xl leading-none transition group-open:rotate-45" style={{ color: 'var(--esl-text-muted)' }}>+</span>
                </summary>
                <p className="m-0 whitespace-pre-line pb-5 text-sm leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* ═══ НӨХЦӨЛ ═══ */}
      <section id="terms" className="scroll-mt-20 border-t" style={{ borderColor: 'var(--esl-border)' }}>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-3 md:gap-0 md:divide-x md:divide-[var(--esl-border)]">
          {terms.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-4 md:px-6" style={{ borderColor: 'var(--esl-border)' }}>
              <Icon className="mt-0.5 h-7 w-7 shrink-0" style={{ color: primaryColor }} />
              <div>
                <p className="m-0 text-sm font-black uppercase tracking-wide" style={{ color: 'var(--esl-text-primary)' }}>{title}</p>
                <p className="m-0 mt-1.5 whitespace-pre-line text-[13px] leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ═══ БИДНИЙ ТУХАЙ · ХОЛБОО БАРИХ ═══ */}
      <section id="about" className="scroll-mt-16 border-t" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-section)' }}>
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-2">
          <div>
            <h2 className="m-0 mb-4 text-2xl font-black tracking-tight" style={{ color: 'var(--esl-text-primary)' }}>Бидний тухай</h2>
            <p className="m-0 whitespace-pre-line text-base leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{aboutText}</p>
            {(preorder || shop.allowSellers || hasShowroom) && (
              <div className="mt-5 flex flex-wrap gap-2 text-xs font-semibold">
                {preorder?.sourceCountry && <Pill>Захиалах улс: {preorder.sourceCountry.replace(/[\u{1F1E6}-\u{1F1FF}]/gu, '').trim()}</Pill>}
                {preorder?.deliveryDays ? <Pill>~{preorder.deliveryDays} хоногт ирнэ</Pill> : null}
                {preorder?.advancePaymentPct ? <Pill>Урьдчилгаа {preorder.advancePaymentPct}%</Pill> : null}
                {shop.allowSellers && (
                  <Pill><Users className="mr-1 inline h-3.5 w-3.5 -translate-y-px" />Манай барааг зарж {shop.sellerCommission || 10}% комисс аваарай</Pill>
                )}
                {hasShowroom && (
                  <Link href={`/s/${shop.slug}/showroom`} className="no-underline"><Pill>3D шоурум · өмсөж үзэх →</Pill></Link>
                )}
              </div>
            )}
            <div className="mt-5"><SocialLinks links={socialLinks} /></div>
          </div>

          <div id="contact" className="scroll-mt-20">
            <h2 className="m-0 mb-4 text-2xl font-black tracking-tight" style={{ color: 'var(--esl-text-primary)' }}>Холбоо барих</h2>
            <div className="space-y-4 rounded-2xl border p-5 text-sm sm:p-6" style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)', color: 'var(--esl-text-secondary)' }}>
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
              {phone && <InfoRow icon={Phone}><a href={`tel:${phone}`} className="font-semibold no-underline" style={{ color: 'var(--esl-text-primary)' }}>{phone}</a></InfoRow>}
              {contactInfo.email && <InfoRow icon={Mail}><a href={`mailto:${contactInfo.email}`} className="no-underline" style={{ color: 'var(--esl-text-primary)' }}>{contactInfo.email}</a></InfoRow>}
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
              <div className="flex flex-wrap gap-2 border-t pt-4" style={{ borderColor: 'var(--esl-border)' }}>
                <button type="button" onClick={startChat} disabled={chatLoading}
                  className="inline-flex h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border-0 px-4 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-60"
                  style={{ background: primaryColor }}>
                  <MessageCircle className="h-4 w-4" /> Чатлах
                </button>
                {phone && (
                  <a href={`tel:${phone}`} className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl border px-4 text-sm font-semibold no-underline"
                    style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}>
                    <Phone className="h-4 w-4" /> Залгах
                  </a>
                )}
                <button type="button" onClick={() => setShareOpen(true)} aria-label="Хуваалцах"
                  className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border bg-transparent"
                  style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}>
                  <Share2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <ShopSiteFooter name={shop.name} phone={phone} email={contactInfo.email} location={location} footerText={footerText} primaryColor={primaryColor}
        base={siteBase} onHome about={heroText} socials={readSocials(cfg)} hasBlog={posts.length > 0} hasFaq={faqs.length > 0} />

      <Toast />
      <ShareModal isOpen={shareOpen} onClose={() => setShareOpen(false)} url={shareUrl} title={shop.name} description={heroText} />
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

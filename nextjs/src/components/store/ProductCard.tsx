'use client';

import { useState, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { formatPrice, discountPercent } from '@/lib/utils';
import { isValidPublicImageUrl } from '@/lib/image-url';
import type { Product } from '@/lib/api';
import { Heart, Plus, Star, Truck } from 'lucide-react';
import { FREE_DELIVERY_THRESHOLD } from '@/lib/order-pricing-constants';
import SafeImage from '@/components/ui/SafeImage';
import { useShopSite } from '@/components/storefront/ShopSiteContext';

interface ProductCardProps {
  product: Product;
  onQuickAdd?: (product: Product) => void;
  onClick?: (id: string) => void;
  isWished?: boolean;
  onToggleWish?: (id: string) => void;
  /** Нэрийн дээрх жижиг мөр — өгөөгүй бол дэлгүүрийн нэр (дэлгүүрийн хуудсанд ангилал) */
  subtitle?: string;
  /** Товч, үнийн өнгө — дэлгүүрийн сайт дээр дэлгүүрийн өнгө */
  accent?: string;
  /** Холбоосын хаяг (onClick өгөөгүй үед) */
  href?: string;
}

/**
 * Барааны нэгдсэн карт: eseller.mn-ийн дэлгүүр, нүүр, хямдрал, дэлгүүрийн вэбсайт бүгд үүнийг ашиглана.
 * Зураг (4:5) → нэр → үнэ + сагслах товч. Нэмэлт мэдээлэл (үнэлгээ, хүргэлт, үлдэгдэл) нэг мөрөнд.
 */
export default function ProductCard({
  product: p,
  onQuickAdd,
  onClick,
  isWished,
  onToggleWish,
  subtitle,
  accent = '#E8242C',
  href,
}: ProductCardProps) {
  const router = useRouter();
  const productId = p._id || p.id || '';
  const productHref = href || (productId ? `/product/${productId}` : '/store');
  const [renderedAt] = useState(() => Date.now());
  const px = p.salePrice || p.price;
  const disc = discountPercent(p.price, p.salePrice);
  const isNew = p.createdAt && renderedAt - new Date(p.createdAt).getTime() < 7 * 864e5;
  const imagesField = (p as Product & { images?: string[] | string }).images;
  const rawImages = Array.isArray(imagesField)
    ? imagesField
    : typeof imagesField === 'string' && imagesField
      ? [imagesField]
      : [];
  const images = rawImages.filter(isValidPublicImageUrl);
  const second = images[1];
  const live = p as Product & { isLive?: boolean; currentLiveId?: string };

  const [added, setAdded] = useState(false);
  const addedTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const handleOpen = useCallback(() => {
    if (!productId) return;
    if (onClick) { onClick(productId); return; }
    router.push(productHref);
  }, [onClick, productHref, productId, router]);

  const soldOut = typeof p.stock === 'number' && p.stock <= 0;
  const lowStock = typeof p.stock === 'number' && p.stock > 0 && p.stock <= 5 ? p.stock : null;
  const rating = p.rating && p.rating > 0 ? Math.min(5, p.rating) : 0;
  const freeShip = px >= FREE_DELIVERY_THRESHOLD && !soldOut;
  const caption = subtitle || p.store?.name;
  // Дэлгүүр энэ барааг борлуулагчдад нээсэн бол нэг борлуулалтаас олох шимтгэл — хүн бүрт ил тод.
  // Дэлгүүрийн өөрийн вэбсайт дээр харуулахгүй (тэнд зөвхөн худалдан авагч).
  const shopSite = useShopSite();
  // affiliateOpen — сервер тооцоолсон: бараа нээлттэй, шимтгэлтэй, дэлгүүр итгэлийн шаардлага хангасан
  const affRate = (p as Product & { affiliateOpen?: boolean }).affiliateOpen ? Math.min(Number(p.affiliateCommission) || 0, 50) : 0;
  const earn = !shopSite && affRate > 0 ? Math.round((px * affRate) / 100) : 0;

  const quickAdd = () => {
    if (!onQuickAdd || soldOut) return;
    onQuickAdd(p);
    setAdded(true);
    clearTimeout(addedTimer.current);
    addedTimer.current = setTimeout(() => setAdded(false), 1400);
  };

  return (
    <article className="group relative flex h-full flex-col">
      {/* Зураг */}
      <div
        className="relative w-full overflow-hidden rounded-2xl"
        style={{ aspectRatio: '4 / 5', background: 'var(--esl-bg-section)' }}
      >
        <button
          type="button"
          onClick={handleOpen}
          aria-label={`${p.name} дэлгэрэнгүй харах`}
          className="absolute inset-0 block h-full w-full cursor-pointer border-0 bg-transparent p-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset"
          style={{ ['--tw-ring-color' as string]: accent }}
        >
          {images.length > 0 ? (
            <>
              <SafeImage
                src={images[0]}
                alt={p.name}
                className={`h-full w-full object-cover transition duration-500 [@media(hover:hover)]:group-hover:scale-[1.04] ${second ? '[@media(hover:hover)]:group-hover:opacity-0' : ''}`}
                loading="lazy"
                displayWidth={360}
              />
              {/* Хулгана дээр очиход 2 дахь зураг */}
              {second && (
                <SafeImage
                  src={second}
                  alt=""
                  className="absolute inset-0 hidden h-full w-full object-cover opacity-0 transition duration-500 [@media(hover:hover)]:block [@media(hover:hover)]:group-hover:opacity-100"
                  loading="lazy"
                  displayWidth={360}
                />
              )}
            </>
          ) : (
            <span className="flex h-full w-full items-center justify-center text-5xl">{p.emoji || '📦'}</span>
          )}
          {soldOut && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/45">
              <span className="rounded-full bg-black/70 px-3 py-1 text-xs font-bold text-white">Дууссан</span>
            </span>
          )}
        </button>

        {/* Тэмдэг */}
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
          {live.isLive && (
            <Link prefetch={false} href={`/live/${live.currentLiveId || ''}`}
              className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white no-underline">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" /> LIVE
            </Link>
          )}
          {disc > 0 && <span className="rounded-full px-2 py-0.5 text-[11px] font-bold text-white" style={{ background: accent }}>-{disc}%</span>}
          {!disc && isNew && <span className="rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#111] shadow-sm">Шинэ</span>}
        </div>

        {onToggleWish && (
          <button
            type="button"
            aria-label={isWished ? `${p.name} хадгалснаас хасах` : `${p.name} хадгалах`}
            aria-pressed={Boolean(isWished)}
            onClick={() => productId && onToggleWish(productId)}
            className="absolute right-2 top-2 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-0 bg-white/90 p-0 shadow-sm backdrop-blur transition hover:scale-110"
          >
            <Heart className="h-4 w-4" fill={isWished ? accent : 'none'} color={isWished ? accent : '#444'} strokeWidth={1.8} />
          </button>
        )}

        {/* Компьютер дээр: хулгана очиход доороос "Сагслах" */}
        {onQuickAdd && !soldOut && (
          <button
            type="button"
            onClick={quickAdd}
            aria-label={`${p.name} сагсанд нэмэх`}
            className="absolute inset-x-2 bottom-2 hidden translate-y-2 focus-visible:translate-y-0 focus-visible:opacity-100 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 py-2.5 text-xs font-bold text-white opacity-0 shadow-lg transition duration-200 [@media(hover:hover)]:flex [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100"
            style={{ background: added ? '#16a34a' : accent }}
          >
            {added ? '✓ Сагсанд нэмэгдлээ' : <><Plus className="h-3.5 w-3.5" strokeWidth={2.6} /> Сагслах</>}
          </button>
        )}
      </div>

      {/* Мэдээлэл */}
      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        {caption && (
          <p className="m-0 mb-0.5 truncate text-[11px]" style={{ color: 'var(--esl-text-muted)' }}>{caption}</p>
        )}
        <button
          type="button"
          onClick={handleOpen}
          className="m-0 cursor-pointer border-0 bg-transparent p-0 text-left [font:inherit]"
        >
          <h3 className="m-0 line-clamp-2 text-[13px] font-medium leading-snug sm:text-sm" style={{ color: 'var(--esl-text-primary)' }}>
            {p.name}
          </h3>
        </button>

        {(rating > 0 || freeShip || lowStock) && (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]" style={{ color: 'var(--esl-text-muted)' }}>
            {rating > 0 && (
              <span className="inline-flex items-center gap-0.5">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                <span className="font-semibold" style={{ color: 'var(--esl-text-secondary)' }}>{rating.toFixed(1)}</span>
                {p.reviewCount ? <span>({p.reviewCount})</span> : null}
              </span>
            )}
            {freeShip && <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-500"><Truck className="h-3 w-3" /> Үнэгүй хүргэлт</span>}
            {lowStock && <span className="font-semibold" style={{ color: accent }}>{lowStock} үлдсэн</span>}
          </div>
        )}

        <div className="mt-auto flex items-end justify-between gap-2 pt-1.5">
          <div className="min-w-0">
            <p className="m-0 text-[15px] font-extrabold tabular-nums leading-tight sm:text-base" style={{ color: disc > 0 ? accent : 'var(--esl-text-primary)' }}>
              {formatPrice(px)}
            </p>
            {disc > 0 && (
              <p className="m-0 text-[11px] tabular-nums line-through" style={{ color: 'var(--esl-text-disabled)' }}>{formatPrice(p.price)}</p>
            )}
            {earn > 0 && (
              <p className="m-0 mt-0.5 text-[11px] font-bold tabular-nums text-emerald-500" title={`Борлуулагчийн шимтгэл ${affRate}%`}>
                Зарвал +{formatPrice(earn)}
              </p>
            )}
          </div>
          {/* Утсан дээр (hover байхгүй): жижиг дугуй сагслах товч */}
          {onQuickAdd && !soldOut && (
            <button
              type="button"
              onClick={quickAdd}
              aria-label={`${p.name} сагсанд нэмэх`}
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border-0 text-white shadow-sm transition active:scale-95 [@media(hover:hover)]:hidden"
              style={{ background: added ? '#16a34a' : accent }}
            >
              {added ? <span className="text-sm font-bold">✓</span> : <Plus className="h-4 w-4" strokeWidth={2.6} />}
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

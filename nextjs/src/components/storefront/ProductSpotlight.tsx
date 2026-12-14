'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import SafeImage from '@/components/ui/SafeImage';
import { formatPrice, discountPercent } from '@/lib/utils';

export type SpotlightProduct = {
  _id: string;
  name: string;
  price: number;
  salePrice?: number | null;
  images?: string[];
  description?: string | null;
};

/**
 * Нүүрний "онцлох бараа" слайдер — дэлгүүрийн өөрийн бараа (зурагтай) 3 хүртэл.
 * Зүүн: дугаар, нэр, үнэ. Төв: том зураг. Баруун: товч тайлбар + Захиалах.
 */
export default function ProductSpotlight({
  products, accent, onOpen, ctaLabel = 'Захиалах',
}: {
  products: SpotlightProduct[];
  accent: string;
  onOpen: (id: string) => void;
  ctaLabel?: string;
}) {
  const [i, setI] = useState(0);
  const n = products.length;

  useEffect(() => {
    if (n <= 1) return;
    const t = window.setInterval(() => setI((v) => (v + 1) % n), 6500);
    return () => window.clearInterval(t);
  }, [n]);

  if (n === 0) return null;
  const p = products[Math.min(i, n - 1)];
  const px = p.salePrice || p.price;
  const disc = discountPercent(p.price, p.salePrice ?? undefined);
  const blurb = (p.description || '').replace(/\s+/g, ' ').trim().slice(0, 140);
  const go = (d: number) => setI((v) => (v + d + n) % n);

  return (
    <section
      className="relative overflow-hidden"
      style={{ background: `radial-gradient(ellipse at 50% 45%, color-mix(in srgb, ${accent} 38%, #0b0d0b) 0%, color-mix(in srgb, ${accent} 18%, #050605) 70%)` }}
    >
      <div className="relative mx-auto grid max-w-7xl items-center gap-6 px-4 pb-20 pt-8 sm:px-14 lg:min-h-[560px] lg:grid-cols-[1fr_1.15fr_1fr] lg:gap-8 lg:py-16">
        {/* Зураг (утсан дээр эхэнд) */}
        <button type="button" onClick={() => onOpen(p._id)} aria-label={p.name}
          className="order-1 mx-auto block aspect-square w-full max-w-[420px] cursor-pointer border-0 bg-transparent p-0 lg:order-2 lg:max-w-[520px]">
          <SafeImage key={p._id} src={p.images?.[0]} alt={p.name}
            className="h-full w-full rounded-3xl object-cover shadow-[0_30px_80px_rgba(0,0,0,.5)] animate-[eslFade_.5s_ease]" />
        </button>

        <div className="order-2 lg:order-1">
          {n > 1 && (
            <p className="m-0 mb-3 text-xs font-bold tracking-[.25em] text-white/60">
              {String(i + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
            </p>
          )}
          <h2 className="m-0 text-2xl font-black leading-tight text-white sm:text-3xl lg:text-4xl">{p.name}</h2>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-2xl font-black text-white sm:text-3xl">{formatPrice(px)}</span>
            {disc > 0 && (
              <>
                <span className="text-base text-white/55 line-through">{formatPrice(p.price)}</span>
                <span className="rounded-full px-2.5 py-0.5 text-sm font-bold text-white" style={{ background: accent }}>-{disc}%</span>
              </>
            )}
          </div>
        </div>

        <div className="order-3">
          {blurb && <p className="m-0 mb-5 text-base leading-relaxed text-white/85 sm:text-lg">{blurb}{(p.description || '').length > 140 ? '…' : ''}</p>}
          <button type="button" onClick={() => onOpen(p._id)}
            className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-full border-0 bg-white px-7 text-base font-bold text-[#111] shadow-lg transition hover:brightness-95">
            {ctaLabel} <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {n > 1 && (
        <>
          <button type="button" onClick={() => go(-1)} aria-label="Өмнөх"
            className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/20 text-white backdrop-blur sm:flex">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <button type="button" onClick={() => go(1)} aria-label="Дараах"
            className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-white/25 bg-black/20 text-white backdrop-blur sm:flex">
            <ArrowRight className="h-5 w-5" />
          </button>
          <div className="absolute inset-x-0 bottom-5 flex justify-center gap-2.5">
            {products.map((q, k) => (
              <button key={q._id} type="button" onClick={() => setI(k)} aria-label={q.name}
                className="h-12 w-12 cursor-pointer overflow-hidden rounded-full border-2 bg-black/30 p-0 transition sm:h-14 sm:w-14"
                style={{ borderColor: k === i ? '#fff' : 'rgba(255,255,255,.2)', opacity: k === i ? 1 : 0.7 }}>
                <SafeImage src={q.images?.[0]} alt="" className="h-full w-full object-cover" />
              </button>
            ))}
          </div>
        </>
      )}
      <style>{`@keyframes eslFade{from{opacity:.3;transform:scale(.97)}to{opacity:1;transform:none}}`}</style>
    </section>
  );
}

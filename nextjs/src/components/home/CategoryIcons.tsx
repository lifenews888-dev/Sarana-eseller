'use client';

import Link from 'next/link';
import { Monitor, type LucideIcon } from 'lucide-react';
import { CATEGORY_ICON_MAP as ICON_MAP } from './category-icon-map';
import { MARKETPLACE_CATEGORIES } from '@/lib/marketplaceCategories';
import { categoryHref, type CategoryCount } from '@/lib/category-links';


type Cat = { slug: string; icon: LucideIcon; name: string; href: string; color: string };

// 18+ ангиллыг нүүр хуудсанд гаргахгүй
const CATS: Cat[] = MARKETPLACE_CATEGORIES.filter((cat) => cat.key !== 'adult').map((cat) => ({
  slug: cat.key,
  icon: ICON_MAP[cat.icon] || Monitor,
  name: cat.shortLabel || cat.label,
  href: `/store?category=${cat.key}`,
  color: cat.color,
}));

const MAX_TILES = 12;

/**
 * Нүүрний ангилал: бараа/зартай ангиллууд эхэнд тоотойгоо, бараа байхгүй нь бүдэг.
 * Бараа байвал дэлгүүр рүү, зөвхөн зар байвал зарын булан руу — хоосон хуудас руу явуулахгүй.
 */
export default function CategoryIcons({ activeKeys = [], counts = {} }: { activeKeys?: string[]; counts?: Record<string, CategoryCount> }) {
  const total = (k: string) => (counts[k]?.products || 0) + (counts[k]?.listings || 0);
  const ordered = [
    ...activeKeys.map((key) => CATS.find((c) => c.slug === key)).filter((c): c is Cat => Boolean(c)),
    ...CATS.filter((c) => !activeKeys.includes(c.slug)),
  ];
  const withItems = ordered.filter((c) => total(c.slug) > 0).sort((a, b) => total(b.slug) - total(a.slug));
  const empty = ordered.filter((c) => total(c.slug) === 0);
  const shown = [...withItems, ...empty].slice(0, MAX_TILES);

  return (
    <section className="max-w-[1200px] mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-[var(--esl-text-primary)] text-xl font-bold m-0">Ангиллаар хайх</h2>
        <Link href="/categories" prefetch={false} className="text-sm font-semibold text-[#E8242C] no-underline hover:underline">
          Бүх ангилал →
        </Link>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-3">
        {shown.map((cat) => {
          const n = total(cat.slug);
          return (
            <Link
              key={cat.slug}
              href={n > 0 ? categoryHref(cat.slug, counts[cat.slug]) : `/categories#${cat.slug}`}
              prefetch={false}
              title={n > 0 ? `${cat.name}: ${n}` : `${cat.name}: удахгүй`}
              className={`relative flex flex-col items-center gap-2 p-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] hover:border-[#E8242C] hover:-translate-y-0.5 transition-all cursor-pointer no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C] ${n > 0 ? '' : 'opacity-55'}`}
            >
              {n > 0 && (
                <span className="absolute right-1.5 top-1.5 rounded-full bg-[#E8242C] px-1.5 text-[10px] font-bold leading-4 text-white">{n}</span>
              )}
              <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${cat.color}18`, color: cat.color }}>
                <cat.icon size={22} strokeWidth={2} />
              </span>
              <span className="text-[11px] font-semibold text-[var(--esl-text-secondary)] text-center leading-tight">
                {cat.name}
              </span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

'use client';

import Link from 'next/link';
import {
  Armchair,
  Baby,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Camera,
  Car,
  Construction,
  Dog,
  Dumbbell,
  Factory,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Mars,
  Wrench,
  Monitor,
  Palette,
  Plug,
  Printer,
  Scissors,
  Shield,
  Smartphone,
  Sparkles,
  TentTree,
  UtensilsCrossed,
  Venus,
  type LucideIcon,
} from 'lucide-react';
import { MARKETPLACE_CATEGORIES } from '@/lib/marketplaceCategories';

const ICON_MAP: Record<string, LucideIcon> = {
  Armchair,
  Baby,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  Camera,
  Car,
  Construction,
  Dog,
  Dumbbell,
  Factory,
  Gamepad2,
  Gem,
  Gift,
  GraduationCap,
  HeartPulse,
  Home,
  Laptop,
  Mars,
  Monitor,
  Palette,
  Plug,
  Printer,
  Scissors,
  Shield,
  Smartphone,
  Sparkles,
  TentTree,
  UtensilsCrossed,
  Venus,
  Wrench,
};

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

/** Бараа/зартай ангиллуудыг эхэнд, нийт 12 хүртэл; бусдыг "Бүх ангилал" дотор. */
export default function CategoryIcons({ activeKeys = [] }: { activeKeys?: string[] }) {
  const active = activeKeys
    .map((key) => CATS.find((c) => c.slug === key))
    .filter((c): c is Cat => Boolean(c));
  const rest = CATS.filter((c) => !activeKeys.includes(c.slug));
  const shown = [...active, ...rest].slice(0, MAX_TILES);

  return (
    <section className="max-w-[1200px] mx-auto px-4 py-8">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-[var(--esl-text-primary)] text-xl font-bold m-0">Ангилалаар хайх</h2>
        <Link href="/store" prefetch={false} className="text-sm font-semibold text-[#E8242C] no-underline hover:underline">
          Бүх ангилал →
        </Link>
      </div>
      <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-12 gap-3">
        {shown.map((cat) => (
          <Link
            key={cat.slug}
            href={cat.href}
            prefetch={false}
            className="flex flex-col items-center gap-2 p-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] hover:border-[#E8242C] hover:-translate-y-0.5 transition-all cursor-pointer no-underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E8242C] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--esl-bg-page)]"
          >
            <span className="w-11 h-11 rounded-xl flex items-center justify-center" style={{ background: `${cat.color}18`, color: cat.color }}>
              <cat.icon size={22} strokeWidth={2} />
            </span>
            <span className="text-[11px] font-semibold text-[var(--esl-text-secondary)] text-center leading-tight">
              {cat.name}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

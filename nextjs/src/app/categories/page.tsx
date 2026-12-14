import Link from 'next/link';
import type { Metadata } from 'next';
import { Monitor } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';
import { CATEGORY_ICON_MAP } from '@/components/home/category-icon-map';
import { MARKETPLACE_CATEGORIES, categoryChildOptions, type MarketplaceCategory } from '@/lib/marketplaceCategories';
import { getCategoryCounts, categoryHref, type CategoryCount } from '@/lib/category-counts';

export const metadata: Metadata = {
  title: 'Бүх ангилал',
  description: 'eseller.mn — бараа, үйлчилгээ, зарын бүх ангилал нэг дор',
  alternates: { canonical: 'https://eseller.mn/categories' },
};

export const revalidate = 300;

const SECTIONS: { key: MarketplaceCategory['section']; title: string; sub: string }[] = [
  { key: 'product', title: 'Бараа', sub: 'Дэлгүүрүүдийн бараа — сагслаад захиална' },
  { key: 'listing', title: 'Зар', sub: 'Үл хөдлөх, машин, ажлын байр гэх мэт зарууд' },
  { key: 'service', title: 'Үйлчилгээ', sub: 'Хэвлэл, засвар, гоо сайхан, сургалт гэх мэт' },
];

function countText(c?: CategoryCount): string {
  if (!c || c.products + c.listings === 0) return 'Удахгүй';
  return [c.products ? `${c.products} бараа` : '', c.listings ? `${c.listings} зар` : ''].filter(Boolean).join(' · ');
}

/** Бүх ангилал: хэсэг бүрээр, ангилал бүрт бодит тоо, дэд ангиллын холбоос. Бараатайг нь эхэнд. */
export default async function CategoriesPage() {
  const counts = await getCategoryCounts().catch(() => ({} as Record<string, CategoryCount>));
  const total = (k: string) => (counts[k]?.products || 0) + (counts[k]?.listings || 0);
  const cats = MARKETPLACE_CATEGORIES.filter((c) => c.key !== 'adult');

  return (
    <>
      <Navbar />
      <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-24 md:pb-12 md:pt-28">
        <h1 className="m-0 text-3xl font-black text-[var(--esl-text-primary)]">Бүх ангилал</h1>
        <p className="m-0 mt-2 text-sm text-[var(--esl-text-muted)]">Ангилал бүрийн тоо бодит — одоо нийтлэгдсэн бараа, зарын тоо.</p>

        {SECTIONS.map((sec) => {
          const list = cats.filter((c) => c.section === sec.key).sort((a, b) => total(b.key) - total(a.key));
          if (list.length === 0) return null;
          return (
            <section key={sec.key} className="mt-10">
              <h2 className="m-0 text-xl font-black text-[var(--esl-text-primary)]">{sec.title}</h2>
              <p className="m-0 mb-4 mt-1 text-xs text-[var(--esl-text-muted)]">{sec.sub}</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((cat) => {
                  const Icon = CATEGORY_ICON_MAP[cat.icon] || Monitor;
                  const c = counts[cat.key];
                  const has = total(cat.key) > 0;
                  const children = categoryChildOptions(cat.key).slice(0, 6);
                  return (
                    <div key={cat.key} id={cat.key} className={`scroll-mt-28 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 ${has ? '' : 'opacity-70'}`}>
                      <Link href={categoryHref(cat.key, c)} className="flex items-center gap-3 no-underline">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl" style={{ background: `${cat.color}18`, color: cat.color }}>
                          <Icon size={22} />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px] font-bold text-[var(--esl-text-primary)]">{cat.label}</span>
                          <span className={`block text-xs ${has ? 'font-semibold text-emerald-500' : 'text-[var(--esl-text-muted)]'}`}>{countText(c)}</span>
                        </span>
                        <span className="text-[var(--esl-text-muted)]">→</span>
                      </Link>
                      {children.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {children.map((ch) => (
                            <Link key={ch.value} href={c && c.products === 0 && c.listings > 0 ? `/feed?category=${encodeURIComponent(cat.key)}` : `/store?category=${encodeURIComponent(ch.value)}`}
                              className="rounded-full border border-[var(--esl-border)] px-2.5 py-1 text-[11px] font-medium text-[var(--esl-text-secondary)] no-underline hover:border-[#E8242C]/60">
                              {ch.label}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </main>
      <Footer />
      <MobileNav />
    </>
  );
}

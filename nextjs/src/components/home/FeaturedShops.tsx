'use client';

import Link from 'next/link';
import { Plus, Store } from 'lucide-react';
import SafeImage from '@/components/ui/SafeImage';

type FeaturedShop = {
  id: string;
  name?: string | null;
  logoUrl?: string | null;
  storefrontSlug?: string | null;
  rating?: number | null;
  _count?: { products?: number | null } | null;
  /** Дэлгүүрийн сүүлийн 3 барааны зураг */
  thumbs?: string[];
};

/**
 * Онцлох дэлгүүрүүд — дэлгүүр бүр нэр, лого, барааныхаа 3 зурагтай өргөн карт.
 * Дэлгүүр цөөн үед хоосон зай үлдээхгүйн тулд "Дэлгүүрээ нээх" карт нэмнэ.
 */
export default function FeaturedShops({ entities }: { entities: FeaturedShop[] }) {
  if (entities.length === 0) return null;
  const initial = (n?: string | null) => Array.from(n || '').find((ch) => /[\p{L}\p{N}]/u.test(ch))?.toUpperCase() || '?';

  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-10">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold text-[var(--esl-text-primary)]">Онцлох дэлгүүрүүд</h2>
        <Link href="/shops" className="text-sm font-semibold text-[#E8242C] no-underline">Бүх дэлгүүр →</Link>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {entities.slice(0, 6).map((e) => {
          const thumbs = (e.thumbs || []).slice(0, 3);
          return (
            <Link key={e.id} href={`/s/${e.storefrontSlug}`} className="group no-underline">
              <div className="h-full overflow-hidden rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] transition-all group-hover:-translate-y-0.5 group-hover:border-[#E8242C]/60">
                <div className="grid h-36 grid-cols-3 gap-0.5 bg-[var(--esl-bg-section)]">
                  {thumbs.length > 0
                    ? Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="overflow-hidden bg-[var(--esl-bg-section)]">
                          {thumbs[i] && <SafeImage displayWidth={240} src={thumbs[i]} alt="" className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />}
                        </div>
                      ))
                    : <div className="col-span-3 flex items-center justify-center text-[var(--esl-text-muted)]"><Store className="h-8 w-8" /></div>}
                </div>
                <div className="flex items-center gap-3 p-4">
                  <div className="-mt-10 flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full border-4 border-[var(--esl-bg-card)]"
                    style={{ background: e.logoUrl ? '#fff' : '#E8242C' }}>
                    {e.logoUrl
                      ? <SafeImage displayWidth={128} src={e.logoUrl} alt={e.name || 'Дэлгүүр'} className="h-full w-full object-cover" />
                      : <span className="text-xl font-bold text-white">{initial(e.name)}</span>}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 truncate text-[15px] font-bold text-[var(--esl-text-primary)]">{e.name}</p>
                    <p className="m-0 text-xs text-[var(--esl-text-muted)]">
                      {e._count?.products ? `${e._count.products} бараа` : 'Шинэ дэлгүүр'}
                      {e.rating ? ` · ★ ${e.rating.toFixed(1)}` : ''}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-[var(--esl-border)] px-3 py-1.5 text-xs font-semibold text-[var(--esl-text-primary)] group-hover:border-[#E8242C]/60">Үзэх</span>
                </div>
              </div>
            </Link>
          );
        })}

        {entities.length < 3 && (
          <Link href="/become-seller" className="group no-underline">
            <div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-[var(--esl-border)] p-6 text-center transition group-hover:border-[#E8242C]/60">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#E8242C]/10 text-[#E8242C]"><Plus className="h-6 w-6" /></span>
              <p className="m-0 text-base font-bold text-[var(--esl-text-primary)]">Таны дэлгүүр энд байж болно</p>
              <p className="m-0 max-w-[240px] text-xs text-[var(--esl-text-muted)]">Үнэгүй дэлгүүр нээж, өөрийн вэбсайттай болоорой</p>
              <span className="rounded-full bg-[#E8242C] px-4 py-2 text-xs font-bold text-white">Дэлгүүр нээх →</span>
            </div>
          </Link>
        )}
      </div>
    </section>
  );
}

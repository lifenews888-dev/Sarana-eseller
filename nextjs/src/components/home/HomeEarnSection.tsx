import Link from 'next/link';
import { Wallet } from 'lucide-react';
import ProductCard from '@/components/store/ProductCard';
import type { Product } from '@/lib/api';
import { formatPrice } from '@/lib/utils';
import type { EarnSummary } from '@/lib/earn-catalog';

const EARN = '#16a34a';

/** Нүүр: "Зараад орлого ол" — борлуулагчдад нээсэн бодит бараа, нэг борлуулалтын шимтгэлээр */
export default function HomeEarnSection({ earn }: { earn: EarnSummary | null }) {
  if (!earn || earn.products.length === 0) return null;
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-10">
      <div className="rounded-3xl border p-5 sm:p-7" style={{ borderColor: `${EARN}55`, background: `linear-gradient(135deg, ${EARN}18, transparent 55%)` }}>
        <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="m-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide" style={{ color: EARN }}>
              <Wallet size={14} /> Хүн бүрт нээлттэй орлого
            </p>
            <h2 className="m-0 mt-1 text-xl font-black text-[var(--esl-text-primary)] sm:text-2xl">Зараад орлого ол</h2>
            <p className="m-0 mt-1 max-w-[560px] text-sm text-[var(--esl-text-secondary)]">
              Дэлгүүр, хөрөнгө хэрэггүй — {earn.productCount} бараа, {earn.shopCount} дэлгүүр одоо борлуулагч хайж байна.
              Нэг борлуулалтаас {formatPrice(earn.maxEarn)} хүртэл.
            </p>
          </div>
          <div className="flex gap-2">
            <Link href="/earn" className="inline-flex h-11 items-center rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-4 text-sm font-bold text-[var(--esl-text-primary)] no-underline">
              Яаж ажилладаг вэ
            </Link>
            <Link href="/become-affiliate?next=/earn" className="inline-flex h-11 items-center rounded-xl px-4 text-sm font-bold text-white no-underline" style={{ background: EARN }}>
              Борлуулагч болох
            </Link>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
          {earn.products.map((p) => (
            <ProductCard key={p._id} product={p as unknown as Product} />
          ))}
        </div>
      </div>
    </section>
  );
}

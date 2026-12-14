import { BadgeCheck, ShieldCheck, Truck, Wallet } from 'lucide-react';
import ProductCard from '@/components/store/ProductCard';
import SafeImage from '@/components/ui/SafeImage';
import type { Product } from '@/lib/api';
import { ShopSiteShell, type ShopSite } from './ShopSiteContext';
import SellerRefBeacon from './SellerRefBeacon';

type Props = {
  site: ShopSite;
  products: Product[];
  shopCount: number;
};

/** Борлуулагчийн дэлгүүрийн нүүр — сонгосон бараа нь баталгаажсан олон дэлгүүрээс */
export default function SellerStoreHome({ site, products, shopCount }: Props) {
  const accent = site.primaryColor;
  return (
    <ShopSiteShell site={site}>
      <SellerRefBeacon code={site.slug} />
      <section className="border-b border-[var(--esl-border)]" style={{ background: `linear-gradient(135deg, ${accent}14, transparent 60%)` }}>
        <div className="mx-auto flex max-w-[1200px] flex-col items-start gap-5 px-4 py-10 sm:flex-row sm:items-center sm:py-14">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[var(--esl-border)] bg-white">
            {site.logoUrl ? (
              <SafeImage src={site.logoUrl} alt={site.name} className="h-full w-full object-cover" />
            ) : (
              <span className="text-3xl font-black" style={{ color: accent }}>{site.name[0]?.toUpperCase()}</span>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="m-0 flex items-center gap-2 text-[clamp(26px,4vw,40px)] font-black tracking-tight text-[var(--esl-text-primary)]">
              {site.name} <BadgeCheck size={24} style={{ color: accent }} aria-label="Баталгаажсан борлуулагч" />
            </h1>
            <p className="m-0 mt-1.5 max-w-[640px] text-[15px] leading-relaxed text-[var(--esl-text-secondary)]">
              {site.about || `${products.length} бараа, ${shopCount} баталгаажсан дэлгүүрээс сонгосон.`}
            </p>
          </div>
        </div>
      </section>

      <section className="border-b border-[var(--esl-border)] bg-[var(--esl-bg-card)]">
        <div className="mx-auto grid max-w-[1200px] grid-cols-1 gap-3 px-4 py-4 text-sm sm:grid-cols-3">
          {[
            { icon: ShieldCheck, t: 'Баталгаажсан дэлгүүрүүд', d: 'Байршил, регистр шалгагдсан нийлүүлэгч' },
            { icon: Wallet, t: 'Дундын данс', d: 'Мөнгө бараа хүргэгдэх хүртэл хадгалагдана' },
            { icon: Truck, t: 'Амласан хугацаандаа', d: 'Хоцорвол захиалгаа цуцалж мөнгөө буцааж авна' },
          ].map((f) => (
            <div key={f.t} className="flex items-start gap-2.5">
              <f.icon size={18} className="mt-0.5 shrink-0" style={{ color: accent }} />
              <div>
                <p className="m-0 font-semibold text-[var(--esl-text-primary)]">{f.t}</p>
                <p className="m-0 text-xs text-[var(--esl-text-muted)]">{f.d}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <main className="mx-auto max-w-[1200px] px-4 py-10">
        <h2 className="m-0 mb-5 text-xl font-extrabold text-[var(--esl-text-primary)]">Бүх бараа <span className="text-base font-semibold text-[var(--esl-text-muted)]">{products.length}</span></h2>
        {products.length > 0 ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p._id} product={p} accent={accent} href={`${site.base}/p/${p._id}`} />
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-[var(--esl-border)] p-12 text-center text-sm text-[var(--esl-text-muted)]">
            Одоогоор бараа алга. Удахгүй нэмэгдэнэ.
          </div>
        )}
      </main>
    </ShopSiteShell>
  );
}

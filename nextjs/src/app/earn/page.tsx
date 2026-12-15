import Link from 'next/link';
import type { Metadata } from 'next';
import { Banknote, Link2, PackageCheck, Share2, ShieldCheck, Smartphone, Store, Wallet } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';
import ProductCard from '@/components/store/ProductCard';
import type { Product } from '@/lib/api';
import { formatPrice } from '@/lib/utils';
import { getEarnCatalog, type EarnSummary } from '@/lib/earn-catalog';
import { getPlatformFeePct } from '@/lib/platform-fee';

export const metadata: Metadata = {
  title: 'Зараад орлого ол — борлуулагч болох',
  description: 'Дэлгүүр, бараа нөөцгүйгээр eseller.mn дээрх барааг өөрийн холбоосоор зарж, борлуулалт бүрээс шимтгэл ол. Шимтгэл, мөнгө хэрхэн орохыг ил тод харуулна.',
  alternates: { canonical: 'https://eseller.mn/earn' },
};

export const revalidate = 300;

const EARN = '#16a34a';

export default async function EarnPage() {
  const data: EarnSummary = await getEarnCatalog(60).catch(() => ({ products: [], productCount: 0, shopCount: 0, maxEarn: 0 }));
  const example = data.products[0];
  const exPrice = example ? (example.salePrice && example.salePrice > 0 && example.salePrice < example.price ? example.salePrice : example.price) : 0;
  const PLATFORM_RATE = await getPlatformFeePct();
  const exPlatform = example ? Math.round((exPrice * PLATFORM_RATE) / 100) : 0;

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <Navbar />
      <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-8">
        {/* Hero — бодит тоо */}
        <section className="overflow-hidden rounded-3xl border p-6 sm:p-10" style={{ borderColor: `${EARN}55`, background: `linear-gradient(135deg, ${EARN}1f, transparent 60%)` }}>
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: EARN }}>
            <Wallet size={13} /> Хүн бүрт нээлттэй
          </span>
          <h1 className="mt-4 max-w-[720px] text-[clamp(28px,4.5vw,46px)] font-black leading-[1.08] tracking-tight text-[var(--esl-text-primary)]">
            Бараа зараад орлого ол — дэлгүүр, хөрөнгө хэрэггүй
          </h1>
          <p className="mt-3 max-w-[620px] text-[15px] leading-relaxed text-[var(--esl-text-secondary)]">
            Утас, интернэттэй бол Монголын хаанаас ч эхэлнэ. Дэлгүүрүүдийн барааг өөрийн холбоосоор Facebook, чатаар хуваалцаж,
            таны холбоосоор орж захиалсан хүн бүрээс шимтгэл авна. Бараа хадгалах, хүргэх нь дэлгүүрийн ажил.
          </p>

          {data.productCount === 0 ? (
            <div className="mt-6 max-w-[720px] rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-[var(--esl-text-primary)]">
              <b>Одоогоор борлуулагчдад нээлттэй бараа алга.</b> Дэлгүүрүүд итгэлийн шаардлагаа (нөөц, байршил, хүргэлтийн хугацаа, дундын данс, регистр) хангаж байна.
              Өргөдлөө одоо өгч батлуулбал бараа нээгдмэгц шууд зарж эхэлнэ.
            </div>
          ) : (
          <div className="mt-6 grid max-w-[720px] grid-cols-3 gap-2 sm:gap-3">
            {[
              { v: data.productCount.toLocaleString('en-US'), l: 'бараа зарахад нээлттэй' },
              { v: data.shopCount.toLocaleString('en-US'), l: 'дэлгүүр шимтгэл төлнө' },
              { v: data.maxEarn ? formatPrice(data.maxEarn) : '—', l: 'нэг борлуулалтын дээд шимтгэл' },
            ].map((s) => (
              <div key={s.l} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3 sm:p-4">
                <p className="m-0 text-xl font-black text-[var(--esl-text-primary)] sm:text-2xl">{s.v}</p>
                <p className="m-0 mt-0.5 text-[11px] leading-snug text-[var(--esl-text-muted)] sm:text-xs">{s.l}</p>
              </div>
            ))}
          </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link href="/become-affiliate?next=/earn" className="inline-flex h-12 items-center rounded-xl px-6 text-sm font-extrabold text-white no-underline" style={{ background: EARN }}>
              Борлуулагч болох
            </Link>
            <a href="#products" className="inline-flex h-12 items-center rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-6 text-sm font-bold text-[var(--esl-text-primary)] no-underline">
              Зарах бараа харах ↓
            </a>
            <Link href="/dashboard/affiliate" className="text-sm font-semibold text-[var(--esl-text-muted)] no-underline hover:text-[var(--esl-text-primary)]">
              Би борлуулагч — самбар руу →
            </Link>
          </div>
        </section>

        {/* Яаж ажилладаг */}
        <section className="mt-10 grid gap-3 md:grid-cols-4">
          {[
            { icon: Smartphone, t: 'Өргөдөл бөглө', d: 'Утсаа баталгаажуулж, нэр, регистр, дансаа оруулна. Админ батална — бодит хүмүүс л борлуулна.' },
            { icon: Link2, t: 'Бараа сонгоод холбоосоо ав', d: 'Бараа бүр дээр "Зарвал +₮" гэж хэдийг олохыг шууд харна. Нэг товчоор өөрийн холбоосыг авна.' },
            { icon: Share2, t: 'Хуваалц', d: 'Facebook, Instagram, Messenger, групп чат. AI бэлэн пост бичиж, зургийг нь татуулж өгнө.' },
            { icon: Banknote, t: 'Шимтгэлээ ав', d: 'Таны холбоосоор 30 хоногийн дотор захиалсан хүн бүрээс шимтгэл таны данс руу орно.' },
          ].map((s, i) => (
            <div key={s.t} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: EARN }}><s.icon size={18} /></span>
                <span className="text-xs font-bold text-[var(--esl-text-muted)]">Алхам {i + 1}</span>
              </div>
              <h2 className="m-0 mt-3 text-base font-extrabold text-[var(--esl-text-primary)]">{s.t}</h2>
              <p className="m-0 mt-1 text-sm leading-relaxed text-[var(--esl-text-secondary)]">{s.d}</p>
            </div>
          ))}
        </section>

        {/* Ил тод: мөнгө хэрхэн хуваагдаж, хэзээ орох */}
        <section className="mt-10 grid gap-4 lg:grid-cols-2">
          <div className="rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
            <h2 className="m-0 flex items-center gap-2 text-lg font-extrabold text-[var(--esl-text-primary)]"><ShieldCheck size={20} style={{ color: EARN }} /> Мөнгө хэрхэн хуваагдах вэ</h2>
            {example ? (
              <>
                <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">Бодит жишээ: <b className="text-[var(--esl-text-secondary)]">{example.name}</b> · шимтгэл {example.affiliateCommission}%</p>
                <dl className="m-0 mt-4 divide-y divide-[var(--esl-border)] rounded-2xl border border-[var(--esl-border)]">
                  {[
                    { k: 'Худалдан авагч төлнө', v: formatPrice(exPrice), note: 'Таны холбоосоор орсон ч үнэ нэмэгдэхгүй' },
                    { k: 'Таны шимтгэл', v: `+${formatPrice(example.earn)}`, note: `Барааны үнийн ${example.affiliateCommission}% — дэлгүүрийн орлогоос`, hl: true },
                    { k: 'eseller платформ', v: `≈ ${formatPrice(exPlatform)}`, note: `Захиалгын ${PLATFORM_RATE}%` },
                    { k: 'Дэлгүүрт үлдэнэ', v: `≈ ${formatPrice(Math.max(0, exPrice - example.earn - exPlatform))}`, note: '' },
                  ].map((r) => (
                    <div key={r.k} className="flex items-start justify-between gap-4 px-4 py-3">
                      <div>
                        <dt className="text-sm font-semibold text-[var(--esl-text-primary)]">{r.k}</dt>
                        {r.note && <p className="m-0 text-xs text-[var(--esl-text-muted)]">{r.note}</p>}
                      </div>
                      <dd className="m-0 shrink-0 text-base font-black" style={{ color: r.hl ? EARN : 'var(--esl-text-primary)' }}>{r.v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ) : (
              <p className="mt-3 text-sm text-[var(--esl-text-secondary)]">Худалдан авагчийн төлөх үнэ нэмэгдэхгүй. Таны шимтгэл дэлгүүрийн орлогоос, дэлгүүрийн тохируулсан хувиар гарна.</p>
            )}
            <p className="m-0 mt-3 text-xs leading-relaxed text-[var(--esl-text-muted)]">
              Хүргэлтийн төлбөрөөс шимтгэл тооцохгүй. Өөрийн холбоосоор өөрөө худалдаж авбал шимтгэл бодогдохгүй.{' '}
              <Link href="/rules" className="font-semibold no-underline" style={{ color: EARN }}>Шударга байдлын дүрэм →</Link>
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
            <h2 className="m-0 flex items-center gap-2 text-lg font-extrabold text-[var(--esl-text-primary)]"><PackageCheck size={20} style={{ color: EARN }} /> Шимтгэл хэзээ орох вэ</h2>
            <ol className="m-0 mt-4 list-none space-y-0 p-0">
              {[
                { t: 'Захиалга төлөгдөнө', d: 'Таны холбоосоор орсон хүн 30 хоногийн дотор захиалж төлбөрөө төлөхөд шимтгэл таны самбарт "хүлээгдэж буй" гэж бүртгэгдэнэ.' },
                { t: 'Бараа хүргэгдэнэ', d: 'Худалдан авагч бараагаа хүлээж авсны дараа шимтгэл олгох боломжтой болно. Захиалга цуцлагдвал шимтгэл ч цуцлагдана.' },
                { t: 'Дэлгүүр таны дансанд шилжүүлнэ', d: 'Та самбартаа банкны дансаа оруулна. Дэлгүүр шилжүүлмэгц "төлөгдсөн" болж, огноо нь харагдана.' },
              ].map((s, i, arr) => (
                <li key={s.t} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < arr.length - 1 && <span className="absolute left-[15px] top-8 h-[calc(100%-24px)] w-0.5" style={{ background: `${EARN}44` }} />}
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black text-white" style={{ background: EARN }}>{i + 1}</span>
                  <div>
                    <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{s.t}</p>
                    <p className="m-0 mt-0.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">{s.d}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p className="m-0 mt-4 rounded-xl px-3 py-2 text-xs leading-relaxed" style={{ background: `${EARN}14`, color: 'var(--esl-text-secondary)' }}>
              Товшилт, захиалга, олсон мөнгө тань самбарт холбоос тус бүрээр бодитоор харагдана.
            </p>
          </div>
        </section>

        {/* Хэрэглэгчийн эзэмшил — урт хугацааны орлого */}
        <section className="mt-10 rounded-3xl border p-6 sm:p-8" style={{ borderColor: `${EARN}55`, background: `${EARN}0d` }}>
          <h2 className="m-0 text-lg font-extrabold text-[var(--esl-text-primary)] sm:text-xl">Нэг удаагийн биш — өсөх орлого</h2>
          <p className="m-0 mt-2 max-w-[760px] text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Таны дэлгүүр эсвэл холбоосоор <b className="text-[var(--esl-text-primary)]">анх</b> худалдан авсан хүн <b className="text-[var(--esl-text-primary)]">12 сарын турш таны хэрэглэгч</b> болно.
            Тэр хүн дараа нь eseller.mn-д шууд орж юу ч авсан, борлуулагчдад нээлттэй бараа бол шимтгэлийн <b className="text-[var(--esl-text-primary)]">хагас</b> нь танд орно.
            Ингэж хэрэглэгч бүр тань сар бүр давтан орлого болж хуримтлагдана.
          </p>
          <p className="m-0 mt-2 text-xs text-[var(--esl-text-muted)]">
            Хэрэв тэр хүн өөр борлуулагчийн шинэ холбоосоор орж ирвэл тухайн захиалгын шимтгэл тэр борлуулагчид бүтнээрээ очно. Хэрэглэгч эхний борлуулагчийнх хэвээр үлдэнэ.
          </p>
        </section>

        {/* Зарах бараа */}
        <section id="products" className="mt-12 scroll-mt-24">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="m-0 text-xl font-extrabold text-[var(--esl-text-primary)] sm:text-2xl">Зарахад нээлттэй бараа</h2>
              <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">Нэг борлуулалтаас олох шимтгэлээр эрэмбэлсэн</p>
            </div>
          </div>
          {data.products.length > 0 ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
              {data.products.map((p) => (
                <ProductCard key={p._id} product={p as unknown as Product} />
              ))}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-[var(--esl-border)] p-10 text-center text-sm text-[var(--esl-text-secondary)]">
              Одоогоор борлуулагчдад нээсэн бараа алга. Дэлгүүрүүд нээх тусам энд шууд гарна.
            </div>
          )}
        </section>

        {/* Дэлгүүр эзэдэд */}
        <section className="mt-12 flex flex-col items-start gap-4 rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E8242C] text-white"><Store size={18} /></span>
            <div>
              <p className="m-0 text-base font-extrabold text-[var(--esl-text-primary)]">Дэлгүүр эзэд: олон хүнээр бараагаа заруул</p>
              <p className="m-0 mt-0.5 text-sm text-[var(--esl-text-secondary)]">Бараагаа борлуулагчдад нээвэл аймаг, сум бүрийн хүмүүс зарж өгнө. Шимтгэлийг зөвхөн зарагдсан үед төлнө.</p>
            </div>
          </div>
          <Link href="/dashboard/store/products" className="inline-flex h-11 shrink-0 items-center rounded-xl bg-[#E8242C] px-5 text-sm font-bold text-white no-underline">
            Бараагаа нээх
          </Link>
        </section>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}

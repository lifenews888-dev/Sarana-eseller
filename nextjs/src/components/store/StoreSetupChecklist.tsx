'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, ArrowRight, Copy, Check } from 'lucide-react';
import type { Product } from '@/lib/api';

const SHARED_KEY = 'esl-shop-link-shared';
const PAYMENT_KEY = 'esl-payment-ready';

/**
 * Шинэ дэлгүүрийн эхний алхмууд. Бүгд дуусвал өөрөө нуугдана.
 * Төлбөр дэлгүүрт шууд ордог тул данс оруулах нь хамгийн эхний, заавал алхам.
 */
export default function StoreSetupChecklist({ products, shopUrl, loading }: { products: Product[]; shopUrl: string; loading: boolean }) {
  // Өмнөх хариуг санаж шууд харуулна — сервер 1–2 сек хариулахыг хүлээж хөтөч хожуу "үсрэн" гарч байв
  const [paymentReady, setPaymentReady] = useState<boolean | null>(() => {
    try {
      const v = typeof window !== 'undefined' ? localStorage.getItem(PAYMENT_KEY) : null;
      return v === '1' ? true : v === '0' ? false : null;
    } catch { return null; }
  });
  const [shared, setShared] = useState(() => {
    try { return typeof window !== 'undefined' && localStorage.getItem(SHARED_KEY) === '1'; } catch { return false; }
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    fetch('/api/store/payment-info', { headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.json())
      .then((j) => {
        const ready = Boolean(j?.data?.enabled);
        setPaymentReady(ready);
        try { localStorage.setItem(PAYMENT_KEY, ready ? '1' : '0'); } catch { /* ignore */ }
      })
      .catch(() => setPaymentReady((prev) => prev ?? false));
  }, []);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shopUrl);
      setCopied(true);
      setShared(true);
      localStorage.setItem(SHARED_KEY, '1');
      window.setTimeout(() => setCopied(false), 2000);
    } catch { /* clipboard хориотой */ }
  };

  const steps = [
    {
      done: paymentReady === true,
      title: 'Төлбөр хүлээн авах дансаа оруулах',
      desc: 'Худалдан авагч таны дансанд шууд шилжүүлнэ. Данс оруулахаас өмнө захиалга авах боломжгүй.',
      href: '/dashboard/store/money#payment',
      cta: 'Данс оруулах',
    },
    {
      done: products.length > 0,
      title: 'Анхны бараагаа нэмэх',
      desc: 'Зураг, үнэ, нөөцтэй бараа нэмэхэд дэлгүүр болон eseller.mn каталогт гарна.',
      href: '/dashboard/store/products/new',
      cta: 'Бараа нэмэх',
    },
    {
      done: products.some((p) => p.allowAffiliate),
      title: 'Борлуулагчдад бараагаа нээх',
      desc: 'Бараандаа комиссын хувь тохируулбал борлуулагчид хуваалцаж, зарсан бүрээс л комисс авна.',
      href: '/dashboard/store/products',
      cta: 'Комисс тохируулах',
    },
  ];
  const doneCount = steps.filter((s) => s.done).length + (shared ? 1 : 0);
  const total = steps.length + 1;

  if (loading || paymentReady === null || doneCount === total) return null;

  return (
    <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-base font-black text-[var(--esl-text-primary)] m-0">Дэлгүүрээ бэлдэх</h2>
        <span className="text-xs font-bold text-[var(--esl-text-muted)]">{doneCount}/{total}</span>
      </div>
      <div className="h-1.5 rounded-full bg-[var(--esl-bg-section)] overflow-hidden mb-4">
        <div className="h-full bg-[#16A34A] transition-all" style={{ width: `${(doneCount / total) * 100}%` }} />
      </div>
      <ol className="m-0 p-0 list-none space-y-2">
        {steps.map((s) => (
          <li key={s.title} className={`flex items-start gap-3 rounded-xl p-3 ${s.done ? 'opacity-60' : 'bg-[var(--esl-bg-section)]'}`}>
            {s.done ? <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" /> : <Circle className="w-5 h-5 text-[var(--esl-text-muted)] shrink-0 mt-0.5" />}
            <div className="flex-1 min-w-0">
              <p className={`m-0 text-sm font-bold text-[var(--esl-text-primary)] ${s.done ? 'line-through' : ''}`}>{s.title}</p>
              {!s.done && <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)] leading-snug">{s.desc}</p>}
            </div>
            {!s.done && (
              <Link href={s.href} prefetch={false} className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#E8242C] px-3 py-1.5 text-xs font-bold text-white no-underline hover:bg-[#C41E25]">
                {s.cta} <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </li>
        ))}
        <li className={`flex items-start gap-3 rounded-xl p-3 ${shared ? 'opacity-60' : 'bg-[var(--esl-bg-section)]'}`}>
          {shared ? <CheckCircle2 className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" /> : <Circle className="w-5 h-5 text-[var(--esl-text-muted)] shrink-0 mt-0.5" />}
          <div className="flex-1 min-w-0">
            <p className={`m-0 text-sm font-bold text-[var(--esl-text-primary)] ${shared ? 'line-through' : ''}`}>Дэлгүүрийнхээ холбоосыг хуваалцах</p>
            {!shared && <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)] break-all">{shopUrl}</p>}
          </div>
          {!shared && (
            <button type="button" onClick={copyLink} className="shrink-0 inline-flex items-center gap-1 rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-1.5 text-xs font-bold text-[var(--esl-text-primary)] cursor-pointer">
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />} {copied ? 'Хуулсан' : 'Хуулах'}
            </button>
          )}
        </li>
      </ol>
    </section>
  );
}

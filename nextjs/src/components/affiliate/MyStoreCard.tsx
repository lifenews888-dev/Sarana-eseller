'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, Store } from 'lucide-react';

type StoreInfo = { username: string; url: string; products: number; approved: boolean };
type Loyal = { customers: number; repeatOrders: number; repeatEarned: number };

/** Борлуулагчийн өөрийн дэлгүүр (нэр.eseller.mn) — хаяг, барааны тоо, хуулах */
export default function MyStoreCard() {
  const [store, setStore] = useState<StoreInfo | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);
  const [loyal, setLoyal] = useState<Loyal | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    fetch('/api/affiliate/my-store', { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.json())
      .then((b) => {
        setStore(b?.data?.store ?? null);
        if (b?.data) setLoyal({ customers: b.data.customers || 0, repeatOrders: b.data.repeatOrders || 0, repeatEarned: b.data.repeatEarned || 0 });
      })
      .catch(() => setStore(null));
  }, []);

  if (store === undefined) return null;
  if (!store || !store.approved) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <p className="m-0 text-sm text-[var(--esl-text-secondary)]">Батлагдсан борлуулагч өөрийн <b className="text-[var(--esl-text-primary)]">нэр.eseller.mn</b> дэлгүүртэй болно.</p>
        <Link href="/become-affiliate" className="rounded-xl bg-[#16a34a] px-4 py-2 text-sm font-bold text-white no-underline">Өргөдлийн төлөв</Link>
      </div>
    );
  }
  return (
    <div className="space-y-3">
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#16a34a]/40 bg-[#16a34a]/10 p-4">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#16a34a] text-white"><Store size={20} /></span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Миний дэлгүүр · {store.products} бараа</p>
        <p className="m-0 truncate font-mono text-sm text-[#16a34a]">{store.url.replace('https://', '')}</p>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={async () => { await navigator.clipboard.writeText(store.url).catch(() => null); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 text-xs font-bold text-[var(--esl-text-primary)]">
          {copied ? <Check size={14} /> : <Copy size={14} />} {copied ? 'Хуулсан' : 'Хуулах'}
        </button>
        <a href={store.url} target="_blank" rel="noopener noreferrer" className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#16a34a] px-3 text-xs font-bold text-white no-underline">
          <ExternalLink size={14} /> Нээх
        </a>
      </div>
    </div>
    {loyal && (
      <div className="grid grid-cols-3 gap-2 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3 text-center">
        <div>
          <p className="m-0 text-lg font-black text-[var(--esl-text-primary)]">{loyal.customers}</p>
          <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">Миний хэрэглэгчид</p>
        </div>
        <div>
          <p className="m-0 text-lg font-black text-[var(--esl-text-primary)]">{loyal.repeatOrders}</p>
          <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">Давтан захиалга</p>
        </div>
        <div>
          <p className="m-0 text-lg font-black text-[#16a34a]">{loyal.repeatEarned.toLocaleString('en-US')}₮</p>
          <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">Давтан орлого</p>
        </div>
        <p className="col-span-3 m-0 text-[11px] leading-snug text-[var(--esl-text-muted)]">
          Таны дэлгүүр, холбоосоор анх худалдан авсан хүн 12 сарын турш таны хэрэглэгч — дараа нь шууд орж авсан ч шимтгэлийн хагас танд.
        </p>
      </div>
    )}
    </div>
  );
}

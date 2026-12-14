'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, ExternalLink, Store } from 'lucide-react';

type StoreInfo = { username: string; url: string; products: number; approved: boolean };

/** Борлуулагчийн өөрийн дэлгүүр (нэр.eseller.mn) — хаяг, барааны тоо, хуулах */
export default function MyStoreCard() {
  const [store, setStore] = useState<StoreInfo | null | undefined>(undefined);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const token = localStorage.getItem('token');
    fetch('/api/affiliate/my-store', { credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {} })
      .then((r) => r.json())
      .then((b) => setStore(b?.data?.store ?? null))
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
  );
}

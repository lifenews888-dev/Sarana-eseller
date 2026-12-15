'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ban, ExternalLink, Loader2, Search, ShieldCheck } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Row = {
  id: string; name: string; price: number; image: string | null; isActive: boolean; stock: number | null; entityType: string | null; createdAt: string;
  adminBlocked: boolean; adminBlockReason: string | null; adminBlockedAt: string | null; brandRisk: string | null;
  dropship: { supplierName: string; supplierUrl: string } | null;
  shop: { id: string; name: string; slug: string } | null;
};
const FILTERS = [
  { key: 'all', label: 'Бүгд' },
  { key: 'dropship', label: 'Гадаадаас (dropship)' },
  { key: 'brand_risk', label: 'Брэндийн эрсдэлтэй' },
  { key: 'blocked', label: 'Хориглосон' },
  { key: 'inactive', label: 'Идэвхгүй' },
];
function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Барааны хяналт — хайх, шүүх, хориглох (дэлгүүр өөрөө дахин нийтэлж чадахгүй) */
export default function AdminProductsPage() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ rows: Row[]; total: number; pages: number } | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch(`/api/admin/products?filter=${filter}&page=${page}&q=${encodeURIComponent(query)}`, { headers: headers(), credentials: 'include' })
      .then((r) => r.json()).then((b) => setData(b?.success ? b.data : { rows: [], total: 0, pages: 1 }))
      .catch(() => setData({ rows: [], total: 0, pages: 1 }));
  }, [filter, page, query]);
  useEffect(() => { load(); }, [load]);

  const act = async (action: 'block' | 'unblock', ids: string[]) => {
    let reason = '';
    if (action === 'block') {
      reason = window.prompt(`${ids.length} барааг хориглох шалтгаан (дэлгүүрт харагдана):`, 'Хуурамч брэнд / журам зөрчсөн') || '';
      if (!reason.trim()) return;
    }
    setBusy(true);
    const r = await fetch('/api/admin/products', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ action, productIds: ids, reason }) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(false);
    if (b?.success) { toast.show(action === 'block' ? `${b.data.done} бараа хориглогдлоо` : `${b.data.done} барааны хориг цуцлагдлаа`, 'ok'); setSel(new Set()); load(); }
    else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Барааны хяналт</h1>
        <p className="text-sm text-[var(--esl-text-secondary)]">Хориглосон бараа сайтаас нуугдаж, борлуулагчдад хаагдана. Дэлгүүр өөрөө дахин идэвхжүүлж чадахгүй; шалтгаан нь дэлгүүрт мэдэгдэнэ.</p>
      </div>

      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setQuery(q.trim()); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Барааны нэр эсвэл ID"
          className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
        <button type="submit" className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[var(--esl-brand)] px-4 text-sm font-bold text-white"><Search size={15} /> Хайх</button>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => { setFilter(f.key); setPage(1); setSel(new Set()); }}
            className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === f.key ? 'border-[var(--esl-brand)] bg-[var(--esl-brand)] text-white' : 'border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-secondary)]'}`}>
            {f.label}
          </button>
        ))}
      </div>

      {sel.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--esl-bg-section)] p-3 text-xs">
          <b className="text-[var(--esl-text-primary)]">{sel.size} сонгосон</b>
          <button type="button" disabled={busy} onClick={() => act('block', [...sel])} className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-none bg-red-600 px-3 py-2 font-bold text-white disabled:opacity-50"><Ban size={13} /> Хориглох</button>
          <button type="button" disabled={busy} onClick={() => act('unblock', [...sel])} className="inline-flex cursor-pointer items-center gap-1 rounded-lg border-none bg-emerald-600 px-3 py-2 font-bold text-white disabled:opacity-50"><ShieldCheck size={13} /> Хориг цуцлах</button>
        </div>
      )}

      {!data ? (
        <div className="flex justify-center py-16"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : data.rows.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--esl-text-muted)]">Бараа олдсонгүй</p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)]">
          <table className="w-full min-w-[820px] text-left text-xs">
            <thead className="bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)]">
              <tr><th className="p-3"></th><th className="p-3">Бараа</th><th className="p-3">Дэлгүүр</th><th className="p-3">Үнэ</th><th className="p-3">Төлөв</th><th className="p-3"></th></tr>
            </thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.id} className="border-t border-[var(--esl-border)] align-top">
                  <td className="p-3"><input type="checkbox" checked={sel.has(r.id)} onChange={() => toggle(r.id)} /></td>
                  <td className="p-3">
                    <div className="flex gap-2.5">
                      {r.image ? <img src={r.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" /> : <div className="h-10 w-10 shrink-0 rounded-lg bg-[var(--esl-bg-section)]" />}
                      <div className="min-w-0">
                        <a href={`/product/${r.id}`} target="_blank" rel="noopener noreferrer" className="line-clamp-2 font-semibold text-[var(--esl-text-primary)] no-underline">{r.name}</a>
                        {r.dropship && <a href={r.dropship.supplierUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[var(--esl-text-muted)] no-underline">{r.dropship.supplierName} <ExternalLink size={10} /></a>}
                        {r.brandRisk && <div className="mt-0.5 font-semibold text-amber-600">⚠ {r.brandRisk.split('—')[0]}</div>}
                      </div>
                    </div>
                  </td>
                  <td className="p-3 text-[var(--esl-text-secondary)]">{r.shop ? <a href={`/s/${r.shop.slug}`} target="_blank" rel="noopener noreferrer" className="text-[var(--esl-text-secondary)] no-underline">{r.shop.name}</a> : '—'}</td>
                  <td className="p-3 font-bold text-[var(--esl-text-primary)]">{r.price.toLocaleString('en-US')}₮</td>
                  <td className="p-3">
                    {r.adminBlocked ? (
                      <span className="font-bold text-red-600">Хориглосон<br /><span className="font-normal text-[var(--esl-text-muted)]">{r.adminBlockReason}</span></span>
                    ) : r.isActive ? <span className="font-semibold text-emerald-600">Идэвхтэй</span> : <span className="text-[var(--esl-text-muted)]">Идэвхгүй</span>}
                  </td>
                  <td className="p-3">
                    {r.adminBlocked
                      ? <button type="button" disabled={busy} onClick={() => act('unblock', [r.id])} className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-2.5 py-1.5 font-semibold text-[var(--esl-text-secondary)]">Цуцлах</button>
                      : <button type="button" disabled={busy} onClick={() => act('block', [r.id])} className="cursor-pointer rounded-lg border-none bg-red-600/10 px-2.5 py-1.5 font-bold text-red-600">Хориглох</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data && data.pages > 1 && (
        <div className="flex items-center justify-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-1.5 text-[var(--esl-text-secondary)] disabled:opacity-40">←</button>
          <span className="text-[var(--esl-text-muted)]">{page} / {data.pages} · нийт {data.total}</span>
          <button type="button" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)} className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-1.5 text-[var(--esl-text-secondary)] disabled:opacity-40">→</button>
        </div>
      )}
    </div>
  );
}

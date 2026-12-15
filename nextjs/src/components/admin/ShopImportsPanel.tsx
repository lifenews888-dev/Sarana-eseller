'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Req = { id: string; shopId: string; sourceUrl: string; note: string | null; status: string; adminNote: string | null; createdAt: string; shop: { name: string; phone: string | null } | null };
type Feed = { shopId: string; feedUrl: string; feedType: string | null; feedInterval: number; lastSyncAt: string | null; syncStatus: string; syncError: string | null; totalSynced: number; apiKey: string; shop: { name: string; phone: string | null } | null };

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Дэлгүүрүүдийн "бараагаа оруулах" хүсэлтийг админ холбож, тогтмол татуулна */
export default function ShopImportsPanel() {
  const toast = useToast();
  const [data, setData] = useState<{ requests: Req[]; feeds: Feed[] } | null>(null);
  const [form, setForm] = useState<Record<string, { feedUrl: string; feedType: string; feedInterval: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    fetch('/api/admin/shop-imports', { headers: headers(), credentials: 'include' })
      .then((r) => r.json()).then((b) => setData(b?.success ? b.data : { requests: [], feeds: [] })).catch(() => setData({ requests: [], feeds: [] }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: Record<string, unknown>, key: string, ok: (d: Record<string, number>) => string) => {
    setBusy(key);
    const r = await fetch('/api/admin/shop-imports', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify(body) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(null);
    if (b?.success) { toast.show(ok(b.data), 'ok'); load(); } else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };
  const done = (d: Record<string, number>) => `${d.created ?? 0} шинэ, ${d.updated ?? 0} шинэчлэгдсэн${d.skipped ? `, ${d.skipped} алгассан (үнэгүй/хориглосон)` : ''}`;

  if (!data) return <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;
  const pending = data.requests.filter((r) => r.status === 'pending');
  const input = 'rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-2 text-xs text-[var(--esl-text-primary)] outline-none';

  return (
    <div className="space-y-5">
      <section className="space-y-2">
        <p className="m-0 text-xs font-bold uppercase text-[var(--esl-text-muted)]">Хүлээгдэж буй хүсэлт ({pending.length})</p>
        {pending.length === 0 && <p className="m-0 text-sm text-[var(--esl-text-muted)]">Хүсэлт алга.</p>}
        {pending.map((r) => {
          const f = form[r.id] || { feedUrl: '', feedType: 'xml', feedInterval: '360' };
          return (
            <div key={r.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
              <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{r.shop?.name} <span className="text-xs font-normal text-[var(--esl-text-muted)]">{r.shop?.phone}</span></p>
              <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer" className="break-all text-xs text-[var(--esl-brand)]">{r.sourceUrl}</a>
              {r.note && <p className="m-0 mt-1 text-xs text-[var(--esl-text-secondary)]">{r.note}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <input value={f.feedUrl} onChange={(e) => setForm((s) => ({ ...s, [r.id]: { ...f, feedUrl: e.target.value } }))} placeholder="Барааны feed хаяг (XML / Google Merchant / JSON / CSV)" className={`${input} min-w-[260px] flex-1`} />
                <select value={f.feedType} onChange={(e) => setForm((s) => ({ ...s, [r.id]: { ...f, feedType: e.target.value } }))} className={input}>
                  <option value="xml">XML / RSS</option><option value="json">JSON</option><option value="csv">CSV</option>
                </select>
                <select value={f.feedInterval} onChange={(e) => setForm((s) => ({ ...s, [r.id]: { ...f, feedInterval: e.target.value } }))} className={input}>
                  <option value="60">Цаг тутам</option><option value="360">6 цаг тутам</option><option value="1440">Өдөрт нэг</option>
                </select>
                <button type="button" disabled={busy === r.id || !f.feedUrl.trim()} onClick={() => post({ action: 'connect', requestId: r.id, ...f, feedInterval: Number(f.feedInterval) }, r.id, (d) => `Холбогдлоо: ${done(d)}`)}
                  className="cursor-pointer rounded-lg border-none bg-[var(--esl-brand)] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{busy === r.id ? 'Татаж байна…' : 'Холбож татах'}</button>
                <button type="button" disabled={busy === r.id} onClick={() => { const note = window.prompt('Дэлгүүрт харагдах шалтгаан', 'Энэ сайтаас автоматаар оруулах боломжгүй — CSV-ээр оруулна уу'); if (note) post({ action: 'reject', requestId: r.id, note }, r.id, () => 'Татгалзлаа'); }}
                  className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-2 text-xs text-[var(--esl-text-muted)]">Боломжгүй</button>
              </div>
            </div>
          );
        })}
      </section>

      <section className="space-y-2">
        <p className="m-0 text-xs font-bold uppercase text-[var(--esl-text-muted)]">Холбогдсон дэлгүүрүүд ({data.feeds.length})</p>
        {data.feeds.map((f) => (
          <div key={f.shopId} className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 text-xs">
            <div className="min-w-0 flex-1">
              <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{f.shop?.name}</p>
              <p className="m-0 break-all text-[var(--esl-text-muted)]">{f.feedUrl} · {f.feedType} · {f.feedInterval} мин</p>
              <p className={`m-0 ${f.syncStatus === 'error' ? 'text-red-600' : 'text-[var(--esl-text-secondary)]'}`}>
                {f.syncStatus === 'error' ? `Алдаа: ${f.syncError}` : `Сүүлд: ${f.lastSyncAt ? new Date(f.lastSyncAt).toLocaleString('mn-MN') : '—'}`} · нийт {f.totalSynced}
              </p>
            </div>
            <button type="button" disabled={busy === f.shopId} onClick={() => post({ action: 'sync', shopId: f.shopId }, f.shopId, done)} className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-2 font-semibold text-[var(--esl-text-primary)]">Одоо татах</button>
            <button type="button" disabled={busy === f.shopId} onClick={() => { if (window.confirm('Холболтыг салгах уу? Орсон бараа хэвээр үлдэнэ.')) post({ action: 'disconnect', shopId: f.shopId }, f.shopId, () => 'Салгалаа'); }} className="cursor-pointer rounded-lg border-none bg-transparent px-2 py-2 text-[var(--esl-text-muted)]">Салгах</button>
          </div>
        ))}
      </section>
    </div>
  );
}

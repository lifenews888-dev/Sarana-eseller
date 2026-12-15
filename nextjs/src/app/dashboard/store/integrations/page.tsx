'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Link2, Loader2, XCircle } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Req = { id: string; sourceUrl: string; note: string | null; status: string; adminNote: string | null; createdAt: string };
type Data = { requests: Req[]; connected: { source: string; lastSyncAt: string | null; status: string; error: string | null; total: number } | null };

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Бараагаа өөр газраас оруулах — дэлгүүр зөвхөн хаягаа өгнө, холболтыг eseller-ийн админ хийнэ */
export default function StoreImportPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch('/api/store/import-requests', { headers: headers(), credentials: 'include' })
      .then((r) => r.json()).then((b) => setData(b?.success ? b.data : { requests: [], connected: null }))
      .catch(() => setData({ requests: [], connected: null }));
  }, []);
  useEffect(() => { load(); }, [load]);

  const submit = async () => {
    setBusy(true);
    const r = await fetch('/api/store/import-requests', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ sourceUrl: url, note }) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(false);
    if (b?.success) { toast.show('Хүсэлт илгээгдлээ — админ холбоод танд мэдэгдэнэ', 'ok'); setUrl(''); setNote(''); load(); }
    else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };

  const card = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5';
  return (
    <div className="max-w-2xl space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Бараагаа өөр газраас оруулах</h1>
        <p className="text-sm text-[var(--esl-text-secondary)]">
          Танд өөр вэбсайт, онлайн дэлгүүр байгаа бол хаягийг нь өгөхөд хангалттай. eseller-ийн баг холболтыг хийж, бараа тань энд автоматаар орж,
          үнэ, нөөц тогтмол шинэчлэгдэнэ. Техникийн юм тохируулах шаардлагагүй.
        </p>
      </div>

      {data?.connected && (
        <section className={card}>
          <p className="m-0 flex items-center gap-2 text-sm font-bold text-emerald-600"><CheckCircle2 size={17} /> Холбогдсон</p>
          <p className="m-0 mt-1 break-all text-xs text-[var(--esl-text-muted)]">{data.connected.source}</p>
          <p className="m-0 mt-2 text-sm text-[var(--esl-text-secondary)]">
            Нийт {data.connected.total} удаа бараа орж/шинэчлэгдсэн{data.connected.lastSyncAt ? ` · сүүлд ${new Date(data.connected.lastSyncAt).toLocaleString('mn-MN')}` : ''}.
          </p>
          {data.connected.error && <p className="m-0 mt-1 text-xs font-semibold text-amber-600">{data.connected.error}</p>}
        </section>
      )}

      <section className={card}>
        <p className="m-0 mb-3 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><Link2 size={16} /> {data?.connected ? 'Өөр эх сурвалж нэмэх' : 'Хаягаа өгөх'}</p>
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://таны-дэлгүүр.mn"
          className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Нэмэлт тайлбар (заавал биш): ямар платформ дээр байдаг, хэдэн бараатай гэх мэт"
          className="mt-2 w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
        <button type="button" onClick={submit} disabled={busy || !url.trim()}
          className="mt-3 cursor-pointer rounded-xl border-none bg-[var(--esl-brand)] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
          {busy ? 'Илгээж байна…' : 'Холбуулах хүсэлт илгээх'}
        </button>
      </section>

      {!data ? <Loader2 className="animate-spin text-[var(--esl-text-muted)]" /> : data.requests.length > 0 && (
        <section className={card}>
          <p className="m-0 mb-3 text-sm font-bold text-[var(--esl-text-primary)]">Миний хүсэлтүүд</p>
          <ul className="m-0 list-none space-y-2 p-0">
            {data.requests.map((r) => (
              <li key={r.id} className="flex items-start gap-2 text-sm">
                {r.status === 'connected' ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : r.status === 'rejected' ? <XCircle size={16} className="mt-0.5 shrink-0 text-red-500" /> : <Clock size={16} className="mt-0.5 shrink-0 text-amber-500" />}
                <span className="min-w-0">
                  <span className="block break-all text-[var(--esl-text-primary)]">{r.sourceUrl}</span>
                  <span className="text-xs text-[var(--esl-text-muted)]">
                    {r.status === 'connected' ? 'Холбогдсон' : r.status === 'rejected' ? `Боломжгүй${r.adminNote ? `: ${r.adminNote}` : ''}` : 'Админ холбохыг хүлээж буй'} · {new Date(r.createdAt).toLocaleDateString('mn-MN')}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

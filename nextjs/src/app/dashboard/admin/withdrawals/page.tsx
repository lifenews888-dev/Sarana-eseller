'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Status = 'pending' | 'paid' | 'rejected';
type Row = {
  id: string; amount: number; bankName: string; accountNumber: string; accountHolder: string; status: Status; note: string | null;
  role: string | null; createdAt: string; processedAt: string | null;
  user: { name: string; phone: string | null; email: string | null; role: string } | null; shopName: string | null; knownName: string | null;
};

const TABS: { key: Status; label: string }[] = [
  { key: 'pending', label: 'Шилжүүлэх' },
  { key: 'paid', label: 'Шилжүүлсэн' },
  { key: 'rejected', label: 'Татгалзсан' },
];
const ROLE: Record<string, string> = { seller: 'Дэлгүүр', delivery: 'Жолооч', driver: 'Жолооч', affiliate: 'Борлуулагч', buyer: 'Худалдан авагч' };

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}
const fmt = (n: number) => `${Math.round(n).toLocaleString('mn-MN')}₮`;
const sameName = (a?: string | null, b?: string | null) => {
  const last = (a || '').toLowerCase().trim().split(/\s+/).pop() || '';
  return !!last && (b || '').toLowerCase().replace(/\s+/g, '').includes(last);
};

/** Хэтэвчнээс мөнгө татах хүсэлт — банкаар шилжүүлээд «Шилжүүлсэн» дарна; татгалзвал мөнгө хэтэвчид буцна */
export default function AdminWithdrawalsPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [counts, setCounts] = useState<Record<Status, number>>({ pending: 0, paid: 0, rejected: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    fetch(`/api/admin/withdrawals?status=${tab}`, { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => { setRows(b?.success ? b.data.rows : []); if (b?.success) setCounts(b.data.counts); })
      .catch(() => setRows([]));
  }, [tab]);
  useEffect(() => { load(); }, [load]);

  const act = async (r: Row, action: 'paid' | 'rejected') => {
    if (action === 'paid' && !window.confirm(`${fmt(r.amount)}-ийг ${r.bankName} ${r.accountNumber} (${r.accountHolder}) руу банкаар ШИЛЖҮҮЛСЭН үү?\n\nЭнэ товч мөнгө шилжүүлэхгүй — зөвхөн шилжүүлснээ бүртгэнэ.`)) return;
    if (action === 'rejected' && !note.trim()) { toast.show('Шалтгаанаа бичнэ үү', 'error'); return; }
    setBusy(r.id + action);
    const res = await fetch('/api/admin/withdrawals', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ id: r.id, action, note: action === 'rejected' ? note : undefined }) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(null);
    if (res?.ok) { toast.show(action === 'paid' ? 'Шилжүүлсэн гэж бүртгэлээ' : 'Татгалзлаа — мөнгө хэтэвчид буцлаа', 'ok'); setRejecting(null); setNote(''); load(); }
    else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="m-0 text-2xl font-black text-[var(--esl-text-primary)]">Мөнгө татах хүсэлт</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">
          Хүсэлт гаргахад мөнгө хэтэвчнээс хасагдаж хадгалагдана. Та банкаар шилжүүлээд «Шилжүүлсэн» дарна. Данс эзэмшигчийн нэр баталгаажсан нэртэй таарахгүй бол татгалзаж болно — мөнгө хэтэвчид нь буцна.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => { setRows(null); setTab(t.key); setRejecting(null); }}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'border-transparent bg-[#E8242C] text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>
            {t.label} <span className="opacity-70">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      {rows === null ? (
        <div className="flex h-32 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 className="animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--esl-border)] p-10 text-center text-sm text-[var(--esl-text-muted)]">Энд одоогоор юу ч алга</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const match = r.knownName ? sameName(r.knownName, r.accountHolder) : null;
            return (
              <div key={r.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 text-xl font-black text-[var(--esl-text-primary)]">{fmt(r.amount)}</p>
                    <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
                      {r.bankName} · <b className="font-mono">{r.accountNumber}</b> · {r.accountHolder}{' '}
                      {match !== null && <span className={match ? 'text-green-600' : 'text-red-600'}>{match ? '✓ нэр таарч байна' : `⚠ бүртгэлтэй нэр: ${r.knownName}`}</span>}
                    </p>
                    <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                      {ROLE[r.user?.role || r.role || ''] || r.user?.role || '—'} · {r.user?.name || '—'}{r.shopName ? ` (${r.shopName})` : ''} · {r.user?.phone || r.user?.email || ''}
                    </p>
                    <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                      {new Date(r.createdAt).toLocaleString('mn-MN')}{r.processedAt ? ` → ${new Date(r.processedAt).toLocaleString('mn-MN')}` : ''}
                    </p>
                    {r.note && <p className="m-0 mt-1 text-xs text-red-500">Шалтгаан: {r.note}</p>}
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex shrink-0 gap-2">
                      <button type="button" disabled={busy !== null} onClick={() => act(r, 'paid')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#16a34a] px-3.5 text-sm font-bold text-white disabled:opacity-50">
                        {busy === r.id + 'paid' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Шилжүүлсэн
                      </button>
                      <button type="button" disabled={busy !== null} onClick={() => { setRejecting(rejecting === r.id ? null : r.id); setNote(''); }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent px-3.5 text-sm font-bold text-[var(--esl-text-primary)] disabled:opacity-50">
                        <XCircle size={14} /> Татгалзах
                      </button>
                    </div>
                  )}
                </div>
                {rejecting === r.id && (
                  <div className="mt-3 flex gap-2">
                    <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Шалтгаан (хэрэглэгчид харагдана)"
                      className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
                    <button type="button" disabled={!note.trim() || busy !== null} onClick={() => act(r, 'rejected')}
                      className="shrink-0 cursor-pointer rounded-xl border-none bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50">Илгээх</button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

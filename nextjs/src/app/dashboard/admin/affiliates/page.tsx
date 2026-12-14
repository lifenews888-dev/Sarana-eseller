'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, ShieldCheck, ShieldAlert, XCircle } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Status = 'pending' | 'approved' | 'rejected' | 'none';
type Row = {
  id: string; username: string; name: string; legalName: string | null; registerNumber: string | null;
  phone: string | null; phoneVerified: boolean; email: string | null;
  bank: { bankName?: string | null; accountNumber?: string | null; accountHolder?: string | null } | null;
  status: Status; note: string | null; submittedAt: string | null; createdAt: string;
};

const TABS: { key: Status; label: string }[] = [
  { key: 'pending', label: 'Хянах' },
  { key: 'approved', label: 'Батлагдсан' },
  { key: 'rejected', label: 'Татгалзсан' },
  { key: 'none', label: 'Өргөдөлгүй (хуучин)' },
];

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Борлуулагчийн өргөдөл хянах — бодит хүн эсэх (утас, нэр, регистр, данс) шалгаад батлах/татгалзах */
export default function AdminAffiliatesPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [counts, setCounts] = useState<Record<Status, number>>({ pending: 0, approved: 0, rejected: 0, none: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const load = useCallback(() => {
    fetch(`/api/admin/affiliates?status=${tab}`, { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => {
        setRows(b?.success ? b.data.rows : []);
        if (b?.success) setCounts(b.data.counts);
        if (!b?.success && b?.error) toast.show(b.error, 'error');
      })
      .catch(() => setRows([]));
  }, [tab, toast]);

  useEffect(() => { load(); }, [load]);

  const act = async (id: string, action: 'approve' | 'reject') => {
    setBusy(id + action);
    const res = await fetch('/api/admin/affiliates', {
      method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ id, action, note: action === 'reject' ? note : undefined }),
    }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(null);
    if (res?.ok) {
      toast.show(action === 'approve' ? 'Батлагдлаа' : 'Татгалзлаа', 'ok');
      setRejecting(null);
      setNote('');
      load();
    } else {
      toast.show(b?.error || 'Алдаа гарлаа', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="m-0 text-2xl font-black text-[var(--esl-text-primary)]">Борлуулагчийн өргөдөл</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">
          Утас баталгаажсан, нэр регистр, данс эзэмшигчийн нэр таарч байгаа эсэхийг шалгаад батална. Батлагдаагүй хүн холбоос авч, шимтгэл авахгүй.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => { setRows(null); setTab(t.key); }}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'border-transparent bg-[#16a34a] text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>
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
            const holderMatches = r.bank?.accountHolder && r.legalName
              ? r.bank.accountHolder.toLowerCase().replace(/\s+/g, '').includes(r.legalName.toLowerCase().split(/\s+/).pop() || '')
              : false;
            return (
              <div key={r.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="m-0 text-base font-bold text-[var(--esl-text-primary)]">{r.legalName || r.name} <span className="text-xs font-normal text-[var(--esl-text-muted)]">@{r.username}</span></p>
                    <p className="m-0 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--esl-text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        {r.phoneVerified ? <ShieldCheck size={14} className="text-green-600" /> : <ShieldAlert size={14} className="text-amber-500" />}
                        {r.phone || 'утасгүй'} {r.phoneVerified ? '' : '(баталгаажаагүй)'}
                      </span>
                      {r.registerNumber && <span>Регистр: <b>{r.registerNumber}</b></span>}
                      {r.email && <span>{r.email}</span>}
                    </p>
                    {r.bank?.accountNumber && (
                      <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
                        {r.bank.bankName} · {r.bank.accountNumber} · {r.bank.accountHolder}{' '}
                        <span className={holderMatches ? 'text-green-600' : 'text-amber-500'}>{holderMatches ? '✓ нэр таарч байна' : '⚠ нэр шалгах'}</span>
                      </p>
                    )}
                    {r.note && <p className="m-0 mt-1 text-xs text-red-500">Шалтгаан: {r.note}</p>}
                    <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                      {r.submittedAt ? `Илгээсэн ${new Date(r.submittedAt).toLocaleString('mn-MN')}` : `Бүртгэсэн ${new Date(r.createdAt).toLocaleDateString('mn-MN')}`}
                    </p>
                  </div>
                  {r.status !== 'none' && (
                    <div className="flex shrink-0 gap-2">
                      {r.status !== 'approved' && (
                        <button type="button" disabled={busy !== null} onClick={() => act(r.id, 'approve')}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#16a34a] px-3.5 text-sm font-bold text-white disabled:opacity-50">
                          {busy === r.id + 'approve' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Батлах
                        </button>
                      )}
                      {r.status !== 'rejected' && (
                        <button type="button" disabled={busy !== null} onClick={() => setRejecting(rejecting === r.id ? null : r.id)}
                          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent px-3.5 text-sm font-bold text-[var(--esl-text-primary)] disabled:opacity-50">
                          <XCircle size={14} /> {r.status === 'approved' ? 'Эрх цуцлах' : 'Татгалзах'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
                {rejecting === r.id && (
                  <div className="mt-3 flex gap-2">
                    <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Шалтгаан (хэрэглэгчид харагдана)"
                      className="flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
                    <button type="button" disabled={!note.trim() || busy !== null} onClick={() => act(r.id, 'reject')}
                      className="cursor-pointer rounded-xl border-none bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50">Илгээх</button>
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

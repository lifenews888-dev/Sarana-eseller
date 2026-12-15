'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Loader2, PauseCircle, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Status = 'pending' | 'approved' | 'rejected' | 'suspended' | 'none';
type Row = {
  id: string | null; userId: string; name: string; phone: string | null; phoneVerified: boolean; email: string | null;
  legalName?: string; registerNumber?: string; licenseNumber?: string | null; vehicle?: string; plateNumber?: string | null; area?: string | null;
  status: Status; note?: string | null; submittedAt?: string; createdAt?: string; delivered?: number; balance?: number; pending?: number;
};

const TABS: { key: Status; label: string }[] = [
  { key: 'pending', label: 'Хянах' },
  { key: 'approved', label: 'Батлагдсан' },
  { key: 'suspended', label: 'Зогсоосон' },
  { key: 'rejected', label: 'Татгалзсан' },
  { key: 'none', label: 'Өргөдөлгүй жолооч' },
];

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Жолоочийн өргөдөл — бодит хүн, үнэмлэх, улсын дугаарыг шалгаад батална. Батлагдаагүй жолооч захиалга харахгүй. */
export default function AdminDriversPage() {
  const toast = useToast();
  const [tab, setTab] = useState<Status>('pending');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [counts, setCounts] = useState<Record<Status, number>>({ pending: 0, approved: 0, rejected: 0, suspended: 0, none: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<{ id: string; action: 'reject' | 'suspend' } | null>(null);
  const [note, setNote] = useState('');
  const [debtFor, setDebtFor] = useState<string | null>(null);
  const [debtAmt, setDebtAmt] = useState('');

  const payDebt = async (id: string) => {
    const amount = Number(debtAmt);
    if (!Number.isInteger(amount) || amount <= 0) { toast.show('Дүнгээ оруулна уу', 'error'); return; }
    setBusy(id + 'debt');
    const res = await fetch('/api/admin/drivers', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ id, action: 'debt_payment', amount }) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(null);
    if (res?.ok) { toast.show(`Бүртгэлээ — үлдэгдэл ${Math.round(b?.data?.balance ?? 0).toLocaleString()}₮`, 'ok'); setDebtFor(null); setDebtAmt(''); load(); }
    else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };

  const load = useCallback(() => {
    fetch(`/api/admin/drivers?status=${tab}`, { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => {
        setRows(b?.success ? b.data.rows : []);
        if (b?.success) setCounts(b.data.counts);
        else if (b?.error) toast.show(b.error, 'error');
      })
      .catch(() => setRows([]));
  }, [tab, toast]);

  useEffect(() => { load(); }, [load]);

  const act = async (id: string, action: 'approve' | 'reject' | 'suspend') => {
    if (action !== 'approve' && !note.trim()) { toast.show('Шалтгаанаа бичнэ үү', 'error'); return; }
    setBusy(id + action);
    const res = await fetch('/api/admin/drivers', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ id, action, note: action === 'approve' ? undefined : note }) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(null);
    if (res?.ok) {
      const released = b?.data?.released || 0;
      toast.show(action === 'approve' ? 'Батлагдлаа' : `${action === 'suspend' ? 'Зогсоолоо' : 'Татгалзлаа'}${released ? ` · ${released} захиалга дахин хуваарилагдана` : ''}`, 'ok');
      setOpen(null);
      setNote('');
      load();
    } else {
      toast.show(b?.error || 'Алдаа гарлаа', 'error');
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="m-0 text-2xl font-black text-[var(--esl-text-primary)]">Жолоочийн өргөдөл</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">
          Утас баталгаажсан эсэх, нэр регистр, жолооны үнэмлэх, улсын дугаарыг шалгаад батална. Батлагдаагүй жолооч захиалга харахгүй, худалдан авагчийн утас хаягийг захиалга авсны дараа л харна. Эрхийг зогсооход гарт байсан захиалга нь дахин «бэлэн» болж өөр жолоочид очно.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => { setRows(null); setTab(t.key); setOpen(null); }}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${tab === t.key ? 'border-transparent bg-[#E8242C] text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>
            {t.label} <span className="opacity-70">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      {tab === 'none' && (
        <p className="m-0 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700">
          Эдгээр хүмүүс бүртгэлдээ «жолооч» гэж сонгосон ч өргөдөл өгөөгүй тул захиалга харахгүй байна. Тэд /become-driver хуудаснаас өргөдлөө бөглөнө.
        </p>
      )}

      {rows === null ? (
        <div className="flex h-32 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 className="animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--esl-border)] p-10 text-center text-sm text-[var(--esl-text-muted)]">Энд одоогоор юу ч алга</div>
      ) : (
        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.id || r.userId} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 text-base font-bold text-[var(--esl-text-primary)]">{r.legalName || r.name}{r.legalName && r.name && r.legalName !== r.name && <span className="text-xs font-normal text-[var(--esl-text-muted)]"> ({r.name})</span>}</p>
                  <p className="m-0 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[var(--esl-text-secondary)]">
                    <span className="inline-flex items-center gap-1">
                      {r.phoneVerified ? <ShieldCheck size={14} className="text-green-600" /> : <ShieldAlert size={14} className="text-amber-500" />}
                      {r.phone || 'утасгүй'} {r.phoneVerified ? '' : '(баталгаажаагүй)'}
                    </span>
                    {r.registerNumber && <span>Регистр: <b>{r.registerNumber}</b></span>}
                    {r.email && <span className="break-all">{r.email}</span>}
                  </p>
                  {r.vehicle && (
                    <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
                      {r.vehicle}{r.plateNumber ? ` · ${r.plateNumber}` : ''}{r.licenseNumber ? ` · Үнэмлэх ${r.licenseNumber}` : ''}{r.area ? ` · ${r.area}` : ''}
                    </p>
                  )}
                  {typeof r.delivered === 'number' && r.status !== 'pending' && (
                    <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                      Хүргэсэн: {r.delivered} · Хэтэвч: <span className={(r.balance ?? 0) < 0 ? 'font-bold text-red-600' : ''}>{(r.balance ?? 0).toLocaleString()}₮</span>
                      {(r.pending ?? 0) > 0 && ` · хүлээгдэж буй ${(r.pending ?? 0).toLocaleString()}₮`}
                      {(r.balance ?? 0) < 0 && r.id && (
                        <button type="button" onClick={() => { setDebtFor(debtFor === r.id ? null : r.id); setDebtAmt(String(-(r.balance ?? 0))); }}
                          className="ml-2 cursor-pointer rounded border-none bg-red-500/15 px-1.5 py-0.5 text-[11px] font-bold text-red-600">Өр барагдуулсныг бүртгэх</button>
                      )}
                    </p>
                  )}
                  {debtFor === r.id && r.id && (
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                      <input value={debtAmt} onChange={(e) => setDebtAmt(e.target.value.replace(/\D/g, ''))} inputMode="numeric"
                        className="w-28 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2 py-1.5 text-sm text-[var(--esl-text-primary)] outline-none" />
                      <span className="text-[var(--esl-text-muted)]">₮ — жолооч eseller-ийн данс руу шилжүүлснийг шалгасны дараа</span>
                      <button type="button" disabled={busy !== null} onClick={() => payDebt(r.id!)}
                        className="cursor-pointer rounded-lg border-none bg-[#16a34a] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Бүртгэх</button>
                    </div>
                  )}
                  {r.note && <p className="m-0 mt-1 text-xs text-red-500">Шалтгаан: {r.note}</p>}
                  <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                    {r.submittedAt ? `Илгээсэн ${new Date(r.submittedAt).toLocaleString('mn-MN')}` : r.createdAt ? `Бүртгэсэн ${new Date(r.createdAt).toLocaleDateString('mn-MN')}` : ''}
                  </p>
                </div>
                {r.id && (
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {r.status !== 'approved' && (
                      <button type="button" disabled={busy !== null} onClick={() => act(r.id!, 'approve')}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#16a34a] px-3.5 text-sm font-bold text-white disabled:opacity-50">
                        {busy === r.id + 'approve' ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} {r.status === 'suspended' ? 'Сэргээх' : 'Батлах'}
                      </button>
                    )}
                    {r.status === 'approved' && (
                      <button type="button" disabled={busy !== null} onClick={() => { setOpen(open?.id === r.id ? null : { id: r.id!, action: 'suspend' }); setNote(''); }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent px-3.5 text-sm font-bold text-[var(--esl-text-primary)] disabled:opacity-50">
                        <PauseCircle size={14} /> Зогсоох
                      </button>
                    )}
                    {r.status === 'pending' && (
                      <button type="button" disabled={busy !== null} onClick={() => { setOpen(open?.id === r.id ? null : { id: r.id!, action: 'reject' }); setNote(''); }}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent px-3.5 text-sm font-bold text-[var(--esl-text-primary)] disabled:opacity-50">
                        <XCircle size={14} /> Татгалзах
                      </button>
                    )}
                  </div>
                )}
              </div>
              {open && open.id === r.id && (
                <div className="mt-3 flex gap-2">
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Шалтгаан (жолоочид харагдана)"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
                  <button type="button" disabled={!note.trim() || busy !== null} onClick={() => act(r.id!, open.action)}
                    className="shrink-0 cursor-pointer rounded-xl border-none bg-red-600 px-4 text-sm font-bold text-white disabled:opacity-50">Илгээх</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

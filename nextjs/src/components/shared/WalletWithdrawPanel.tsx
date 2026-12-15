'use client';

import { useCallback, useEffect, useState } from 'react';
import { Loader2, Wallet } from 'lucide-react';
import { MN_BANKS } from '@/lib/shop-payment';
import { useToast } from '@/components/shared/Toast';

type Withdrawal = { id: string; amount: number; bankName: string; accountNumber: string; status: 'pending' | 'paid' | 'rejected'; note: string | null; createdAt: string };
type WalletData = { balance: number; pending: number; withdrawals?: Withdrawal[] };

const MIN = 10_000;
const fmt = (n: number) => `${Math.round(n).toLocaleString('mn-MN')}₮`;
const STATUS: Record<Withdrawal['status'], { label: string; cls: string }> = {
  pending: { label: 'Шилжүүлэхийг хүлээж байна', cls: 'text-amber-600' },
  paid: { label: 'Шилжүүлсэн', cls: 'text-emerald-600' },
  rejected: { label: 'Буцаагдсан', cls: 'text-red-600' },
};

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Хэтэвчийн үлдэгдэл + банк руу татах хүсэлт (дэлгүүр, жолооч хоёуланд). Админ шилжүүлмэгц «Шилжүүлсэн» болно. */
export default function WalletWithdrawPanel({ title = 'Хэтэвч', debtNote }: { title?: string; debtNote?: string }) {
  const toast = useToast();
  const [data, setData] = useState<WalletData | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ amount: '', bankName: '', accountNumber: '', accountHolder: '' });

  const load = useCallback(() => {
    fetch('/api/wallet', { headers: headers(), credentials: 'include' })
      .then((r) => r.json()).then((b) => b?.success && setData(b.data)).catch(() => null);
  }, []);
  useEffect(() => { load(); }, [load]);

  if (!data) return null;
  const balance = Math.round(data.balance || 0);
  const amount = Number(form.amount);
  const canSubmit = Number.isInteger(amount) && amount >= MIN && amount <= balance && form.bankName && /^\d{6,20}$/.test(form.accountNumber) && form.accountHolder.trim().length >= 2;

  const submit = async () => {
    setBusy(true);
    const res = await fetch('/api/wallet/payout', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ ...form, amount }) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) { toast.show(b?.data?.message || 'Хүсэлт илгээгдлээ', 'ok'); setOpen(false); setForm((f) => ({ ...f, amount: '' })); load(); }
    else toast.show(b?.error || 'Алдаа гарлаа', 'error');
  };

  const field = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none';

  return (
    <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="m-0 flex items-center gap-1.5 text-sm font-bold text-[var(--esl-text-primary)]"><Wallet size={16} /> {title}</p>
          <p className={`m-0 mt-1 text-2xl font-black ${balance < 0 ? 'text-red-600' : 'text-[var(--esl-text-primary)]'}`}>{fmt(balance)}</p>
          {(data.pending || 0) > 0 && <p className="m-0 text-xs text-[var(--esl-text-muted)]">Хүлээгдэж буй {fmt(data.pending)} — худалдан авагч хүлээн авмагц орно</p>}
          {balance < 0 && debtNote && <p className="m-0 mt-1 max-w-md text-xs text-red-600">{debtNote}</p>}
        </div>
        <button type="button" disabled={balance < MIN} onClick={() => setOpen((v) => !v)}
          className="h-10 cursor-pointer rounded-xl border-none bg-[#16a34a] px-4 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40"
          title={balance < MIN ? `Хамгийн бага ${fmt(MIN)} татна` : undefined}>
          Банк руу татах
        </button>
      </div>

      {open && (
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <input value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" placeholder={`Дүн (${fmt(MIN)} – ${fmt(balance)})`} className={field} />
          <select value={form.bankName} onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))} className={field}>
            <option value="">Банк сонгох</option>
            {MN_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <input value={form.accountNumber} onChange={(e) => setForm((f) => ({ ...f, accountNumber: e.target.value.replace(/\D/g, '') }))} inputMode="numeric" placeholder="Дансны дугаар" className={field} />
          <input value={form.accountHolder} onChange={(e) => setForm((f) => ({ ...f, accountHolder: e.target.value }))} placeholder="Данс эзэмшигчийн нэр (өөрийн нэр)" className={field} />
          <p className="m-0 text-xs text-[var(--esl-text-muted)] sm:col-span-2">Мөнгө хэтэвчнээс шууд хасагдаж, админ банкаар шилжүүлнэ. Данс эзэмшигчийн нэр таны бүртгэлтэй нэртэй таарах ёстой — таарахгүй бол буцаагдана.</p>
          <button type="button" disabled={!canSubmit || busy} onClick={submit}
            className="inline-flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-[#16a34a] px-5 text-sm font-bold text-white disabled:opacity-40 sm:col-span-2">
            {busy && <Loader2 size={15} className="animate-spin" />} Хүсэлт илгээх
          </button>
        </div>
      )}

      {(data.withdrawals || []).length > 0 && (
        <ul className="m-0 mt-4 list-none space-y-1.5 border-t border-[var(--esl-border)] p-0 pt-3">
          {(data.withdrawals || []).slice(0, 5).map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--esl-text-secondary)]">{new Date(w.createdAt).toLocaleDateString('mn-MN')} · {w.bankName} {w.accountNumber}</span>
              <span><b className="text-[var(--esl-text-primary)]">{fmt(w.amount)}</b> <span className={STATUS[w.status].cls}>{STATUS[w.status].label}</span>{w.note ? <span className="text-red-600"> — {w.note}</span> : null}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

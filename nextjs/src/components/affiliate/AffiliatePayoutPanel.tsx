'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, CheckCircle2, Clock, HandCoins, Info, Save } from 'lucide-react';
import { formatPrice } from '@/lib/utils';

type Commission = { id: string; shopId: string; shopName?: string | null; shopPhone?: string | null; commissionAmount: number; status: string };

const BANKS = ['Хаан банк', 'Голомт банк', 'ХХБ', 'Төрийн банк', 'Хас банк', 'Капитрон банк', 'Ариг банк', 'Богд банк', 'М банк', 'Транс банк'];

/**
 * Шимтгэл авах — төлбөр дэлгүүрт шууд ордог тул комиссыг дэлгүүр бүр борлуулагчид шууд шилжүүлнэ.
 * Энд дэлгүүр бүрээс авах дүн болон комисс хүлээн авах данс.
 */
export default function AffiliatePayoutPanel() {
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ bankName: BANKS[0], accountNumber: '', accountHolder: '' });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingReq, setPendingReq] = useState<{ bankName?: string | null; accountNumber?: string | null } | null>(null);

  useEffect(() => {
    const token = localStorage.getItem('token');
    const headers: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    Promise.allSettled([
      fetch('/api/affiliate/commissions', { headers }).then((r) => r.json()),
      fetch('/api/affiliate/payout-info', { headers }).then((r) => r.json()),
    ]).then(([c, p]) => {
      if (c.status === 'fulfilled') setCommissions(c.value?.commissions || c.value?.data?.commissions || []);
      if (p.status === 'fulfilled') {
        const info = p.value?.data?.payoutInfo;
        if (info) setForm({ bankName: info.bankName || BANKS[0], accountNumber: info.accountNumber || '', accountHolder: info.accountHolder || '' });
        setPendingReq(p.value?.data?.pendingPayout || null);
      }
      setLoading(false);
    });
  }, []);

  const byShop = useMemo(() => {
    const map = new Map<string, { name: string; phone?: string | null; owed: number; upcoming: number; paid: number }>();
    for (const c of commissions) {
      if (c.status === 'cancelled') continue;
      const row = map.get(c.shopId) || { name: c.shopName || 'Дэлгүүр', phone: c.shopPhone, owed: 0, upcoming: 0, paid: 0 };
      if (c.status === 'confirmed') row.owed += c.commissionAmount;
      else if (c.status === 'paid') row.paid += c.commissionAmount;
      else row.upcoming += c.commissionAmount;
      map.set(c.shopId, row);
    }
    return [...map.values()].sort((a, b) => b.owed - a.owed);
  }, [commissions]);

  const totals = byShop.reduce((t, r) => ({ owed: t.owed + r.owed, upcoming: t.upcoming + r.upcoming, paid: t.paid + r.paid }), { owed: 0, upcoming: 0, paid: 0 });

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      const res = await fetch('/api/affiliate/payout-info', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('token')}` },
        body: JSON.stringify(form),
      });
      const j = await res.json().catch(() => ({}));
      const d = j?.data || j;
      if (res.ok && d?.pending) setPendingReq({ bankName: form.bankName, accountNumber: form.accountNumber });
      setMsg(res.ok
        ? { ok: true, text: d?.message || 'Данс хадгалагдлаа. Дэлгүүрүүд комиссыг энэ дансанд шилжүүлнэ.' }
        : { ok: false, text: j?.error || 'Хадгалж чадсангүй' });
    } finally {
      setSaving(false);
    }
  };

  const cards = [
    { icon: HandCoins, label: 'Дэлгүүрүүдээс авах', value: totals.owed, sub: 'Хүргэгдсэн захиалгын комисс', color: '#E8242C' },
    { icon: Clock, label: 'Хүлээгдэж буй', value: totals.upcoming, sub: 'Захиалга хүргэгдмэгц авах болно', color: '#D97706' },
    { icon: CheckCircle2, label: 'Авсан', value: totals.paid, sub: 'Дэлгүүрүүд шилжүүлсэн', color: '#16A34A' },
  ];

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-4 flex gap-3 text-sm text-[var(--esl-text-secondary)]">
        <Info className="w-5 h-5 shrink-0 text-[#2563EB]" />
        <p className="m-0 leading-relaxed">
          Худалдан авагч төлбөрөө дэлгүүрт шууд төлдөг. Таны холбоосоор орсон захиалга <b>хүргэгдмэгц</b> дэлгүүр комиссыг доорх
          <b> таны дансанд</b> шилжүүлээд &quot;Төлсөн&quot; гэж тэмдэглэнэ. eseller.mn мөнгө барихгүй.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
            <c.icon className="w-5 h-5 mb-2" style={{ color: c.color }} />
            <div className="text-2xl font-black text-[var(--esl-text-primary)]">{loading ? '…' : formatPrice(c.value)}</div>
            <div className="text-xs font-semibold text-[var(--esl-text-secondary)] mt-0.5">{c.label}</div>
            <div className="text-[11px] text-[var(--esl-text-muted)] mt-0.5">{c.sub}</div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
        <h3 className="m-0 mb-3 text-base font-bold text-[var(--esl-text-primary)]">Дэлгүүр бүрээр</h3>
        {loading ? (
          <p className="m-0 text-sm text-[var(--esl-text-muted)]">Ачааллаж байна…</p>
        ) : byShop.length === 0 ? (
          <p className="m-0 text-sm text-[var(--esl-text-muted)]">Одоогоор комисс алга. &quot;Бараа сонгох&quot;-оос холбоос аваад хуваалцаарай.</p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-[var(--esl-border)]">
            {byShop.map((r) => (
              <li key={r.name} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)] truncate">{r.name}</p>
                  <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">
                    Авсан {formatPrice(r.paid)} · Хүлээгдэж буй {formatPrice(r.upcoming)}{r.phone ? ` · ${r.phone}` : ''}
                  </p>
                </div>
                <span className={`shrink-0 text-sm font-black ${r.owed > 0 ? 'text-[#E8242C]' : 'text-[var(--esl-text-muted)]'}`}>{formatPrice(r.owed)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5 space-y-3">
        <h3 className="m-0 text-base font-bold text-[var(--esl-text-primary)]">Комисс хүлээн авах данс</h3>
        <div className="grid sm:grid-cols-3 gap-3">
          <select value={form.bankName} onChange={(e) => setForm({ ...form, bankName: e.target.value })}
            className="w-full bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-xl px-3 py-2.5 text-sm text-[var(--esl-text-primary)]">
            {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
          </select>
          <input value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} placeholder="Дансны дугаар" inputMode="numeric"
            className="w-full bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-xl px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
          <input value={form.accountHolder} onChange={(e) => setForm({ ...form, accountHolder: e.target.value })} placeholder="Данс эзэмшигчийн нэр"
            className="w-full bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-xl px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
        </div>
        {pendingReq?.accountNumber && (
          <p className="m-0 rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-700">
            Данс солих хүсэлт хянагдаж байна: {pendingReq.bankName} ••••{String(pendingReq.accountNumber).slice(-4)}. Батлагдах хүртэл дэлгүүрүүд одоогийн дансанд шилжүүлнэ.
          </p>
        )}
        {msg && <p className={`m-0 text-xs font-semibold ${msg.ok ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>{msg.text}</p>}
        <button type="button" onClick={save} disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl border-none bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white cursor-pointer disabled:opacity-60">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} Хадгалах
        </button>
      </div>
    </div>
  );
}

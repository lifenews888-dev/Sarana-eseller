'use client';

import { useCallback, useEffect, useState } from 'react';
import { Copy, ExternalLink, Loader2, Package, Wallet, Truck } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { CARGO_LABEL, type CargoStatus } from '@/lib/cargo-labels';

type Parcel = {
  id: string; code: string; status: CargoStatus; holdReason: string | null; zone: string | null;
  weightKg: number | null; cargoFee: number | null; lastMileFee: number | null;
  supplierOrderRef: string | null; supplierTracking: string | null;
  orderId: string; orderNumber: string | null; createdAt: string;
  items: { name?: string; quantity: number; supplierUrl: string | null; supplier: string | null }[];
};
type Txn = { id: string; type: string; amount: number; balanceAfter: number; note: string | null; createdAt: string };
type Topup = { id: string; amount: number; reference: string; status: string; note: string | null; createdAt: string };
type Data = {
  balance: number; parcels: Parcel[]; txns: Txn[]; topups: Topup[];
  config: {
    chinaAddress: string | null; chinaContact: string | null; chinaPhone: string | null;
    ratePerKg: number; minChargeKg: number; lastMileFeeUB: number; aimagHandoffFee: number; transitDays: number;
    topupBankName: string | null; topupAccount: string | null; topupAccountName: string | null;
  };
};

const fmt = (n: number) => `${n.toLocaleString('en-US')}₮`;
function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

const STATUS_TONE: Partial<Record<CargoStatus, string>> = {
  AWAITING_ORDER: 'bg-amber-500/15 text-amber-600',
  HOLD: 'bg-red-500/15 text-red-600',
  DELIVERED: 'bg-emerald-500/15 text-emerald-600',
  CANCELLED: 'bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)]',
};

/** Карго — урьдчилсан данс, гадаадаас ирж буй ачаа, Хятад дахь хүлээн авах хаяг */
export default function StoreCargoPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [lastTopup, setLastTopup] = useState<Topup | null>(null);
  const [edit, setEdit] = useState<Record<string, { ref: string; tracking: string }>>({});

  const load = useCallback(() => {
    fetch('/api/cargo/shop', { headers: headers(), credentials: 'include' })
      .then(async (r) => { const b = await r.json(); if (b?.success) setData(b.data); else setErr(b?.error || 'Ачаалж чадсангүй'); })
      .catch(() => setErr('Сүлжээний алдаа'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const post = async (body: Record<string, unknown>, key: string) => {
    setBusy(key);
    const r = await fetch('/api/cargo/shop', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify(body) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(null);
    if (!b?.success) { toast.show(b?.error || 'Алдаа гарлаа', 'error'); return null; }
    return b.data;
  };

  const requestTopup = async () => {
    const d = await post({ action: 'topup', amount: Number(amount.replace(/\D/g, '')) }, 'topup');
    if (d?.topup) { setLastTopup(d.topup); setAmount(''); load(); }
  };
  const markOrdered = async (p: Parcel) => {
    const e = edit[p.id] || { ref: p.supplierOrderRef || '', tracking: p.supplierTracking || '' };
    const d = await post({ action: 'ordered', parcelId: p.id, supplierOrderRef: e.ref, supplierTracking: e.tracking }, p.id);
    if (d) { toast.show('Хадгаллаа', 'ok'); load(); }
  };
  const copy = (text: string) => { navigator.clipboard?.writeText(text).then(() => toast.show('Хуулсан', 'ok')).catch(() => null); };

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;
  const c = data.config;
  const awaiting = data.parcels.filter((p) => p.status === 'AWAITING_ORDER');
  const holds = data.parcels.filter((p) => p.status === 'HOLD');
  const card = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5';

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Карго</h1>
        <p className="text-sm text-[var(--esl-text-secondary)]">Гадаадаас захиалгаар ирэх бараа Хятад дахь цэгт нэгтгэгдэж, eseller-ийн агуулахаас жолоочоор хүргэгдэнэ.</p>
      </div>

      {(awaiting.length > 0 || holds.length > 0) && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/5 p-4 text-sm text-[var(--esl-text-secondary)]">
          {awaiting.length > 0 && <p className="m-0"><b className="text-[var(--esl-text-primary)]">{awaiting.length}</b> захиалгыг нийлүүлэгчид захиална уу — хүргэлтийн хугацаа гүйж байна.</p>}
          {holds.length > 0 && <p className="m-0 mt-1"><b className="text-red-600">{holds.length}</b> ачаа данс цэнэглэхийг хүлээж агуулахад зогсож байна.</p>}
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Данс */}
        <section className={card}>
          <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><Wallet size={16} /> Карго данс</p>
          <p className="m-0 mt-2 text-3xl font-black text-[var(--esl-text-primary)]">{fmt(data.balance)}</p>
          <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
            Тариф: {c.ratePerKg ? `${fmt(c.ratePerKg)}/кг (доод тал ${c.minChargeKg} кг)` : 'тохируулагдаагүй'} · УБ хүргэлт {fmt(c.lastMileFeeUB)} · аймгийн унаанд {fmt(c.aimagHandoffFee)}.
            Агуулахад жинлэгдэх үед суутгагдана.
          </p>
          {c.topupAccount ? (
            <div className="mt-4">
              <div className="flex gap-2">
                <input inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="Цэнэглэх дүн, ₮ (≥ 10,000)"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
                <button type="button" onClick={requestTopup} disabled={busy === 'topup'}
                  className="cursor-pointer rounded-xl border-none bg-[var(--esl-brand)] px-4 text-sm font-bold text-white disabled:opacity-60">
                  {busy === 'topup' ? '…' : 'Цэнэглэх'}
                </button>
              </div>
              {lastTopup && (
                <div className="mt-3 rounded-xl bg-[var(--esl-bg-section)] p-3 text-xs leading-relaxed text-[var(--esl-text-secondary)]">
                  <b className="text-[var(--esl-text-primary)]">{fmt(lastTopup.amount)}</b>-ийг доорх данс руу шилжүүлж, гүйлгээний утгад
                  <button type="button" onClick={() => copy(lastTopup.reference)} className="mx-1 inline-flex cursor-pointer items-center gap-1 rounded bg-[var(--esl-bg-card)] px-1.5 py-0.5 font-mono font-bold text-[var(--esl-text-primary)] border border-[var(--esl-border)]">{lastTopup.reference} <Copy size={11} /></button>
                  гэж заавал бичнэ үү. Админ хуулгаар шалгаад данс тань цэнэглэгдэнэ.
                  <br />{c.topupBankName} · <b>{c.topupAccount}</b> · {c.topupAccountName}
                </div>
              )}
            </div>
          ) : (
            <p className="m-0 mt-4 text-xs font-semibold text-amber-600">Цэнэглэх данс одоогоор тохируулагдаагүй байна.</p>
          )}
          {data.topups.filter((t) => t.status === 'pending').length > 0 && (
            <ul className="m-0 mt-3 list-none space-y-1 p-0 text-xs text-[var(--esl-text-muted)]">
              {data.topups.filter((t) => t.status === 'pending').map((t) => (
                <li key={t.id}>Хүлээгдэж буй: <b className="font-mono">{t.reference}</b> · {fmt(t.amount)} — {c.topupAccount}</li>
              ))}
            </ul>
          )}
        </section>

        {/* Хятадын хаяг */}
        <section className={card}>
          <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><Truck size={16} /> Нийлүүлэгчид өгөх хаяг (Хятад)</p>
          {c.chinaAddress ? (
            <>
              <p className="m-0 mt-2 whitespace-pre-line text-sm text-[var(--esl-text-primary)]">{c.chinaAddress}</p>
              <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">{c.chinaContact} · {c.chinaPhone}</p>
              <p className="m-0 mt-3 text-xs leading-relaxed text-[var(--esl-text-secondary)]">
                Захиалах бүрдээ хүлээн авагчийн нэрийн ард тухайн ачааны <b>ESL-код</b>-ыг заавал бичнэ — агуулах түүгээр таны ачааг таньна.
                Хятадаас УБ хүртэл ойролцоогоор {c.transitDays} хоног.
              </p>
              <button type="button" onClick={() => copy(`${c.chinaAddress}\n${c.chinaContact || ''} ${c.chinaPhone || ''}`)}
                className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-xs font-semibold text-[var(--esl-text-primary)]">
                <Copy size={13} /> Хаяг хуулах
              </button>
            </>
          ) : (
            <p className="m-0 mt-2 text-sm text-amber-600">Хятад дахь хүлээн авах хаяг одоогоор тохируулагдаагүй байна. Тохируулагдмагц энд гарна.</p>
          )}
        </section>
      </div>

      {/* Ачаанууд */}
      <section className={card}>
        <p className="m-0 mb-3 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><Package size={16} /> Ачаанууд ({data.parcels.length})</p>
        {data.parcels.length === 0 ? (
          <p className="m-0 text-sm text-[var(--esl-text-muted)]">Гадаадаас ирэх бараатай төлөгдсөн захиалга алга.</p>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {data.parcels.map((p) => {
              const e = edit[p.id] || { ref: p.supplierOrderRef || '', tracking: p.supplierTracking || '' };
              return (
                <li key={p.id} className="rounded-xl border border-[var(--esl-border)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={() => copy(p.code)} className="inline-flex cursor-pointer items-center gap-1 border-none bg-transparent p-0 font-mono text-sm font-bold text-[var(--esl-text-primary)]">{p.code} <Copy size={12} /></button>
                      <span className="text-xs text-[var(--esl-text-muted)]">Захиалга #{p.orderNumber} · {p.zone === 'AIMAG' ? 'Аймаг' : 'УБ'}</span>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${STATUS_TONE[p.status] || 'bg-[var(--esl-brand-bg)] text-[var(--esl-brand)]'}`}>{CARGO_LABEL[p.status] || p.status}</span>
                  </div>
                  {p.holdReason && p.status === 'HOLD' && <p className="m-0 mt-1 text-xs font-semibold text-red-600">{p.holdReason}</p>}
                  <ul className="m-0 mt-2 list-none space-y-1 p-0">
                    {p.items.map((it, i) => (
                      <li key={i} className="flex items-center justify-between gap-2 text-xs text-[var(--esl-text-secondary)]">
                        <span className="min-w-0 truncate">{it.name} × {it.quantity}</span>
                        {it.supplierUrl && <a href={it.supplierUrl} target="_blank" rel="noopener noreferrer" className="inline-flex shrink-0 items-center gap-1 text-[var(--esl-brand)] no-underline">{it.supplier} <ExternalLink size={11} /></a>}
                      </li>
                    ))}
                  </ul>
                  {(p.weightKg || p.cargoFee || p.lastMileFee) ? (
                    <p className="m-0 mt-2 text-xs text-[var(--esl-text-muted)]">
                      {p.weightKg ? `${p.weightKg} кг` : ''}{p.cargoFee != null ? ` · карго ${fmt(p.cargoFee)}` : ''}{p.lastMileFee != null ? ` · хүргэлт ${fmt(p.lastMileFee)}` : ''}
                    </p>
                  ) : null}
                  {['AWAITING_ORDER', 'ORDERED'].includes(p.status) && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <input value={e.ref} onChange={(ev) => setEdit((s) => ({ ...s, [p.id]: { ...e, ref: ev.target.value } }))} placeholder="Нийлүүлэгчийн захиалгын дугаар"
                        className="min-w-[160px] flex-1 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-2 text-xs text-[var(--esl-text-primary)] outline-none" />
                      <input value={e.tracking} onChange={(ev) => setEdit((s) => ({ ...s, [p.id]: { ...e, tracking: ev.target.value } }))} placeholder="Хятад доторх tracking (байвал)"
                        className="min-w-[160px] flex-1 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-2 text-xs text-[var(--esl-text-primary)] outline-none" />
                      <button type="button" onClick={() => markOrdered(p)} disabled={busy === p.id}
                        className="cursor-pointer rounded-lg border-none bg-[var(--esl-brand)] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
                        {p.status === 'AWAITING_ORDER' ? 'Захиалсан' : 'Хадгалах'}
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Гүйлгээ */}
      <section className={card}>
        <p className="m-0 mb-3 text-sm font-bold text-[var(--esl-text-primary)]">Дансны гүйлгээ</p>
        {data.txns.length === 0 ? <p className="m-0 text-sm text-[var(--esl-text-muted)]">Гүйлгээ алга.</p> : (
          <ul className="m-0 list-none divide-y divide-[var(--esl-border)] p-0">
            {data.txns.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-2 text-xs">
                <span className="min-w-0 truncate text-[var(--esl-text-secondary)]">{new Date(t.createdAt).toLocaleDateString('mn-MN')} · {t.note}</span>
                <span className={`shrink-0 font-bold ${t.amount >= 0 ? 'text-emerald-600' : 'text-[var(--esl-text-primary)]'}`}>{t.amount >= 0 ? '+' : ''}{fmt(t.amount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

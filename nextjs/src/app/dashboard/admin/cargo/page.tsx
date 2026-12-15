'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Scale, Ship, Truck, Wallet, Settings, BarChart3, Package, Coins, X } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { CARGO_LABEL, type CargoStatus } from '@/lib/cargo-labels';

const OVERRIDABLE: CargoStatus[] = ['AWAITING_ORDER', 'ORDERED', 'RECEIVED_CN', 'IN_TRANSIT', 'AT_UB'];
type Detail = {
  parcel: Parcel & { events: { status: string; at: string; by: string; note?: string }[] };
  txns: { id: string; type: string; amount: number; note: string | null; createdAt: string }[];
  order: { orderNumber: string | null; status: string } | null;
  actors: { id: string; name: string | null; role: string }[];
};
type WalletRow = { id: string; shopId: string; balance: number; updatedAt: string; shop: { name: string; phone: string | null } | null };

type Parcel = {
  id: string; code: string; status: CargoStatus; holdReason: string | null; zone: string | null; shopId: string;
  weightKg: number | null; cargoFee: number | null; lastMileFee: number | null; shipmentId: string | null;
  supplierOrderRef: string | null; supplierTracking: string | null; createdAt: string;
  shop: { id: string; name: string; phone: string | null } | null; balance: number;
  orderNumber: string | null; orderStatus: string | null; district: string | null;
};
type Shipment = { id: string; code: string; status: string; carrierCost: number | null; parcels: number; weightKg: number; charged: number; createdAt: string; departedAt: string | null; arrivedAt: string | null };
type Topup = { id: string; shopId: string; amount: number; reference: string; status: string; note: string | null; createdAt: string; shop: { name: string; phone: string | null } | null; balance: number };
type Config = {
  chinaAddress: string | null; chinaContact: string | null; chinaPhone: string | null; ubWarehouseAddress: string | null; ubWarehousePhone: string | null;
  ratePerKg: number; minChargeKg: number; lastMileFeeUB: number; aimagHandoffFee: number; transitDays: number;
  topupBankName: string | null; topupAccount: string | null; topupAccountName: string | null;
};
type Data = { config: Config; counts: Record<string, number>; parcels: Parcel[]; shipments: Shipment[]; topups: Topup[]; report: { charged: number; carrierCost: number } };

const fmt = (n: number | null | undefined) => `${(n ?? 0).toLocaleString('en-US')}₮`;
function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

const TABS = [
  { key: 'parcels', label: 'Ачаа', icon: Package },
  { key: 'shipments', label: 'Багц', icon: Ship },
  { key: 'topups', label: 'Цэнэглэлт', icon: Wallet },
  { key: 'wallets', label: 'Данс', icon: Coins },
  { key: 'config', label: 'Тохиргоо', icon: Settings },
  { key: 'report', label: 'Тайлан', icon: BarChart3 },
] as const;
const FILTERS: (CargoStatus | 'ACTIVE')[] = ['ACTIVE', 'AWAITING_ORDER', 'ORDERED', 'RECEIVED_CN', 'IN_TRANSIT', 'AT_UB', 'HOLD', 'OUT_FOR_DELIVERY', 'HANDED_AIMAG'];

/** Карго нэгтгэл — Хятадад хүлээн авах → багц → УБ агуулах → жинлэх → жолооч / аймаг */
export default function AdminCargoPage() {
  const toast = useToast();
  const [tab, setTab] = useState<(typeof TABS)[number]['key']>('parcels');
  const [filter, setFilter] = useState<CargoStatus | 'ACTIVE'>('ACTIVE');
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState('');
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [weights, setWeights] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [cfg, setCfg] = useState<Config | null>(null);
  const [costs, setCosts] = useState<Record<string, string>>({});
  const [detailId, setDetailId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [wallets, setWallets] = useState<WalletRow[] | null>(null);

  const loadDetail = useCallback((id: string) => {
    fetch(`/api/admin/cargo?parcel=${id}`, { headers: headers(), credentials: 'include' }).then((r) => r.json()).then((b) => { if (b?.success) setDetail(b.data); }).catch(() => null);
  }, []);
  useEffect(() => { if (detailId) loadDetail(detailId); }, [detailId, loadDetail]);
  const loadWallets = useCallback(() => {
    fetch('/api/admin/cargo?wallets=1', { headers: headers(), credentials: 'include' }).then((r) => r.json()).then((b) => setWallets(b?.success ? b.data.wallets : [])).catch(() => setWallets([]));
  }, []);
  useEffect(() => { if (tab === 'wallets') loadWallets(); }, [tab, loadWallets]);

  const load = useCallback(() => {
    fetch(`/api/admin/cargo${filter !== 'ACTIVE' ? `?status=${filter}` : ''}`, { headers: headers(), credentials: 'include' })
      .then(async (r) => { const b = await r.json(); if (b?.success) { setData(b.data); setCfg((c) => c ?? b.data.config); } else setErr(b?.error || 'Ачаалж чадсангүй'); })
      .catch(() => setErr('Сүлжээний алдаа'));
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  const act = async (body: Record<string, unknown>, ok?: (d: Record<string, unknown>) => string) => {
    setBusy(true);
    const r = await fetch('/api/admin/cargo', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify(body) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(false);
    if (!b?.success) { toast.show(b?.error || 'Алдаа гарлаа', 'error'); return null; }
    if (ok) toast.show(ok(b.data), 'ok');
    setSel(new Set());
    load();
    if (detailId) loadDetail(detailId);
    if (tab === 'wallets') loadWallets();
    return b.data;
  };

  const openShipment = useMemo(() => data?.shipments.find((s) => s.status === 'OPEN') ?? null, [data]);
  const toggle = (id: string) => setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!data || !cfg) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;
  const card = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5';
  const btn = 'inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-none px-3 py-2 text-xs font-bold disabled:opacity-50';
  const selected = data.parcels.filter((p) => sel.has(p.id));
  const pendingTopups = data.topups.filter((t) => t.status === 'pending');
  const missing = [!cfg.chinaAddress && 'Хятадын хаяг', !cfg.ubWarehouseAddress && 'УБ агуулахын хаяг', !cfg.ratePerKg && '₮/кг тариф', !cfg.topupAccount && 'цэнэглэх данс'].filter(Boolean);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Карго нэгтгэл</h1>
        <p className="text-sm text-[var(--esl-text-secondary)]">Хятадад хүлээн авах → багцлах → УБ агуулахад жинлэх (дэлгүүрийн данснаас суутгана) → жолооч / аймгийн унаа.</p>
      </div>
      {missing.length > 0 && (
        <p className="m-0 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-700">Тохируулаагүй: {missing.join(', ')}. «Тохиргоо» хэсгээс бөглөнө үү.</p>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[var(--esl-border)]">
        {TABS.map((t) => (
          <button key={t.key} type="button" onClick={() => setTab(t.key)}
            className={`-mb-px flex cursor-pointer items-center gap-1.5 border-x-0 border-t-0 border-b-2 bg-transparent px-3 py-2.5 text-sm font-semibold ${tab === t.key ? 'border-b-[var(--esl-brand)] text-[var(--esl-brand)]' : 'border-b-transparent text-[var(--esl-text-muted)]'}`}>
            <t.icon size={15} /> {t.label}
            {t.key === 'topups' && pendingTopups.length > 0 && <span className="rounded-full bg-[var(--esl-brand)] px-1.5 text-[10px] text-white">{pendingTopups.length}</span>}
          </button>
        ))}
      </div>

      {tab === 'parcels' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button key={f} type="button" onClick={() => { setFilter(f); setSel(new Set()); }}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-xs font-semibold ${filter === f ? 'border-[var(--esl-brand)] bg-[var(--esl-brand)] text-white' : 'border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-secondary)]'}`}>
                {f === 'ACTIVE' ? 'Идэвхтэй' : CARGO_LABEL[f]} {f !== 'ACTIVE' && data.counts[f] ? `(${data.counts[f]})` : ''}
              </button>
            ))}
          </div>

          {selected.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[var(--esl-bg-section)] p-3 text-xs">
              <b className="text-[var(--esl-text-primary)]">{selected.length} сонгосон</b>
              <button type="button" className={`${btn} bg-[var(--esl-brand)] text-white`} disabled={busy || !openShipment}
                onClick={() => act({ action: 'receive_cn', parcelIds: [...sel], shipmentId: openShipment?.id }, (d) => `${d.done} ачаа ${openShipment?.code} багцад`)}>
                <Package size={13} /> Хятадад хүлээн авч {openShipment ? openShipment.code : '(нээлттэй багц алга)'} багцад нэмэх
              </button>
              <button type="button" className={`${btn} bg-emerald-600 text-white`} disabled={busy}
                onClick={() => act({ action: 'dispatch', parcelIds: [...sel] }, (d) => `${d.done} гарсан${d.held ? `, ${d.held} данс хүлээж байна` : ''}`)}>
                <Truck size={13} /> Агуулахаас гаргах (жолооч / аймаг)
              </button>
            </div>
          )}

          <div className={`${card} overflow-x-auto p-0`}>
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead className="bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)]">
                <tr>
                  <th className="p-3"></th><th className="p-3">Код</th><th className="p-3">Дэлгүүр · данс</th><th className="p-3">Захиалга</th>
                  <th className="p-3">Төлөв</th><th className="p-3">Нийлүүлэгч</th><th className="p-3">Жин / төлбөр</th>
                </tr>
              </thead>
              <tbody>
                {data.parcels.length === 0 && <tr><td colSpan={7} className="p-6 text-center text-[var(--esl-text-muted)]">Ачаа алга</td></tr>}
                {data.parcels.map((p) => (
                  <tr key={p.id} className="border-t border-[var(--esl-border)] align-top">
                    <td className="p-3"><input type="checkbox" checked={sel.has(p.id)} onChange={() => toggle(p.id)} /></td>
                    <td className="p-3"><button type="button" onClick={() => { setDetail(null); setDetailId(p.id); }} className="cursor-pointer border-none bg-transparent p-0 font-mono font-bold text-[var(--esl-brand)] underline">{p.code}</button></td>
                    <td className="p-3 text-[var(--esl-text-secondary)]">{p.shop?.name}<br /><span className={p.balance < 0 ? 'text-red-600' : 'text-[var(--esl-text-muted)]'}>{fmt(p.balance)}</span></td>
                    <td className="p-3 text-[var(--esl-text-secondary)]">#{p.orderNumber}<br /><span className="text-[var(--esl-text-muted)]">{p.zone === 'AIMAG' ? `Аймаг · ${p.district}` : `УБ · ${p.district || ''}`}</span></td>
                    <td className="p-3">
                      <span className="font-semibold text-[var(--esl-text-primary)]">{CARGO_LABEL[p.status]}</span>
                      {p.holdReason && p.status === 'HOLD' && <div className="mt-0.5 text-red-600">{p.holdReason}</div>}
                    </td>
                    <td className="p-3 text-[var(--esl-text-muted)]">{p.supplierOrderRef || '—'}{p.supplierTracking ? <><br />{p.supplierTracking}</> : null}</td>
                    <td className="p-3">
                      {(p.status === 'AT_UB' || p.status === 'HOLD') && p.cargoFee == null ? (
                        <div className="flex items-center gap-1">
                          <input inputMode="decimal" value={weights[p.id] ?? (p.weightKg ? String(p.weightKg) : '')} onChange={(e) => setWeights((w) => ({ ...w, [p.id]: e.target.value }))} placeholder="кг"
                            className="w-16 rounded border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-1.5 py-1 text-xs text-[var(--esl-text-primary)] outline-none" />
                          <button type="button" className={`${btn} bg-[var(--esl-brand)] px-2 py-1 text-white`} disabled={busy || !weights[p.id] && !p.weightKg}
                            onClick={() => act({ action: 'weigh', parcelId: p.id, weightKg: parseFloat((weights[p.id] ?? String(p.weightKg ?? '')).replace(',', '.')) }, () => 'Жинлэлээ')}>
                            <Scale size={12} /> Жинлэх
                          </button>
                        </div>
                      ) : (
                        <span className="text-[var(--esl-text-secondary)]">{p.weightKg ? `${p.weightKg} кг` : '—'}{p.cargoFee != null ? ` · ${fmt(p.cargoFee)}` : ''}{p.lastMileFee != null ? ` + ${fmt(p.lastMileFee)}` : ''}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'shipments' && (
        <div className="space-y-3">
          <button type="button" className={`${btn} bg-[var(--esl-brand)] text-white`} disabled={busy || !!openShipment}
            onClick={() => act({ action: 'new_shipment' }, () => 'Шинэ багц нээлээ')}>
            <Plus size={13} /> Шинэ багц {openShipment ? `(${openShipment.code} нээлттэй байна)` : ''}
          </button>
          {data.shipments.map((s) => (
            <div key={s.id} className={card}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 font-mono text-sm font-bold text-[var(--esl-text-primary)]">{s.code}</p>
                <span className="text-xs font-semibold text-[var(--esl-text-secondary)]">{s.status === 'OPEN' ? 'Нээлттэй (Хятадад цуглуулж байна)' : s.status === 'IN_TRANSIT' ? 'Замд' : 'УБ-д ирсэн'}</span>
              </div>
              <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                {s.parcels} ачаа · {Number(s.weightKg || 0).toFixed(1)} кг · суутгасан {fmt(s.charged)}{s.carrierCost != null ? ` · тээвэрлэгчид ${fmt(s.carrierCost)}` : ''}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {s.status === 'OPEN' && (
                  <button type="button" className={`${btn} bg-[var(--esl-brand)] text-white`} disabled={busy || s.parcels === 0}
                    onClick={() => act({ action: 'depart', shipmentId: s.id }, (d) => `${d.done} ачаа замд гарлаа`)}><Ship size={13} /> Замд гаргах</button>
                )}
                {s.status === 'IN_TRANSIT' && (
                  <>
                    <input inputMode="numeric" value={costs[s.id] ?? ''} onChange={(e) => setCosts((c) => ({ ...c, [s.id]: e.target.value }))} placeholder="Тээвэрлэгчид төлсөн ₮"
                      className="w-44 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-2 text-xs text-[var(--esl-text-primary)] outline-none" />
                    <button type="button" className={`${btn} bg-emerald-600 text-white`} disabled={busy}
                      onClick={() => act({ action: 'arrive', shipmentId: s.id, carrierCost: costs[s.id] ? Number(costs[s.id].replace(/\D/g, '')) : undefined }, (d) => `${d.done} ачаа УБ агуулахад — жинлэнэ үү`)}>УБ-д ирсэн</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'topups' && (
        <div className={`${card} overflow-x-auto p-0`}>
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)]">
              <tr><th className="p-3">Утга</th><th className="p-3">Дэлгүүр</th><th className="p-3">Дүн</th><th className="p-3">Огноо</th><th className="p-3">Төлөв</th><th className="p-3"></th></tr>
            </thead>
            <tbody>
              {data.topups.length === 0 && <tr><td colSpan={6} className="p-6 text-center text-[var(--esl-text-muted)]">Хүсэлт алга</td></tr>}
              {data.topups.map((t) => (
                <tr key={t.id} className="border-t border-[var(--esl-border)]">
                  <td className="p-3 font-mono font-bold text-[var(--esl-text-primary)]">{t.reference}</td>
                  <td className="p-3 text-[var(--esl-text-secondary)]">{t.shop?.name} <span className="text-[var(--esl-text-muted)]">{t.shop?.phone}</span></td>
                  <td className="p-3 font-bold text-[var(--esl-text-primary)]">{fmt(t.amount)}</td>
                  <td className="p-3 text-[var(--esl-text-muted)]">{new Date(t.createdAt).toLocaleString('mn-MN')}</td>
                  <td className="p-3 text-[var(--esl-text-secondary)]">{t.status === 'pending' ? 'Хүлээгдэж буй' : t.status === 'confirmed' ? 'Баталгаажсан' : `Татгалзсан${t.note ? `: ${t.note}` : ''}`}</td>
                  <td className="p-3">
                    {t.status === 'pending' && (
                      <div className="flex gap-1.5">
                        <button type="button" className={`${btn} bg-emerald-600 text-white`} disabled={busy}
                          onClick={() => { if (window.confirm(`${t.reference} — ${fmt(t.amount)} банкны хуулгад орсон уу?`)) act({ action: 'topup_confirm', topupId: t.id }, (d) => `Цэнэглэлээ · ${fmt(d.balance as number)}${d.released ? ` · ${d.released} ачаа хөдөллөө` : ''}`); }}>Хуулгад орсон</button>
                        <button type="button" className={`${btn} bg-[var(--esl-bg-section)] text-[var(--esl-text-secondary)]`} disabled={busy}
                          onClick={() => { const note = window.prompt('Татгалзах шалтгаан', 'Гүйлгээ олдсонгүй'); if (note) act({ action: 'topup_reject', topupId: t.id, note }, () => 'Татгалзлаа'); }}>Татгалзах</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'config' && (
        <form className={`${card} grid gap-4 sm:grid-cols-2`} onSubmit={(e) => { e.preventDefault(); act({ action: 'config', ...cfg }, () => 'Хадгаллаа'); }}>
          {([
            ['chinaAddress', 'Хятад дахь хүлээн авах хаяг', 'text'], ['chinaContact', 'Хүлээн авагчийн нэр (Хятад)', 'text'], ['chinaPhone', 'Утас (Хятад)', 'text'],
            ['ubWarehouseAddress', 'УБ агуулахын хаяг (жолооч авах)', 'text'], ['ubWarehousePhone', 'УБ агуулахын утас', 'text'],
            ['ratePerKg', 'Карго — дэлгүүрээс авах ₮/кг', 'number'], ['minChargeKg', 'Доод тооцох жин, кг', 'number'],
            ['lastMileFeeUB', 'УБ жолоочийн хүргэлт — дэлгүүрээс ₮', 'number'], ['aimagHandoffFee', 'Аймгийн унаанд хүлээлгэх — дэлгүүрээс ₮', 'number'],
            ['transitDays', 'Хятад → УБ хоног (амлалтад нэмэгдэнэ)', 'number'],
            ['topupBankName', 'Цэнэглэх банк', 'text'], ['topupAccount', 'Цэнэглэх дансны дугаар', 'text'], ['topupAccountName', 'Данс эзэмшигч', 'text'],
          ] as [keyof Config, string, string][]).map(([k, label, type]) => (
            <label key={k} className={k === 'chinaAddress' ? 'sm:col-span-2' : ''}>
              <span className="mb-1 block text-xs font-semibold text-[var(--esl-text-muted)]">{label}</span>
              {k === 'chinaAddress' ? (
                <textarea rows={3} value={(cfg[k] as string) ?? ''} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })}
                  className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
              ) : (
                <input type={type} step="any" value={(cfg[k] as string | number | null) ?? ''} onChange={(e) => setCfg({ ...cfg, [k]: type === 'number' ? Number(e.target.value) : e.target.value })}
                  className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
              )}
            </label>
          ))}
          <div className="sm:col-span-2">
            <button type="submit" className={`${btn} bg-[var(--esl-brand)] px-5 py-2.5 text-sm text-white`} disabled={busy}>Хадгалах</button>
            <p className="m-0 mt-2 text-xs text-[var(--esl-text-muted)]">₮/кг тарифт тээвэрлэгчийн бодит зардал дээр eseller-ийн үйлчилгээний ашгийг оруулж тогтооно. Шинэ тариф дараагийн жинлэлтээс үйлчилнэ.</p>
          </div>
        </form>
      )}

      {tab === 'report' && (
        <div className="grid gap-4 sm:grid-cols-3">
          <div className={card}><p className="m-0 text-xs text-[var(--esl-text-muted)]">Дэлгүүрүүдээс суутгасан (карго + хүргэлт)</p><p className="m-0 mt-1 text-2xl font-black text-[var(--esl-text-primary)]">{fmt(data.report.charged)}</p></div>
          <div className={card}><p className="m-0 text-xs text-[var(--esl-text-muted)]">Тээвэрлэгчид төлсөн (бүртгэсэн)</p><p className="m-0 mt-1 text-2xl font-black text-[var(--esl-text-primary)]">{fmt(data.report.carrierCost)}</p></div>
          <div className={card}><p className="m-0 text-xs text-[var(--esl-text-muted)]">Каргоны ашиг (жолоочийн зардал ороогүй)</p><p className={`m-0 mt-1 text-2xl font-black ${data.report.charged - data.report.carrierCost >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{fmt(data.report.charged - data.report.carrierCost)}</p></div>
        </div>
      )}

      {tab === 'wallets' && (
        <div className="space-y-4">
          <form className={`${card} grid gap-3 sm:grid-cols-4`} onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const amount = Number(String(f.get('amount') || '').replace(/[^\d-]/g, ''));
            const note = String(f.get('note') || '');
            if (!amount || !note.trim()) { toast.show('Дүн, шалтгаан бичнэ үү', 'error'); return; }
            if (!window.confirm(`${amount > 0 ? 'Нэмэх' : 'Хасах'}: ${fmt(Math.abs(amount))} — итгэлтэй юу?`)) return;
            act({ action: 'adjust', shopId: String(f.get('shopId')), amount, note }, (d) => `Үлдэгдэл ${fmt(d.balance as number)}`);
            e.currentTarget.reset();
          }}>
            <select name="shopId" required className="rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)]">
              <option value="">Дэлгүүр сонгох</option>
              {(wallets || []).map((w) => <option key={w.shopId} value={w.shopId}>{w.shop?.name || w.shopId} · {fmt(w.balance)}</option>)}
            </select>
            <input name="amount" placeholder="Дүн (хасах бол -5000)" className="rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
            <input name="note" placeholder="Шалтгаан (заавал)" className="rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
            <button type="submit" disabled={busy} className={`${btn} justify-center bg-[var(--esl-brand)] text-sm text-white`}>Данс засах</button>
            <p className="m-0 text-[11px] text-[var(--esl-text-muted)] sm:col-span-4">Засвар бүр шалтгаантай гүйлгээ болж, админы түүхэнд бичигдэнэ. Нэмэх үед данс хүлээж буй ачаа автоматаар хөдөлнө.</p>
          </form>
          <div className={`${card} p-0`}>
            {!wallets ? <div className="flex justify-center py-10"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div> : wallets.length === 0 ? <p className="m-0 p-6 text-center text-sm text-[var(--esl-text-muted)]">Данс алга</p> : (
              <ul className="m-0 list-none divide-y divide-[var(--esl-border)] p-0">
                {wallets.map((w) => (
                  <li key={w.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                    <span className="text-[var(--esl-text-secondary)]">{w.shop?.name || w.shopId} <span className="text-xs text-[var(--esl-text-muted)]">{w.shop?.phone}</span></span>
                    <b className={w.balance < 0 ? 'text-red-600' : 'text-[var(--esl-text-primary)]'}>{fmt(w.balance)}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {detailId && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setDetailId(null)}>
          <aside className="h-full w-full max-w-md overflow-y-auto bg-[var(--esl-bg-card)] p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <p className="m-0 font-mono text-lg font-bold text-[var(--esl-text-primary)]">{detail?.parcel.code || '…'}</p>
              <button type="button" onClick={() => setDetailId(null)} className="cursor-pointer border-none bg-transparent text-[var(--esl-text-muted)]"><X size={20} /></button>
            </div>
            {!detail ? <Loader2 className="animate-spin text-[var(--esl-text-muted)]" /> : (() => {
              const p = detail.parcel;
              const actor = (id: string) => detail.actors.find((a) => a.id === id)?.name || (id === 'system' ? 'Систем' : id.slice(-6));
              const ask = (msg: string) => { const r = window.prompt(msg); return r && r.trim() ? r.trim() : null; };
              return (
                <div className="space-y-5 text-sm">
                  <div className="text-[var(--esl-text-secondary)]">
                    <b className="text-[var(--esl-text-primary)]">{CARGO_LABEL[p.status]}</b> · захиалга #{detail.order?.orderNumber} ({detail.order?.status}) · {p.zone === 'AIMAG' ? 'Аймаг' : 'УБ'}
                    <br />{p.weightKg ? `${p.weightKg} кг` : 'Жинлээгүй'}{p.cargoFee != null ? ` · карго ${fmt(p.cargoFee)}` : ''}{p.lastMileFee != null ? ` · хүргэлт ${fmt(p.lastMileFee)}` : ''}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {OVERRIDABLE.includes(p.status) || p.status === 'HOLD' ? (
                      <select defaultValue="" disabled={busy} onChange={(e) => {
                        const st = e.target.value as CargoStatus; e.target.value = '';
                        if (!st) return; const reason = ask(`${CARGO_LABEL[st]} болгох шалтгаан:`); if (reason) act({ action: 'override', parcelId: p.id, status: st, reason }, () => 'Төлөв засагдлаа');
                      }} className="rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2 py-1.5 text-xs text-[var(--esl-text-primary)]">
                        <option value="">Төлөв засах…</option>
                        {OVERRIDABLE.filter((s) => s !== p.status).map((s) => <option key={s} value={s}>{CARGO_LABEL[s]}</option>)}
                      </select>
                    ) : null}
                    {p.cargoFee != null && !['DELIVERED', 'CANCELLED'].includes(p.status) && (
                      <button type="button" disabled={busy} className={`${btn} bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)]`} onClick={() => {
                        const kg = ask('Зөв жин (кг):'); if (!kg) return; const reason = ask('Засварын шалтгаан:'); if (reason) act({ action: 'reweigh', parcelId: p.id, weightKg: parseFloat(kg.replace(',', '.')), reason }, () => 'Жин засагдаж, зөрүү тооцогдлоо');
                      }}><Scale size={12} /> Жин засах</button>
                    )}
                    {!['DELIVERED', 'CANCELLED'].includes(p.status) && (
                      <button type="button" disabled={busy} className={`${btn} bg-red-600/10 text-red-600`} onClick={() => {
                        const reason = ask('Цуцлах шалтгаан (гэмтсэн, алдагдсан…):'); if (!reason) return;
                        const paid = (p.cargoFee ?? 0) + (p.lastMileFee ?? 0);
                        const refund = paid > 0 ? window.confirm(`Суутгасан ${fmt(paid)}-ийг дэлгүүрт буцаах уу? (Үгүй бол "Cancel")`) : false;
                        act({ action: 'cancel', parcelId: p.id, reason, refund }, () => 'Ачаа цуцлагдлаа');
                      }}>Цуцлах</button>
                    )}
                  </div>
                  <div>
                    <p className="m-0 mb-2 text-xs font-bold uppercase text-[var(--esl-text-muted)]">Түүх</p>
                    <ol className="m-0 list-none space-y-2 border-l-2 border-[var(--esl-border)] p-0 pl-3">
                      {[...p.events].reverse().map((e, i) => (
                        <li key={i} className="text-xs">
                          <b className="text-[var(--esl-text-primary)]">{CARGO_LABEL[e.status as CargoStatus] || e.status}</b>
                          <span className="text-[var(--esl-text-muted)]"> · {new Date(e.at).toLocaleString('mn-MN')} · {actor(e.by)}</span>
                          {e.note && <div className="text-[var(--esl-text-secondary)]">{e.note}</div>}
                        </li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <p className="m-0 mb-2 text-xs font-bold uppercase text-[var(--esl-text-muted)]">Дансны гүйлгээ</p>
                    {detail.txns.length === 0 ? <p className="m-0 text-xs text-[var(--esl-text-muted)]">Алга</p> : (
                      <ul className="m-0 list-none space-y-1 p-0">
                        {detail.txns.map((t) => (
                          <li key={t.id} className="flex justify-between gap-2 text-xs">
                            <span className="text-[var(--esl-text-secondary)]">{t.note}</span>
                            <b className={t.amount >= 0 ? 'text-emerald-600' : 'text-[var(--esl-text-primary)]'}>{t.amount >= 0 ? '+' : ''}{fmt(t.amount)}</b>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })()}
          </aside>
        </div>
      )}
    </div>
  );
}

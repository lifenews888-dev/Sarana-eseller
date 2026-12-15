'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Info, Loader2, Save } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Data = { platformFeePct: number; min: number; max: number; affiliateMaxPct: number; deliveryCommissionPct?: number; deliveryCommissionMax?: number; ubDeliveryFee?: number; lastChange: { at: string; platformFeePct?: number } | null };

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}
const fmt = (n: number) => `${Math.round(n).toLocaleString('mn-MN')}₮`;

/** Платформын шимтгэл — системийн ганц тохиргоо. Энд өөрчлөхөд бүх тооцоонд шууд үйлчилнэ. */
export default function AdminCommissionPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [value, setValue] = useState('');
  const [saving, setSaving] = useState(false);
  const [exTotal, setExTotal] = useState(100000);
  const [exAff, setExAff] = useState(10);

  const load = useCallback(() => {
    fetch('/api/admin/commission', { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((d: Data) => { if (Number.isFinite(d?.platformFeePct)) { setData(d); setValue(String(d.platformFeePct)); } })
      .catch(() => toast.show('Ачаалж чадсангүй', 'error'));
  }, [toast]);
  useEffect(() => { load(); }, [load]);

  const pct = Number(value);
  const valid = data && value.trim() !== '' && Number.isFinite(pct) && pct >= data.min && pct <= data.max;
  const changed = data && valid && pct !== data.platformFeePct;

  const save = async () => {
    if (!data || !valid) return;
    if (!window.confirm(`Платформын шимтгэлийг ${data.platformFeePct}% → ${pct}% болгох уу?\n\nШинэ захиалга бүрт шууд үйлчилнэ. Өмнөх захиалгын дүн өөрчлөгдөхгүй.`)) return;
    setSaving(true);
    const r = await fetch('/api/admin/commission', { method: 'PATCH', headers: headers(), credentials: 'include', body: JSON.stringify({ platformFeePct: pct }) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setSaving(false);
    if (!r?.ok) { toast.show(b?.error || 'Хадгалж чадсангүй', 'error'); return; }
    toast.show(`Шимтгэл ${b.platformFeePct}% боллоо`, 'ok');
    load();
  };

  const feeNow = valid ? pct : data?.platformFeePct ?? 0;
  const platform = Math.round(exTotal * feeNow / 100);
  const aff = Math.round(exTotal * exAff / 100);

  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="m-0 text-2xl font-extrabold text-[var(--esl-text-primary)]">Шимтгэл</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
          eseller-ийн платформын шимтгэлийг зөвхөн энд тохируулна. Өөрчилмөгц төлбөр, дэлгүүрт очих дүн, борлуулагчийн тооцоо, нөхцөл, нийтэд харагдах бүх тоонд шууд үйлчилнэ.
        </p>
      </div>

      <DeliveryCommission data={data} onSaved={load} />

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
        <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Платформын шимтгэл</p>
        <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)]">Захиалгын нийт дүнгээс (хүргэлт орно) суутгана · {data.min}–{data.max}%</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3">
            <input type="number" inputMode="decimal" step="0.1" min={data.min} max={data.max} value={value} onChange={(e) => setValue(e.target.value)}
              className="w-20 border-none bg-transparent py-2.5 text-lg font-extrabold text-[var(--esl-text-primary)] outline-none" />
            <span className="text-lg font-bold text-[var(--esl-text-muted)]">%</span>
          </div>
          <button type="button" onClick={save} disabled={!changed || saving}
            className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[var(--esl-brand)] px-4 text-sm font-bold text-white disabled:opacity-40">
            {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Хадгалах
          </button>
          {!changed && valid && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 size={14} /> Одоо үйлчилж байгаа</span>}
          {!valid && <span className="text-xs font-semibold text-red-600">{data.min}–{data.max}% хооронд оруулна уу</span>}
        </div>
        {data.lastChange && (
          <p className="m-0 mt-2 text-[11px] text-[var(--esl-text-muted)]">Сүүлд өөрчилсөн: {new Date(data.lastChange.at).toLocaleString('mn-MN')}</p>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
        <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Жишээ тооцоо</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <label className="text-xs text-[var(--esl-text-muted)]">Захиалгын дүн (₮)
            <input type="number" value={exTotal} onChange={(e) => setExTotal(Math.max(0, Number(e.target.value) || 0))}
              className="mt-1 w-full rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
          </label>
          <label className="text-xs text-[var(--esl-text-muted)]">Борлуулагчийн шимтгэл (%)
            <input type="number" value={exAff} onChange={(e) => setExAff(Math.min(data.affiliateMaxPct, Math.max(0, Number(e.target.value) || 0)))}
              className="mt-1 w-full rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
          </label>
        </div>
        <div className="mt-3 divide-y divide-[var(--esl-border)] rounded-xl border border-[var(--esl-border)] text-sm">
          {[
            ['Худалдан авагч төлнө', fmt(exTotal), ''],
            [`eseller (${feeNow}%)`, fmt(platform), ''],
            [`Борлуулагч (${exAff}%)`, fmt(aff), 'холбоосоор ирсэн бол'],
            ['Дэлгүүрт очно', fmt(Math.max(0, exTotal - platform - aff)), ''],
          ].map(([k, v, n]) => (
            <div key={k} className="flex items-center justify-between px-3 py-2">
              <span className="text-[var(--esl-text-secondary)]">{k}{n && <span className="ml-1 text-[11px] text-[var(--esl-text-muted)]">· {n}</span>}</span>
              <b className="text-[var(--esl-text-primary)]">{v}</b>
            </div>
          ))}
        </div>
      </section>

      <section className="flex gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-4 text-sm text-[var(--esl-text-secondary)]">
        <Info size={18} className="mt-0.5 shrink-0 text-[#2563EB]" />
        <div className="space-y-1.5">
          <p className="m-0"><b>Борлуулагчийн шимтгэлийг</b> дэлгүүр бараа бүр дээрээ 0–{data.affiliateMaxPct}% хооронд өөрөө тогтооно. Дэлгүүрийн орлогоос гарна, худалдан авагчийн үнэ нэмэгдэхгүй.</p>
          <p className="m-0"><b>Өмнөх захиалгууд</b> үүсэх үеийнхээ шимтгэлээр хэвээр үлдэнэ — шинэ хувь зөвхөн шинэ захиалгад.</p>
          <p className="m-0">Багц (Үнэгүй, Стандарт г.м) нь барааны тоо, боломжоор ялгаатай — шимтгэл бүх дэлгүүрт ижил.</p>
        </div>
      </section>
    </div>
  );
}

/** Хүргэлтийн шимтгэл — жолоочийн хүргэлтийн төлбөрөөс платформд (UBCab ≈ 10%) */
function DeliveryCommission({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const toast = useToast();
  const [v, setV] = useState(String(data.deliveryCommissionPct ?? 10));
  const [saving, setSaving] = useState(false);
  const max = data.deliveryCommissionMax ?? 50;
  const n = Number(v);
  const ok = v.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= max;
  const changed = ok && n !== data.deliveryCommissionPct;
  const fee = data.ubDeliveryFee ?? 6000;
  const save = async () => {
    if (!changed) return;
    if (!window.confirm(`Хүргэлтийн шимтгэлийг ${data.deliveryCommissionPct}% → ${n}% болгох уу? Цаашдын хүргэлтэд үйлчилнэ.`)) return;
    setSaving(true);
    const r = await fetch('/api/admin/commission', { method: 'PATCH', headers: headers(), credentials: 'include', body: JSON.stringify({ deliveryCommissionPct: n }) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setSaving(false);
    if (!r?.ok) { toast.show(b?.error || 'Хадгалж чадсангүй', 'error'); return; }
    toast.show(`Хүргэлтийн шимтгэл ${b.deliveryCommissionPct}% боллоо`, 'ok');
    onSaved();
  };
  return (
    <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
      <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Хүргэлтийн шимтгэл (жолоочоос)</p>
      <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)]">
        Платформын жолооч хүргэсэн захиалгын хүргэлтийн төлбөр жолоочид очно, платформ энэ хувийг авна. Жишээ: УБ {fmt(fee)} → жолоочид {fmt(fee - Math.round(fee * (ok ? n : 0) / 100))}.
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div className="flex items-center rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3">
          <input type="number" inputMode="decimal" step="1" min={0} max={max} value={v} onChange={(e) => setV(e.target.value)}
            className="w-20 border-none bg-transparent py-2.5 text-lg font-extrabold text-[var(--esl-text-primary)] outline-none" />
          <span className="text-lg font-bold text-[var(--esl-text-muted)]">%</span>
        </div>
        <button type="button" onClick={save} disabled={!changed || saving}
          className="inline-flex h-11 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[var(--esl-brand)] px-4 text-sm font-bold text-white disabled:opacity-40">
          {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />} Хадгалах
        </button>
        {!changed && ok && <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600"><CheckCircle2 size={14} /> Одоо үйлчилж байгаа</span>}
      </div>
    </section>
  );
}

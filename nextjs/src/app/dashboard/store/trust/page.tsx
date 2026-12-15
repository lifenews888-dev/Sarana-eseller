'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, Loader2, ShieldCheck, Truck } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import ImageUpload from '@/components/shared/ImageUpload';

type Item = { key: string; label: string; ok: boolean; hint: string };
type Data = {
  ok: boolean;
  items: Item[];
  deliveryDaysUB: number | null;
  deliveryDaysAimag: number | null;
  registrationNumber: string;
  registrationDocUrl: string;
  locationStatus: string;
  reliability: { orders: number; onTimePct: number | null; lateCancelled: number; cancelledPct: number | null };
  openProducts: number;
};

const EARN = '#16a34a';
const inputCls = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-page)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#16a34a]';

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Дэлгүүрийн итгэлийн шаардлага: хангасан үед л бараа нь борлуулагчдад нээгдэж, "Зараад ол"-д гарна */
export default function StoreTrustPage() {
  const toast = useToast();
  const [data, setData] = useState<Data | null>(null);
  const [form, setForm] = useState({ deliveryDaysUB: '', deliveryDaysAimag: '', registrationNumber: '', registrationDocUrl: '' });
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/store/trust', { headers: headers(), credentials: 'include' }).catch(() => null);
    const b = await res?.json().catch(() => null);
    if (b?.success) {
      setData(b.data);
      setForm({
        deliveryDaysUB: b.data.deliveryDaysUB ? String(b.data.deliveryDaysUB) : '',
        deliveryDaysAimag: b.data.deliveryDaysAimag ? String(b.data.deliveryDaysAimag) : '',
        registrationNumber: b.data.registrationNumber || '',
        registrationDocUrl: b.data.registrationDocUrl || '',
      });
    } else {
      toast.show(b?.error || 'Ачаалж чадсангүй', 'error');
    }
  }, [toast]);

  useEffect(() => {
    let alive = true;
    (async () => { if (alive) await load(); })();
    return () => { alive = false; };
  }, [load]);

  async function save() {
    setSaving(true);
    const res = await fetch('/api/store/trust', { method: 'PUT', headers: headers(), credentials: 'include', body: JSON.stringify(form) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setSaving(false);
    if (b?.success) {
      toast.show('Хадгалагдлаа', 'ok');
      load();
    } else {
      toast.show(b?.error || 'Хадгалж чадсангүй', 'error');
    }
  }

  if (!data) {
    return <div className="flex min-h-[50vh] items-center justify-center"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;
  }
  const done = data.items.filter((i) => i.ok).length;
  const r = data.reliability;

  return (
    <div className="mx-auto max-w-3xl space-y-5 p-4 sm:p-6">
      <div className="rounded-2xl border p-5" style={{ borderColor: data.ok ? `${EARN}66` : 'var(--esl-border)', background: data.ok ? `${EARN}10` : 'var(--esl-bg-card)' }}>
        <h1 className="m-0 flex items-center gap-2 text-2xl font-black text-[var(--esl-text-primary)]"><ShieldCheck style={{ color: EARN }} /> Итгэлийн шаардлага</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
          {data.ok
            ? `Бүх шаардлагыг хангасан. Таны ${data.openProducts} бараа борлуулагчдад нээлттэй, "Зараад ол" жагсаалтад гарч байна.`
            : `${done}/${data.items.length} хангасан. Бүгдийг хангасны дараа бараа тань борлуулагчдад нээгдэж, Монголын өнцөг булан бүрийн борлуулагчид зарж эхэлнэ.`}
        </p>
      </div>

      <ul className="m-0 list-none divide-y divide-[var(--esl-border)] rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-0">
        {data.items.map((i) => (
          <li key={i.key} className="flex items-start gap-3 px-4 py-3.5">
            {i.ok ? <CheckCircle2 size={20} className="mt-0.5 shrink-0" style={{ color: EARN }} /> : <Circle size={20} className="mt-0.5 shrink-0 text-[var(--esl-text-muted)]" />}
            <div>
              <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{i.label}</p>
              <p className="m-0 text-xs text-[var(--esl-text-muted)]">{i.ok ? 'Хангасан' : i.hint}</p>
            </div>
          </li>
        ))}
      </ul>

      <section className="space-y-4 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
        <div>
          <h2 className="m-0 flex items-center gap-2 text-base font-extrabold text-[var(--esl-text-primary)]"><Truck size={18} /> Хүргэлтийн амлалт</h2>
          <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
            Барааны хуудсанд &quot;N хоногт хүргэнэ&quot; гэж харагдана. Төлбөр орсноос хойш энэ хугацаанд хүргээгүй бол худалдан авагч цуцалж, мөнгөө дундын данснаас буцааж авна.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-semibold text-[var(--esl-text-secondary)]">Улаанбаатарт (хоног)
              <input type="number" min={1} max={30} value={form.deliveryDaysUB} onChange={(e) => setForm((f) => ({ ...f, deliveryDaysUB: e.target.value }))} className={`${inputCls} mt-1`} placeholder="2" />
            </label>
            <label className="text-xs font-semibold text-[var(--esl-text-secondary)]">Орон нутагт (хоног)
              <input type="number" min={1} max={60} value={form.deliveryDaysAimag} onChange={(e) => setForm((f) => ({ ...f, deliveryDaysAimag: e.target.value }))} className={`${inputCls} mt-1`} placeholder="5" />
            </label>
          </div>
        </div>

        <div>
          <h2 className="m-0 text-base font-extrabold text-[var(--esl-text-primary)]">Регистр, гэрчилгээ</h2>
          <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">Компани бол 7 оронтой регистр + улсын бүртгэлийн гэрчилгээ, иргэн бол үнэмлэхний регистр + зураг. Зөвхөн админд харагдана.</p>
          <input value={form.registrationNumber} onChange={(e) => setForm((f) => ({ ...f, registrationNumber: e.target.value }))} className={`${inputCls} mt-3 uppercase`} placeholder="1234567 эсвэл УБ99112233" />
          <div className="mt-3">
            <ImageUpload
              value={form.registrationDocUrl || undefined}
              onUpload={(url) => setForm((f) => ({ ...f, registrationDocUrl: url }))}
              onRemove={() => setForm((f) => ({ ...f, registrationDocUrl: '' }))}
              label="Гэрчилгээ / үнэмлэхний зураг"
            />
          </div>
        </div>

        <button type="button" onClick={save} disabled={saving} className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none text-sm font-bold text-white disabled:opacity-60" style={{ background: EARN }}>
          {saving && <Loader2 size={15} className="animate-spin" />} Хадгалах
        </button>
      </section>

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
        <h2 className="m-0 text-base font-extrabold text-[var(--esl-text-primary)]">Таны найдвартай байдал</h2>
        <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">Сүүлийн 180 хоногийн бодит захиалгаас. Барааны хуудсанд худалдан авагчдад ил харагдана.</p>
        {r.onTimePct === null ? (
          <p className="m-0 mt-3 text-sm text-[var(--esl-text-secondary)]">Хугацаа амласан, дууссан захиалга {r.orders} байна — 5 хүрмэгц үнэлгээ гарна.</p>
        ) : (
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {[
              { v: `${r.onTimePct}%`, l: 'Хугацаандаа хүргэсэн' },
              { v: `${r.cancelledPct}%`, l: 'Цуцлагдсан' },
              { v: String(r.lateCancelled), l: 'Хоцорч буцаагдсан' },
            ].map((s) => (
              <div key={s.l} className="rounded-xl border border-[var(--esl-border)] p-3">
                <p className="m-0 text-xl font-black text-[var(--esl-text-primary)]">{s.v}</p>
                <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">{s.l}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <p className="text-center text-xs text-[var(--esl-text-muted)]">
        Бараа тус бүрийн шимтгэлийг <Link href="/dashboard/store/products" className="font-semibold no-underline" style={{ color: EARN }}>Бараа</Link> хэсгээс тохируулна.
      </p>
    </div>
  );
}

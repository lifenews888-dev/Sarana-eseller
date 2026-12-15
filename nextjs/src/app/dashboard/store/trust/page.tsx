'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, Loader2, LocateFixed, MapPin, ShieldCheck, Truck } from 'lucide-react';
import { UB_DISTRICTS, AIMAGS } from '@/lib/delivery-zones-data';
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
  location: { district: string; khoroo: string; address: string; note: string; lat: number | null; lng: number | null; photoUrl: string; missing: string[] };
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

      <LocationSection data={data} onSaved={load} />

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

const LOC_STATUS: Record<string, { label: string; cls: string }> = {
  verified: { label: 'Баталгаажсан', cls: 'text-emerald-600' },
  pending: { label: 'Админ шалгахыг хүлээж байна', cls: 'text-amber-600' },
  rejected: { label: 'Татгалзсан — засаад дахин хадгална уу', cls: 'text-red-600' },
};

/** Байршил: админ юуг үндэслэж батлах вэ — хаяг, газрын зураг дээрх цэг, гадна талын зураг */
function LocationSection({ data, onSaved }: { data: Data; onSaved: () => void }) {
  const toast = useToast();
  const L = data.location;
  const [f, setF] = useState({ district: L.district, khoroo: L.khoroo, address: L.address, note: L.note, photoUrl: L.photoUrl });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(L.lat != null && L.lng != null ? { lat: L.lat, lng: L.lng } : null);
  const [mapLink, setMapLink] = useState('');
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const st = LOC_STATUS[data.locationStatus] || LOC_STATUS.pending;

  const locate = () => {
    if (!navigator.geolocation) { toast.show('Таны төхөөрөмж байршил тодорхойлохгүй байна — газрын зургийн холбоос хуулна уу', 'error'); return; }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (p) => { setPin({ lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) }); setMapLink(''); setLocating(false); },
      () => { toast.show('Байршил авч чадсангүй — зөвшөөрөл өгнө үү эсвэл газрын зургийн холбоос хуулна уу', 'error'); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  const save = async () => {
    setSaving(true);
    const location: Record<string, unknown> = { ...f };
    if (mapLink.trim()) location.mapLink = mapLink.trim();
    else if (pin) { location.lat = pin.lat; location.lng = pin.lng; }
    const res = await fetch('/api/store/trust', { method: 'PUT', headers: headers(), credentials: 'include', body: JSON.stringify({ location }) }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setSaving(false);
    if (b?.success) { toast.show('Байршил хадгалагдлаа — админ шалгана', 'ok'); setMapLink(''); onSaved(); }
    else toast.show(b?.error || 'Хадгалж чадсангүй', 'error');
  };

  const mapsHref = pin ? `https://www.google.com/maps?q=${pin.lat},${pin.lng}` : null;

  return (
    <section className="space-y-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
      <div>
        <h2 className="m-0 flex items-center gap-2 text-base font-extrabold text-[var(--esl-text-primary)]"><MapPin size={18} /> Байршил</h2>
        <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
          Худалдан авагч, жолооч таныг бодит газраас бараагаа илгээдэг гэдэгт итгэхийн тулд. Админ таны хаяг, газрын зураг дээрх цэг, гадна талын зургийг тулгаж батална.
          Төлөв: <b className={st.cls}>{st.label}</b>
        </p>
        {L.missing.length > 0 && <p className="m-0 mt-1 text-xs text-amber-600">Дутуу: {L.missing.join(', ')}</p>}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <select value={f.district} onChange={(e) => setF((x) => ({ ...x, district: e.target.value }))} className={inputCls}>
          <option value="">Дүүрэг / аймаг сонгох</option>
          <optgroup label="Улаанбаатар">{UB_DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}</optgroup>
          <optgroup label="Аймаг">{AIMAGS.map((a) => <option key={a.name} value={a.name}>{a.name}</option>)}</optgroup>
        </select>
        <input value={f.khoroo} onChange={(e) => setF((x) => ({ ...x, khoroo: e.target.value }))} placeholder="Хороо / сум" className={inputCls} />
        <input value={f.address} onChange={(e) => setF((x) => ({ ...x, address: e.target.value }))} placeholder="Гудамж, байр, тоот, давхар" className={`${inputCls} sm:col-span-2`} />
        <input value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} placeholder="Ойролцоох тэмдэг (жишээ: Номин супермаркетын баруун талд)" className={`${inputCls} sm:col-span-2`} />
      </div>
      <div className="rounded-xl border border-[var(--esl-border)] p-3">
        <p className="m-0 text-xs font-semibold text-[var(--esl-text-secondary)]">Газрын зураг дээрх цэг</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="button" onClick={locate} disabled={locating}
            className="inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border-none px-3 text-sm font-bold text-white disabled:opacity-60" style={{ background: EARN }}>
            {locating ? <Loader2 size={15} className="animate-spin" /> : <LocateFixed size={15} />} Одоо дэлгүүр дээрээ байна — байршил авах
          </button>
          {mapsHref && <a href={mapsHref} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-blue-500 no-underline">Газрын зураг дээр шалгах ({pin!.lat}, {pin!.lng})</a>}
        </div>
        <input value={mapLink} onChange={(e) => setMapLink(e.target.value)} placeholder="Эсвэл Google Maps-ийн холбоосыг хуулж тавина" className={`${inputCls} mt-2`} />
      </div>
      <div>
        <p className="m-0 mb-1 text-xs font-semibold text-[var(--esl-text-secondary)]">Дэлгүүр / агуулахын гадна талын зураг — хаяг, самбар, орц харагдахаар</p>
        <ImageUpload value={f.photoUrl || undefined} onUpload={(url) => setF((x) => ({ ...x, photoUrl: url }))} onRemove={() => setF((x) => ({ ...x, photoUrl: '' }))} label="Гадна талын зураг" />
      </div>
      <button type="button" onClick={save} disabled={saving} className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none text-sm font-bold text-white disabled:opacity-60" style={{ background: EARN }}>
        {saving && <Loader2 size={15} className="animate-spin" />} Байршил хадгалах
      </button>
    </section>
  );
}

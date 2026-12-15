'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Loader2, PauseCircle, ShieldCheck, Truck, Wallet, XCircle } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';
import PhoneSmsVerify from '@/components/auth/PhoneSmsVerify';
import { useAuth } from '@/lib/auth';

const RED = '#E8242C';

const VEHICLES: { id: string; label: string }[] = [
  { id: 'car', label: 'Суудлын машин' },
  { id: 'motorbike', label: 'Мотоцикл' },
  { id: 'bicycle', label: 'Унадаг дугуй' },
  { id: 'foot', label: 'Явганаар' },
];
const NEEDS_LICENSE = new Set(['car', 'motorbike']);

const STEPS = [
  { icon: ShieldCheck, title: 'Өргөдөл бөглөнө', desc: 'Утсаа баталгаажуулж, овог нэр, регистр, тээврийн хэрэгсэл, жолооны үнэмлэхээ оруулна. Админ хянаж батална.' },
  { icon: Truck, title: 'Захиалга авна', desc: 'Дэлгүүр бэлэн болгосон захиалгыг аваад хүргэнэ. Худалдан авагчийн утас, хаяг захиалгыг авсны дараа л харагдана.' },
  { icon: Wallet, title: 'Хүргэлтийн хөлс авна', desc: 'Хүргэсэн захиалга бүр таны түүхэнд бүртгэгдэнэ.' },
];

type AppState = {
  status: 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';
  canApply: boolean;
  role: string;
  phone: string | null;
  phoneVerified: boolean;
  phoneVerifyEnabled: boolean;
  legalName: string;
  registerMasked: string;
  vehicleType: string;
  plateNumber: string;
  area: string;
  note: string | null;
};

function authHeaders(json = false): HeadersInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

const input = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]';
const label = 'm-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]';

/** Жолооч болох — шалгагдсан хүн л худалдан авагчийн утас, хаягийг харж, захиалга авна */
export default function BecomeDriverPage() {
  const { user, isLoggedIn, login } = useAuth();
  const [app, setApp] = useState<AppState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [phone, setPhone] = useState('');
  const [agree, setAgree] = useState(false);
  const [form, setForm] = useState({ legalName: '', registerNumber: '', vehicleType: '', licenseNumber: '', plateNumber: '', area: '' });

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/driver/apply', { headers: authHeaders(), credentials: 'include' });
      const b = await res.json().catch(() => null);
      if (res.ok && b?.data) {
        setApp(b.data);
        setPhone((p) => p || b.data.phone || '');
        setForm((f) => ({
          ...f,
          legalName: f.legalName || b.data.legalName || '',
          vehicleType: f.vehicleType || b.data.vehicleType || '',
          plateNumber: f.plateNumber || b.data.plateNumber || '',
          area: f.area || b.data.area || '',
        }));
      }
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!isLoggedIn) return;
    let alive = true;
    (async () => { if (alive) await load(); })();
    return () => { alive = false; };
  }, [isLoggedIn, load]);

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/driver/apply', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ ...form, agreeRules: agree }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(b?.error || 'Илгээхэд алдаа гарлаа');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Илгээхэд алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  }

  async function activate() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/driver/apply', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ activate: true }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok || !b?.data?.token) throw new Error(b?.error || 'Алдаа гарлаа');
      if (user) login(b.data.token, { ...user, role: b.data.role });
      window.location.assign('/dashboard/delivery');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const phoneOk = Boolean(app?.phoneVerified || (app && !app.phoneVerifyEnabled));
  const needsLicense = NEEDS_LICENSE.has(form.vehicleType);
  const canSubmit = agree && phoneOk && form.legalName.trim() && form.registerNumber.trim() && form.vehicleType
    && (!needsLicense || (form.licenseNumber.trim() && form.plateNumber.trim()));

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <Navbar />
      <main className="mx-auto max-w-[960px] px-4 pb-24 pt-10">
        <section className="text-center">
          <span className="inline-block rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: RED }}>Жолооч</span>
          <h1 className="mt-3 text-3xl font-black text-[var(--esl-text-primary)] md:text-4xl">eseller-ийн захиалга хүргэ</h1>
          <p className="mx-auto mt-3 max-w-xl text-sm text-[var(--esl-text-secondary)]">
            Худалдан авагчдын утас, гэрийн хаягийг хамгаалахын тулд жолооч бүр бодит хүн гэдгээ баталгаажуулж, админаар батлагдана.
          </p>
        </section>

        <section className="mx-auto mt-8 max-w-[560px] rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
          {!isLoggedIn ? (
            <div className="text-center">
              <p className="m-0 text-sm text-[var(--esl-text-secondary)]">Өргөдөл өгөхийн тулд эхлээд бүртгүүлж нэвтэрнэ үү.</p>
              <div className="mt-4 flex justify-center gap-2">
                <Link href="/login?redirect=%2Fbecome-driver#register" className="inline-flex h-11 items-center rounded-xl px-5 text-sm font-bold text-white no-underline" style={{ background: RED }}>Бүртгүүлэх</Link>
                <Link href="/login?redirect=%2Fbecome-driver" className="inline-flex h-11 items-center rounded-xl border border-[var(--esl-border)] px-5 text-sm font-bold text-[var(--esl-text-primary)] no-underline">Нэвтрэх</Link>
              </div>
            </div>
          ) : !loaded || !app ? (
            <div className="flex h-24 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 className="animate-spin" /></div>
          ) : app.status === 'approved' ? (
            <div className="text-center">
              <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
              <p className="m-0 mt-2 text-lg font-black text-[var(--esl-text-primary)]">Та баталгаажсан жолооч</p>
              <button type="button" onClick={activate} disabled={busy} className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none px-6 text-sm font-bold text-white disabled:opacity-60" style={{ background: RED }}>
                {busy && <Loader2 size={15} className="animate-spin" />} Жолоочийн самбар руу
              </button>
              {error && <p className="m-0 mt-2 text-sm text-red-500">{error}</p>}
            </div>
          ) : app.status === 'pending' ? (
            <div className="text-center">
              <Clock size={44} className="mx-auto text-amber-500" />
              <p className="m-0 mt-2 text-lg font-black text-[var(--esl-text-primary)]">Өргөдөл хянагдаж байна</p>
              <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">{app.legalName} · {app.registerMasked}{app.plateNumber ? ` · ${app.plateNumber}` : ''}</p>
              <p className="m-0 mt-2 text-sm text-[var(--esl-text-muted)]">Админ батлахад танд мэдэгдэл ирнэ.</p>
            </div>
          ) : app.status === 'suspended' ? (
            <div className="text-center">
              <PauseCircle size={44} className="mx-auto text-amber-500" />
              <p className="m-0 mt-2 text-lg font-black text-[var(--esl-text-primary)]">Жолоочийн эрх түр зогссон</p>
              {app.note && <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">Шалтгаан: {app.note}</p>}
              <p className="m-0 mt-2 text-sm text-[var(--esl-text-muted)]">Админтай холбогдоно уу.</p>
            </div>
          ) : !app.canApply ? (
            <p className="m-0 text-center text-sm text-[var(--esl-text-secondary)]">
              Дэлгүүрийн бүртгэлээр жолооч болох боломжгүй. Жолоочоор ажиллах бол тусдаа бүртгэл үүсгэнэ үү.
            </p>
          ) : (
            <div className="space-y-4">
              {app.status === 'rejected' && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-[var(--esl-text-primary)]">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
                  <span>Өмнөх өргөдөл буцаагдсан: <b>{app.note}</b>. Засаад дахин илгээнэ үү.</span>
                </div>
              )}

              <div>
                <p className={label}>1. Утасны дугаар</p>
                {phoneOk ? (
                  <p className="m-0 flex items-center gap-1.5 text-sm font-semibold text-emerald-600"><ShieldCheck size={16} /> {app.phone || 'Баталгаажсан'} — баталгаажсан</p>
                ) : verifying ? (
                  <PhoneSmsVerify
                    phone={phone}
                    purpose="link"
                    onCancel={() => setVerifying(false)}
                    onVerified={async (id) => {
                      const res = await fetch('/api/verify/complete', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ id }) });
                      const b = await res.json().catch(() => ({}));
                      setVerifying(false);
                      if (res.ok) await load();
                      else setError(b?.error || 'Утас холбоход алдаа гарлаа');
                    }}
                  />
                ) : (
                  <div className="flex gap-2">
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="9911 2233" inputMode="tel" className={input} />
                    <button type="button" disabled={!phone.trim()} onClick={() => setVerifying(true)} className="shrink-0 cursor-pointer rounded-xl border-none px-4 text-xs font-bold text-white disabled:opacity-50" style={{ background: RED }}>
                      Баталгаажуулах
                    </button>
                  </div>
                )}
              </div>

              <div className={phoneOk ? 'space-y-4' : 'pointer-events-none space-y-4 opacity-50'}>
                <div>
                  <p className={label}>2. Хувийн мэдээлэл</p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input value={form.legalName} onChange={set('legalName')} placeholder="Овог нэр (кириллээр)" className={input} />
                    <input value={form.registerNumber} onChange={set('registerNumber')} placeholder="Регистр: УБ99112233" className={input} />
                  </div>
                </div>

                <div>
                  <p className={label}>3. Тээврийн хэрэгсэл</p>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {VEHICLES.map((v) => (
                      <button key={v.id} type="button" onClick={() => setForm((f) => ({ ...f, vehicleType: v.id }))}
                        className={`cursor-pointer rounded-xl border px-2 py-2.5 text-xs font-bold ${form.vehicleType === v.id ? 'border-transparent text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}
                        style={form.vehicleType === v.id ? { background: RED } : undefined}>
                        {v.label}
                      </button>
                    ))}
                  </div>
                  {needsLicense && (
                    <div className="mt-2 grid gap-2 sm:grid-cols-2">
                      <input value={form.licenseNumber} onChange={set('licenseNumber')} placeholder="Жолооны үнэмлэхийн дугаар" className={input} />
                      <input value={form.plateNumber} onChange={set('plateNumber')} placeholder="Улсын дугаар: 1234УБА" className={input} />
                    </div>
                  )}
                  <input value={form.area} onChange={set('area')} placeholder="Ажиллах дүүрэг (заавал биш)" className={`${input} mt-2`} />
                </div>

                <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">Мэдээлэл зөвхөн таныг баталгаажуулахад ашиглагдана. Регистр, үнэмлэх бусдад харагдахгүй.</p>

                <label className="flex items-start gap-2 text-sm text-[var(--esl-text-secondary)]">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
                  <span>Худалдан авагчийн утас, хаягийг зөвхөн хүргэлтэд ашиглана, бусдад дамжуулахгүй. Хүргээгүй захиалгыг «Хүргэсэн» гэж тэмдэглэхгүй гэдгээ зөвшөөрч байна.</span>
                </label>

                {error && <p className="m-0 text-sm text-red-500">{error}</p>}
                <button type="button" onClick={submit} disabled={!canSubmit || busy}
                  className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none text-sm font-bold text-white disabled:opacity-50" style={{ background: RED }}>
                  {busy && <Loader2 size={15} className="animate-spin" />} Өргөдөл илгээх
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: RED }}><s.icon className="h-5 w-5" /></span>
                <span className="text-xs font-bold text-[var(--esl-text-muted)]">Алхам {i + 1}</span>
              </div>
              <h2 className="mt-3 text-base font-extrabold text-[var(--esl-text-primary)]">{s.title}</h2>
              <p className="mt-1 text-sm text-[var(--esl-text-secondary)]">{s.desc}</p>
            </div>
          ))}
        </section>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}

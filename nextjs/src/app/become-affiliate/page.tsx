'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Loader2, Share2, ShieldCheck, ShoppingBag, Wallet, XCircle } from 'lucide-react';
import Navbar from '@/components/shared/Navbar';
import Footer from '@/components/shared/Footer';
import MobileNav from '@/components/shared/MobileNav';
import PhoneSmsVerify from '@/components/auth/PhoneSmsVerify';
import { useAuth } from '@/lib/auth';
import { MN_BANKS } from '@/lib/shop-payment';

const EARN = '#16a34a';

const STEPS = [
  { icon: ShieldCheck, title: 'Өргөдөл бөглөнө', desc: 'Утсаа баталгаажуулж, овог нэр, регистр, шимтгэл авах дансаа оруулна. Админ хянаж батална.' },
  { icon: Share2, title: 'Холбоосоо хуваалцана', desc: 'Барааны хуудаснаас өөрийн холбоосыг аваад Facebook, чатаар тараана. Холбоос 30 хоног хүчинтэй.' },
  { icon: Wallet, title: 'Шимтгэл авна', desc: 'Таны холбоосоор орсон хүн төлбөрөө төлж, бараа хүргэгдмэгц дэлгүүр таны дансанд шилжүүлнэ.' },
];

type AppState = {
  status: 'none' | 'pending' | 'approved' | 'rejected';
  phone: string | null;
  phoneVerified: boolean;
  phoneVerifyEnabled: boolean;
  legalName: string;
  storeName: string;
  registerMasked: string;
  bankName: string;
  accountHolder: string;
  accountMasked: string;
  note: string | null;
};

function authHeaders(json = false): HeadersInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

const input = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#16a34a]';

export default function BecomeAffiliatePage() {
  const { user, isLoggedIn, login } = useAuth();
  const [app, setApp] = useState<AppState | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [phone, setPhone] = useState('');
  const [agree, setAgree] = useState(false);
  const [form, setForm] = useState({ storeName: '', legalName: '', registerNumber: '', bankName: '', accountNumber: '', accountHolder: '' });

  // ?next=/product/… — батлагдсаны дараа тэр бараа руу буцна
  const nextPath = () => {
    const n = new URLSearchParams(window.location.search).get('next') || '';
    return /^\/[a-z0-9/_-]*$/i.test(n) ? n : '';
  };
  const goLogin = (hash = '') => {
    window.location.assign(`/login?redirect=${encodeURIComponent(`/become-affiliate${window.location.search}${hash}`)}`);
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/affiliate/join', { headers: authHeaders(), credentials: 'include' });
      const b = await res.json().catch(() => null);
      if (res.ok && b?.data) {
        setApp(b.data);
        setPhone((p) => p || b.data.phone || '');
        setForm((f) => ({
          ...f,
          storeName: f.storeName || b.data.storeName || '',
          legalName: f.legalName || b.data.legalName || '',
          bankName: f.bankName || b.data.bankName || '',
          accountHolder: f.accountHolder || b.data.accountHolder || '',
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
      const res = await fetch('/api/affiliate/join', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ ...form, agreeRules: agree }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(b?.error || 'Илгээхэд алдаа гарлаа');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Илгээхэд алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  }

  // Батлагдсан → борлуулагчийн эрхтэй токен авч, самбар / бараа руу
  async function activate() {
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/affiliate/join', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: '{}' });
      const b = await res.json().catch(() => ({}));
      if (!res.ok || !b?.data?.token) throw new Error(b?.error || 'Алдаа гарлаа');
      if (user) login(b.data.token, { ...user, role: b.data.role });
      window.location.assign(nextPath() || '/dashboard/affiliate');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
      setBusy(false);
    }
  }

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const phoneOk = Boolean(app?.phoneVerified || (app && !app.phoneVerifyEnabled));
  const storeOk = /^[a-z][a-z0-9-]{2,29}$/.test(form.storeName) && !form.storeName.endsWith('-');
  const canSubmit = agree && phoneOk && storeOk && form.legalName.trim() && form.registerNumber.trim() && form.bankName && form.accountNumber.trim() && form.accountHolder.trim();

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <Navbar />
      <main className="mx-auto max-w-[960px] px-4 pb-20 pt-10">
        <section className="text-center">
          <span className="inline-block rounded-full px-3 py-1 text-xs font-bold text-white" style={{ background: EARN }}>Борлуулагч</span>
          <h1 className="mt-4 text-[clamp(26px,4vw,40px)] font-black tracking-tight text-[var(--esl-text-primary)]">Бараа хуваалцаад шимтгэл ол</h1>
          <p className="mx-auto mt-3 max-w-[600px] text-[15px] text-[var(--esl-text-secondary)]">
            Дэлгүүр нээх шаардлагагүй. Худалдан авагчид, дэлгүүрүүдэд итгэл төрүүлэхийн тулд борлуулагч бүр бодит хүн гэдгээ баталгаажуулж, админаар батлагдана.
          </p>
          <Link href="/earn" className="mt-2 inline-block text-sm font-semibold no-underline" style={{ color: EARN }}>Шимтгэл, мөнгө хэрхэн орохыг харах →</Link>
        </section>

        {/* Өргөдөл */}
        <section className="mx-auto mt-8 max-w-[560px] rounded-3xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
          {!isLoggedIn ? (
            <div className="text-center">
              <p className="m-0 text-sm text-[var(--esl-text-secondary)]">Өргөдөл өгөхийн тулд эхлээд бүртгүүлж нэвтэрнэ үү.</p>
              <div className="mt-4 flex justify-center gap-2">
                <button type="button" onClick={() => goLogin('#register')} className="h-11 cursor-pointer rounded-xl border-none px-5 text-sm font-bold text-white" style={{ background: EARN }}>Бүртгүүлэх — үнэгүй</button>
                <button type="button" onClick={() => goLogin()} className="h-11 cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-5 text-sm font-bold text-[var(--esl-text-primary)]">Нэвтрэх</button>
              </div>
            </div>
          ) : !loaded || !app ? (
            <div className="flex h-24 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 className="animate-spin" /></div>
          ) : app.status === 'approved' ? (
            <div className="text-center">
              <CheckCircle2 size={44} className="mx-auto" style={{ color: EARN }} />
              <p className="m-0 mt-2 text-lg font-black text-[var(--esl-text-primary)]">Та баталгаажсан борлуулагч</p>
              <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">Бараа бүрийн хуудаснаас өөрийн холбоосоо аваад зарж эхлээрэй.</p>
              <button type="button" onClick={activate} disabled={busy} className="mt-4 inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none px-6 text-sm font-bold text-white disabled:opacity-60" style={{ background: EARN }}>
                {busy && <Loader2 size={15} className="animate-spin" />} {nextPath() ? 'Бараа руу буцах' : 'Борлуулагчийн самбар руу'}
              </button>
            </div>
          ) : app.status === 'pending' ? (
            <div className="text-center">
              <Clock size={44} className="mx-auto text-amber-500" />
              <p className="m-0 mt-2 text-lg font-black text-[var(--esl-text-primary)]">Өргөдөл хянагдаж байна</p>
              <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
                {app.legalName} · {app.registerMasked} · {app.bankName} {app.accountMasked}
              </p>
              <p className="m-0 mt-2 text-sm text-[var(--esl-text-muted)]">Админ батлахад танд мэдэгдэл ирнэ.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {app.status === 'rejected' && (
                <div className="flex items-start gap-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-sm text-[var(--esl-text-primary)]">
                  <XCircle size={18} className="mt-0.5 shrink-0 text-red-500" />
                  <span>Өмнөх өргөдөл буцаагдсан: <b>{app.note}</b>. Засаад дахин илгээнэ үү.</span>
                </div>
              )}

              <div>
                <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">1. Утасны дугаар</p>
                {phoneOk ? (
                  <p className="m-0 flex items-center gap-1.5 text-sm font-semibold" style={{ color: EARN }}>
                    <ShieldCheck size={16} /> {app.phone || 'Баталгаажсан'} — баталгаажсан
                  </p>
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
                    <button type="button" disabled={!phone.trim()} onClick={() => setVerifying(true)} className="shrink-0 cursor-pointer rounded-xl border-none px-4 text-xs font-bold text-white disabled:opacity-50" style={{ background: EARN }}>
                      Баталгаажуулах
                    </button>
                  </div>
                )}
              </div>

              <div className={phoneOk ? '' : 'pointer-events-none opacity-50'}>
                <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">2. Таны дэлгүүрийн хаяг</p>
                <div className="flex items-center overflow-hidden rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] focus-within:border-[#16a34a]">
                  <input value={form.storeName} onChange={(e) => setForm((f) => ({ ...f, storeName: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30) }))}
                    placeholder="miniidelguur" className="min-w-0 flex-1 border-none bg-transparent px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none" />
                  <span className="shrink-0 pr-4 text-sm text-[var(--esl-text-muted)]">.eseller.mn</span>
                </div>
                <p className="m-0 mt-1 text-[11px] text-[var(--esl-text-muted)]">Латин жижиг үсгээр эхэлнэ, 3–30 тэмдэгт. Утасны дугаар бүү ашигла — энэ хаяг бүх хүнд харагдана.</p>
              </div>

              <div className={phoneOk ? '' : 'pointer-events-none opacity-50'}>
                <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">3. Хувийн мэдээлэл</p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input value={form.legalName} onChange={set('legalName')} placeholder="Овог нэр (үнэмлэх дээрхээр)" className={input} />
                  <input value={form.registerNumber} onChange={set('registerNumber')} placeholder="Регистр (УБ99112233)" className={`${input} uppercase`} />
                </div>
              </div>

              <div className={phoneOk ? '' : 'pointer-events-none opacity-50'}>
                <p className="m-0 mb-1.5 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">4. Шимтгэл авах данс</p>
                <div className="grid gap-2">
                  <select value={form.bankName} onChange={set('bankName')} className={input}>
                    <option value="">Банк сонгох</option>
                    {MN_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input value={form.accountNumber} onChange={set('accountNumber')} placeholder="Дансны дугаар" inputMode="numeric" className={input} />
                    <input value={form.accountHolder} onChange={set('accountHolder')} placeholder="Данс эзэмшигчийн нэр" className={input} />
                  </div>
                </div>
                <p className="m-0 mt-1.5 text-[11px] text-[var(--esl-text-muted)]">Мэдээлэл зөвхөн таныг баталгаажуулах, шимтгэл шилжүүлэхэд ашиглагдана. Регистр бусдад харагдахгүй.</p>
              </div>

              <label className="flex cursor-pointer items-start gap-2 text-sm text-[var(--esl-text-secondary)]">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#16a34a]" />
                <span>
                  <Link href="/rules" target="_blank" className="font-semibold text-[#16a34a] no-underline">Шударга байдлын дүрэм</Link>-ийг уншсан. Өөрөөсөө худалдан авах, хуурамч мэдээлэл, спамаар шимтгэл гаргахгүй гэдгээ зөвшөөрч байна.
                </span>
              </label>
              {error && <p className="m-0 text-sm font-semibold text-red-500">{error}</p>}
              <button type="button" onClick={submit} disabled={!canSubmit || busy} className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none text-sm font-bold text-white disabled:opacity-50" style={{ background: EARN }}>
                {busy && <Loader2 size={15} className="animate-spin" />} Өргөдөл илгээх
              </button>
            </div>
          )}
          {error && app && app.status !== 'none' && app.status !== 'rejected' && <p className="m-0 mt-3 text-center text-sm font-semibold text-red-500">{error}</p>}
        </section>

        <section className="mt-10 grid gap-4 md:grid-cols-3">
          {STEPS.map((s, i) => (
            <div key={s.title} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl text-white" style={{ background: EARN }}><s.icon className="h-5 w-5" /></span>
                <span className="text-xs font-bold text-[var(--esl-text-muted)]">Алхам {i + 1}</span>
              </div>
              <h2 className="mt-3 text-base font-extrabold text-[var(--esl-text-primary)]">{s.title}</h2>
              <p className="mt-1 text-sm text-[var(--esl-text-secondary)]">{s.desc}</p>
            </div>
          ))}
        </section>

        <section className="mt-8 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5 text-sm text-[var(--esl-text-secondary)]">
          <p className="font-bold text-[var(--esl-text-primary)]">Өөрийн бараагаа зарах уу?</p>
          <p className="mt-1">Өөрийн бараагаа зарах бол <Link href="/open-shop" className="font-bold text-[#E8242C] no-underline"><ShoppingBag className="inline h-3.5 w-3.5" /> дэлгүүр нээх</Link> хэсгийг ашиглана уу.</p>
        </section>
      </main>
      <Footer />
      <MobileNav />
    </div>
  );
}

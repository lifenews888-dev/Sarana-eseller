'use client';

import PhoneSmsVerify from '@/components/auth/PhoneSmsVerify';
import { useCallback, useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useAuth, roleHome } from '@/lib/auth';
import { AuthAPI } from '@/lib/api';
import { safeRelativeRedirect } from '@/lib/safe-redirect';
import MobileNav from '@/components/shared/MobileNav';
import { Store, Megaphone, ShoppingBag, Truck, AlertTriangle, CheckCircle, Hand, Rocket, Eye, EyeOff } from 'lucide-react';
import EsellerWordmark from '@/components/shared/EsellerWordmark';
import { useShopSite } from '@/components/storefront/ShopSiteContext';

const ROLES = [
  { value: 'seller', icon: Store, label: 'Дэлгүүр эзэн', desc: 'Бараагаа байршуулж зарлуул', badge: '70–85%', color: 'border-green-500/20' },
  { value: 'affiliate', icon: Megaphone, label: 'Борлуулагч', desc: 'Линкээр зарж комисс ол', badge: '10–20%', color: 'border-amber-500/20' },
  { value: 'buyer', icon: ShoppingBag, label: 'Худалдан авагч', desc: 'Бараа худалдаж авах', badge: 'Нэмэлт төлбөргүй', color: 'border-blue-500/20' },
  { value: 'delivery', icon: Truck, label: 'Жолооч', desc: 'Захиалга хүргэж орлого ол', badge: 'Хүргэлт бүрт', color: 'border-cyan-500/20' },
];

function readRedirectTargetFromLocation(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  const target = params.get('redirect') || params.get('next');
  return safeRelativeRedirect(target);
}

function buildAuthHref(path: string, params: Record<string, string | undefined>, redirectTarget: string): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value) search.set(key, value);
  });
  if (redirectTarget) search.set('redirect', redirectTarget);
  const query = search.toString();
  return query ? `${path}?${query}` : path;
}

/**
 * After login/register, honor explicit redirect targets (esp. /become-seller shop wizard).
 * Never steal /become-seller for sellers — multi-shop onboarding must complete there.
 */
function postAuthTarget(target: string, role?: string, fallback?: string): string {
  if (target) return target;
  return fallback || roleHome(role);
}

/** Нэвтрэх/бүртгүүлэх — eseller.mn/login болон дэлгүүрийн вэбсайтын /login (дэлгүүрийн толгой/хөлтэй, худалдан авагчаар) */
export default function LoginView() {
  const site = useShopSite();
  // Google/ДАН-ийн буцах хаяг eseller.mn дээр тул өөрийн домайн дээр ажиллахгүй — тэнд харуулахгүй
  const showOAuth = !site || site.base !== '';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  // Verify.MN: утсаар бүртгүүлэхэд хэрэглэгч 144773 руу SMS илгээж баталгаажуулна.
  const [verifyPhone, setVerifyPhone] = useState<string | null>(null);
  // SMS (Verify.MN)-ээр нууц үггүй нэвтрэх
  const [smsLoginPhone, setSmsLoginPhone] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState('buyer');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [redirectTarget, setRedirectTarget] = useState('');

  const { login, isLoggedIn, refreshUser } = useAuth();
  const router = useRouter();
  const [checkingSession, setCheckingSession] = useState(true);

  // Pull `?redirect=/some/path` or legacy `?next=/some/path` to preserve in-progress flows.
  const getRedirectTarget = useCallback((role?: string): string => {
    return postAuthTarget(redirectTarget || readRedirectTargetFromLocation(), role, site ? site.base || '/' : undefined);
  }, [redirectTarget, site]);

  /** Hard navigation so httpOnly cookie from Set-Cookie is always applied. */
  const goAfterAuth = useCallback((role?: string) => {
    const dest = getRedirectTarget(role);
    window.location.assign(dest || '/');
  }, [getRedirectTarget]);

  // Validate existing session before auto-leaving /login (stale JWT was bouncing users).
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const nextRedirectTarget = readRedirectTargetFromLocation();
      setRedirectTarget(nextRedirectTarget);

      if (window.location.hash === '#register') {
        setMode('register');
        if (nextRedirectTarget === '/become-seller') setRole('buyer');
        if (nextRedirectTarget === '/become-affiliate') setRole('affiliate');
      }

      // Google OAuth return
      const hash = window.location.hash;
      if (hash.startsWith('#google_auth=')) {
        try {
          const data = JSON.parse(decodeURIComponent(hash.slice('#google_auth='.length)));
          if (data.token && data.user) {
            login(data.token, data.user);
            setSuccess('Google-ээр амжилттай нэвтэрлээ!');
            window.location.hash = '';
            window.setTimeout(() => goAfterAuth(data.user.role), 300);
            return;
          }
        } catch {
          setError('Google нэвтрэлтийн өгөгдөл буруу байна');
        }
      }

      const params = new URLSearchParams(window.location.search);
      const googleError = params.get('error');
      if (googleError) {
        const msgs: Record<string, string> = {
          google_denied: 'Google нэвтрэлтийг цуцаллаа',
          token_failed: 'Google токен авахад алдаа гарлаа',
          server_error: 'Серверийн алдаа гарлаа',
          dan_invalid_state: 'ДАН нэвтрэлт амжилтгүй (state)',
        };
        setError(msgs[googleError] || 'Google/ДАН нэвтрэлтийн алдаа');
      }

      // If localStorage still has a token, prove it against /api/auth/me
      if (isLoggedIn) {
        const fresh = await refreshUser();
        if (cancelled) return;
        if (fresh) {
          goAfterAuth(fresh.role);
          return;
        }
        // Invalid session cleared by refreshUser — stay on login form
      }

      if (!cancelled) setCheckingSession(false);
    })();
    return () => { cancelled = true; };
    // Intentionally once on mount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pwStrength = (v: string) => {
    if (!v) return { score: 0, label: '', color: '' };
    const strong = v.length >= 10 && /[A-Z]/.test(v) && /\d/.test(v);
    const med = v.length >= 6 && (/[A-Z]/.test(v) || /\d/.test(v));
    if (strong) return { score: 3, label: '— Хүчтэй', color: '#059669' };
    if (med) return { score: 2, label: '— Дунд', color: '#F59E0B' };
    return { score: 1, label: '— Сул', color: '#EF4444' };
  };

  const pw = pwStrength(password);

  const phoneFromInput = () => {
    const digits = email.trim().replace(/[\s-]/g, '').replace(/^\+?976/, '');
    return /^\d{8}$/.test(digits) ? digits : null;
  };

  const startSmsLogin = () => {
    const phone = phoneFromInput();
    if (!phone) { setError('SMS-ээр нэвтрэхийн тулд 8 оронтой утасны дугаараа оруулна уу'); return; }
    setError(''); setSuccess('');
    setSmsLoginPhone(phone);
  };

  const finishSmsLogin = async (phoneVerificationId: string) => {
    setLoading(true); setError('');
    try {
      const res = await fetch('/api/auth/phone-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phoneVerificationId }),
      });
      const body = await res.json().catch(() => ({}));
      const data = body?.data ?? body;
      if (!res.ok || !data?.token || !data?.user) {
        setError(body?.error || 'Нэвтрэхэд алдаа гарлаа');
        setSmsLoginPhone(null);
        setLoading(false);
        return;
      }
      login(data.token, data.user);
      setSuccess('Амжилттай нэвтэрлээ!');
      window.setTimeout(() => goAfterAuth(data.user.role), 250);
    } catch {
      setError('Нэвтрэхэд алдаа гарлаа');
      setSmsLoginPhone(null);
      setLoading(false);
    }
  };

  const doLogin = async () => {
    if (email && !password && phoneFromInput()) {
      setError('Нууц үгээ оруулна уу, эсвэл доорх "SMS-ээр нэвтрэх"-ийг дарна уу');
      return;
    }
    if (!email || !password) { setError('Имэйл/утас болон нууц үг оруулна уу'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      // Same-origin Next.js API only (legacy onrender backend removed).
      const data = await AuthAPI.login(email.trim(), password);
      const token = data?.token;
      const authUser = data?.user;
      if (token && authUser) {
        login(token, authUser);
        setSuccess('Амжилттай нэвтэрлээ!');
        // Full page nav so Set-Cookie (httpOnly) is used by middleware immediately
        window.setTimeout(() => goAfterAuth(authUser.role), 250);
      } else {
        setError('Имэйл эсвэл нууц үг буруу');
        setLoading(false);
      }
    } catch (e: unknown) {
      const apiErr = e as { message?: string; status?: number };
      const msg = apiErr?.message || (e instanceof Error ? e.message : 'Нэвтрэхэд алдаа гарлаа');
      setError(msg);
      setLoading(false);
    }
  };

  const doRegister = async (phoneVerificationId?: string) => {
    if (!name || !email || !password) { setError('Нэр, имэйл/утас, нууц үг бөглөнө үү'); return; }
    if (password.length < 6) { setError('Нууц үг дор хаяж 6 тэмдэгт'); return; }
    setLoading(true); setError(''); setSuccess('');
    try {
      const trimmed = email.trim();
      const isPhone = /^\+?\d{8,}$/.test(trimmed.replace(/[\s-]/g, ''));
      const phone = isPhone ? trimmed.replace(/[\s-]/g, '').replace(/^\+976/, '') : undefined;
      const emailValue = isPhone ? '' : trimmed;
      // Shop wizard path: always register as buyer then complete /become-seller
      const registerRole =
        (redirectTarget || readRedirectTargetFromLocation()) === '/become-seller' ? 'buyer' : role;
      const data = await AuthAPI.register(name, emailValue, password, registerRole, phone, otpStep ? otpCode.trim() : undefined, phoneVerificationId);
      if (data.token && data.user) {
        login(data.token, data.user);
        setSuccess('Бүртгэл амжилттай!');
        window.setTimeout(() => goAfterAuth(data.user.role), 250);
      } else {
        setError('Бүртгэл амжилтгүй боллоо');
        setLoading(false);
      }
    } catch (e: unknown) {
      const apiErr = e as { message?: string; status?: number; data?: Record<string, unknown> };
      // Утсаар бүртгүүлэхэд Verify.MN баталгаажуулалт шаардлагатай — SMS илгээх заавар гаргана
      if (apiErr?.status === 428 && apiErr.data?.code === 'PHONE_VERIFY_REQUIRED') {
        setVerifyPhone(String(apiErr.data.phone || email.trim()));
        setLoading(false);
        return;
      }
      // Утсаар бүртгүүлэхэд SMS код шаардлагатай — код илгээгээд оруулах талбар гаргана
      if (apiErr?.status === 428) {
        const trimmed = email.trim().replace(/[\s-]/g, '').replace(/^\+976/, '');
        try {
          const r = await fetch('/api/auth/otp/send', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: trimmed, purpose: 'register' }),
          });
          const b = await r.json().catch(() => ({}));
          if (!r.ok) throw new Error(b?.error || 'Код илгээж чадсангүй');
          setOtpStep(true);
          setSuccess(`${trimmed} дугаарт баталгаажуулах код илгээлээ.`);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Код илгээж чадсангүй');
        }
        setLoading(false);
        return;
      }
      setError(apiErr?.message || (e instanceof Error ? e.message : 'Бүртгэхэд алдаа гарлаа'));
      // Баталгаажуулалт нэг удаагийнх — алдаа гарвал дахин баталгаажуулах боломж нээнэ.
      if (phoneVerificationId) setVerifyPhone(null);
      setLoading(false);
    }
  };

  if (checkingSession) {
    return (
      <div className="flex min-h-screen items-center justify-center" style={{ background: 'var(--esl-bg-page)' }}>
        <div className="text-sm font-semibold" style={{ color: 'var(--esl-text-muted)' }}>Шалгаж байна…</div>
      </div>
    );
  }

  return (
    <div className={site ? 'flex' : 'min-h-screen flex'}>
      {/* LEFT PANEL - Desktop only */}
      {!site && <div
        className="hidden lg:flex flex-col justify-between w-[48%] p-10 relative overflow-hidden"
        style={{ background: 'var(--esl-bg-page)', color: 'var(--esl-text-primary)' }}
      >
        <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,.02)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,.02)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="absolute top-[30%] left-[20%] w-[300px] h-[300px] rounded-full bg-brand/8 blur-[100px]" />
        <div className="absolute bottom-[20%] right-[10%] w-[200px] h-[200px] rounded-full bg-blue-600/6 blur-[80px]" />

        <div className="relative z-10">
          <Link href="/" className="flex items-center gap-2 no-underline mb-12">
            <EsellerWordmark size={30} />
          </Link>

          <h2 className="text-4xl font-black leading-[1.1] mb-4">
            Монголын нэгдсэн<br /><em className="text-brand not-italic">цахим зах.</em>
          </h2>
          <p className="text-sm leading-relaxed max-w-sm" style={{ color: 'var(--esl-text-muted)' }}>
            Нэг данстайгаар худалдан авч, дэлгүүрээ нээж, борлуулагч эсвэл жолоочоор орлого олоорой.
          </p>
        </div>

        <div className="relative z-10 space-y-3">
          {[
            { ic: ShoppingBag, t: 'Худалдан авагч', d: 'Захиалгаа хянаж, QPay-ээр аюулгүй төлнө.', earn: 'QPay' },
            { ic: Store, t: 'Дэлгүүр эзэн', d: 'Бараагаа байршуул.', earn: '70–85%' },
            { ic: Megaphone, t: 'Борлуулагч', d: 'Сүлжээгээр зарж комисс ол.', earn: '10–20%' },
            { ic: Truck, t: 'Жолооч', d: 'Цагаа тохируулж орлого ол.', earn: 'Хүргэлт бүрт' },
          ].map((r) => (
            <div key={r.t} className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'var(--esl-bg-card)', border: '1px solid var(--esl-border)' }}>
              <r.ic className="w-5 h-5 shrink-0" style={{ color: 'var(--esl-text-primary)' }} />
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-bold" style={{ color: 'var(--esl-text-primary)' }}>{r.t}</h4>
                <p className="text-xs" style={{ color: 'var(--esl-text-muted)' }}>{r.d}</p>
              </div>
              <span className="text-xs font-bold px-2.5 py-1 rounded-lg" style={{ color: 'var(--esl-text-muted)', background: 'var(--esl-bg-elevated)' }}>{r.earn}</span>
            </div>
          ))}
        </div>

        <p className="relative z-10 text-xs" style={{ color: 'var(--esl-text-muted)' }}>
          &copy; 2026 eseller.mn &middot; Улаанбаатар, Монгол
        </p>
      </div>}

      {/* RIGHT PANEL */}
      <div className={`flex-1 flex items-center justify-center p-6 ${site ? 'py-10' : ''}`} style={{ background: 'var(--esl-bg-page)' }}>
        <div className="w-full max-w-md">
          {/* Mobile logo */}
          {site ? (
            <p className="mb-6 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>
              <span className="font-bold" style={{ color: 'var(--esl-text-primary)' }}>{site.name}</span>-аас худалдан авах, чатлахын тулд нэвтэрнэ үү
            </p>
          ) : (
          <Link href="/" className="flex items-center gap-2 no-underline mb-8 lg:hidden justify-center">
            <EsellerWordmark size={26} />
          </Link>
          )}

          {/* Tabs */}
          <div className="flex rounded-2xl p-1 shadow-sm mb-8" style={{ background: 'var(--esl-bg-card)', border: '1px solid var(--esl-border)' }}>
            <button
              onClick={() => { setMode('login'); setError(''); setSuccess(''); }}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-none cursor-pointer transition-all ${
                mode === 'login' ? 'bg-brand text-white shadow-md' : 'bg-transparent'
              }`}
              style={mode !== 'login' ? { color: 'var(--esl-text-muted)' } : undefined}
            >
              Нэвтрэх
            </button>
            <button
              onClick={() => { setMode('register'); setError(''); setSuccess(''); }}
              className={`flex-1 py-2.5 rounded-xl text-sm font-bold border-none cursor-pointer transition-all ${
                mode === 'register' ? 'bg-brand text-white shadow-md' : 'bg-transparent'
              }`}
              style={mode !== 'register' ? { color: 'var(--esl-text-muted)' } : undefined}
            >
              Бүртгүүлэх
            </button>
          </div>

          {/* Alerts */}
          {error && (
            <div className="bg-red-50 text-red-600 text-sm font-semibold px-4 py-3 rounded-xl mb-4 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
            </div>
          )}
          {success && (
            <div className="bg-green-50 text-green-600 text-sm font-semibold px-4 py-3 rounded-xl mb-4 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 shrink-0" /> {success}
            </div>
          )}

          {mode === 'login' ? (
            <>
              <div className="text-xl font-black mb-1 flex items-center gap-2" style={{ color: 'var(--esl-text-primary)' }}>Сайн уу! <Hand className="w-5 h-5" /></div>
              <div className="text-sm mb-6" style={{ color: 'var(--esl-text-muted)' }}>
                {redirectTarget.startsWith('/feed/')
                  ? 'Зарын эзэнд мессежээ илгээхийн тулд нэвтэрнэ үү. Бичсэн мессеж тань хадгалагдсан — нэвтэрмэгц автоматаар илгээгдэнэ.'
                  : redirectTarget.startsWith('/checkout')
                  ? 'Захиалгаа дуусгахын тулд нэвтэрнэ үү. Сагс тань хадгалагдсан.'
                  : redirectTarget.startsWith('/become-seller')
                    ? 'Дэлгүүр нээхийн тулд нэвтэрнэ үү. Данс байхгүй бол дээрх "Бүртгүүлэх"-ийг сонгоно уу.'
                    : 'Данс руугаа нэвтрэх'}
              </div>

              {/* Зарын чатаас ирсэн бол нэг товчоор нэвтрэх аргуудыг эхэнд нь */}
              {redirectTarget.startsWith('/feed/') && (
                <div className="mb-5 grid grid-cols-2 gap-2">
                  <a
                    href={buildAuthHref('/api/auth/google', {}, redirectTarget)}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm no-underline"
                    style={{ background: 'var(--esl-bg-card)', border: '1.5px solid var(--esl-border)', color: 'var(--esl-text-primary)' }}
                  >
                    Google-ээр
                  </a>
                  <a
                    href={buildAuthHref('/api/auth/dan', {}, redirectTarget)}
                    className="flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm text-white no-underline"
                    style={{ background: '#1D4ED8' }}
                  >
                    🇲🇳 ДАН-аар
                  </a>
                  <p className="col-span-2 text-center text-[11px]" style={{ color: 'var(--esl-text-muted)' }}>эсвэл имэйл/утсаар</p>
                </div>
              )}

              <div className="space-y-4">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>Имэйл эсвэл утас</label>
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com эсвэл 99112233"
                    className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:shadow-[0_0_0_3px_rgba(204,0,0,.12)] transition"
                    style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>Нууц үг</label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Нууц үг"
                      className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:shadow-[0_0_0_3px_rgba(204,0,0,.12)] transition pr-12"
                      style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                      onKeyDown={(e) => e.key === 'Enter' && doLogin()}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer text-sm"
                      tabIndex={-1}
                    >
                      {showPw ? <EyeOff className="w-4 h-4" style={{ color: 'var(--esl-text-muted)' }} /> : <Eye className="w-4 h-4" style={{ color: 'var(--esl-text-muted)' }} />}
                    </button>
                  </div>
                  <div className="text-right">
                    <Link href="/forgot-password" className="text-xs font-semibold no-underline" style={{ color: 'var(--esl-text-muted)' }}>Нууц үг мартсан уу?</Link>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={doLogin}
                  disabled={loading}
                  className="w-full bg-brand text-white py-3.5 rounded-xl font-bold text-base border-none cursor-pointer shadow-[0_2px_8px_rgba(204,0,0,.25)] hover:bg-brand-dark transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Нэвтрэх...' : 'Нэвтрэх'}
                </button>

                {smsLoginPhone ? (
                  <PhoneSmsVerify
                    phone={smsLoginPhone}
                    purpose="login"
                    onVerified={finishSmsLogin}
                    onCancel={() => setSmsLoginPhone(null)}
                  />
                ) : (
                  <button
                    type="button"
                    onClick={startSmsLogin}
                    disabled={loading}
                    className="w-full py-3 rounded-xl font-bold text-sm cursor-pointer transition-all hover:border-brand disabled:opacity-50"
                    style={{ background: 'transparent', border: '1.5px solid var(--esl-border)', color: 'var(--esl-text-primary)' }}
                  >
                    📱 SMS-ээр нэвтрэх (нууц үггүй)
                  </button>
                )}
              </div>

              {showOAuth && (<>
              {/* DAN OAuth separator and button */}
              <div className="flex items-center gap-3 my-6">
                <div className="flex-1 h-px" style={{ background: 'var(--esl-border)' }} />
                <span className="text-xs font-medium" style={{ color: 'var(--esl-text-muted)' }}>эсвэл</span>
                <div className="flex-1 h-px" style={{ background: 'var(--esl-border)' }} />
              </div>

              <a
                href={buildAuthHref('/api/auth/google', {}, redirectTarget)}
                className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl font-bold text-sm border-none cursor-pointer transition-all hover:shadow-md no-underline"
                style={{ background: 'var(--esl-bg-card)', border: '1.5px solid var(--esl-border)', color: 'var(--esl-text-primary)' }}
              >
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                Google-ээр нэвтрэх
              </a>

              <a
                href={buildAuthHref('/api/auth/dan', {}, redirectTarget)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-base text-white border-none cursor-pointer transition-all hover:opacity-90 no-underline mt-3"
                style={{ background: '#2563EB' }}
              >
                🇲🇳 ДАН-аар нэвтрэх
              </a>
              <p className="text-center text-xs mt-2" style={{ color: 'var(--esl-text-muted)' }}>
                E-Mongolia иргэний нэвтрэлт
              </p>
              </>)}

              <p className="text-center text-sm mt-6" style={{ color: 'var(--esl-text-muted)' }}>
                Данс байхгүй юу?{' '}
                <button onClick={() => setMode('register')} className="text-brand font-bold bg-transparent border-none cursor-pointer">
                  Бүртгүүлэх
                </button>
              </p>
            </>
          ) : (
            <>
              <div className="text-xl font-black mb-1 flex items-center gap-2" style={{ color: 'var(--esl-text-primary)' }}>Нэгдэцгээе! <Rocket className="w-5 h-5" /></div>
              <div className="text-sm mb-6" style={{ color: 'var(--esl-text-muted)' }}>{site ? 'Худалдан авагчаар бүртгүүлнэ' : 'Та ямар үүргээр нэгдэх вэ?'}</div>

              <div className="space-y-4">
                {/* Role selector */}
                {!site && (
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>Үүрэг сонгох</label>
                  <div className="space-y-2">
                    {ROLES.map((r) => (
                      <button
                        key={r.value}
                        onClick={() => setRole(r.value)}
                        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-left cursor-pointer transition-all ${
                          role === r.value
                            ? 'shadow-[0_0_0_3px_rgba(204,0,0,.12)]'
                            : 'hover:opacity-80'
                        }`}
                        style={{
                          background: 'var(--esl-bg-card)',
                          border: role === r.value ? '1.5px solid var(--brand, #CC0000)' : '1.5px solid var(--esl-border)',
                        }}
                      >
                        <div
                          className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                          style={{ border: role === r.value ? '2px solid var(--brand, #CC0000)' : '2px solid var(--esl-border)' }}
                        >
                          {role === r.value && <div className="w-2 h-2 rounded-full bg-brand" />}
                        </div>
                        <r.icon className="w-5 h-5" style={{ color: 'var(--esl-text-primary)' }} />
                        <div className="flex-1 min-w-0">
                          <h5 className="text-sm font-bold" style={{ color: 'var(--esl-text-primary)' }}>{r.label}</h5>
                          <p className="text-xs" style={{ color: 'var(--esl-text-muted)' }}>{r.desc}</p>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg" style={{ color: 'var(--esl-text-muted)', background: 'var(--esl-bg-elevated)' }}>
                          {r.badge}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>Бүтэн нэр</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Таны нэр"
                    className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:shadow-[0_0_0_3px_rgba(204,0,0,.12)] transition"
                    style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>Имэйл эсвэл утас</label>
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com эсвэл 99112233"
                    className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:shadow-[0_0_0_3px_rgba(204,0,0,.12)] transition"
                    style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>
                    Нууц үг{' '}
                    {password && <span style={{ color: pw.color }} className="text-[11px] font-medium normal-case tracking-normal">{pw.label}</span>}
                  </label>
                  <div className="relative">
                    <input
                      type={showPw ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Дор хаяж 6 тэмдэгт"
                      className="w-full rounded-xl px-4 py-3 text-sm outline-none focus:border-brand focus:shadow-[0_0_0_3px_rgba(204,0,0,.12)] transition pr-12"
                      style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                      onKeyDown={(e) => e.key === 'Enter' && !verifyPhone && doRegister()}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPw(!showPw)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 bg-transparent border-none cursor-pointer text-sm"
                      tabIndex={-1}
                    >
                      {showPw ? <EyeOff className="w-4 h-4" style={{ color: 'var(--esl-text-muted)' }} /> : <Eye className="w-4 h-4" style={{ color: 'var(--esl-text-muted)' }} />}
                    </button>
                  </div>
                  {password && (
                    <div className="h-1 rounded-full mt-2 overflow-hidden" style={{ background: 'var(--esl-bg-elevated)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${(pw.score / 3) * 100}%`, background: pw.color }}
                      />
                    </div>
                  )}
                </div>

                {otpStep && (
                  <div>
                    <label className="block text-[10px] font-bold uppercase tracking-widest mb-2" style={{ color: 'var(--esl-text-muted)' }}>
                      Утсанд ирсэн код
                    </label>
                    <input
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      placeholder="6 оронтой код"
                      className="w-full rounded-xl px-4 py-3 text-sm tracking-[0.4em] outline-none"
                      style={{ border: '1.5px solid var(--esl-border)', background: 'var(--esl-bg-card)', color: 'var(--esl-text-primary)' }}
                      onKeyDown={(e) => e.key === 'Enter' && !verifyPhone && doRegister()}
                    />
                  </div>
                )}

                {verifyPhone && (
                  <PhoneSmsVerify
                    phone={verifyPhone}
                    purpose="register"
                    onVerified={(id) => { void doRegister(id); }}
                    onCancel={() => setVerifyPhone(null)}
                  />
                )}

                <button
                  onClick={() => doRegister()}
                  disabled={loading || Boolean(verifyPhone)}
                  className="w-full bg-brand text-white py-3.5 rounded-xl font-bold text-base border-none cursor-pointer shadow-[0_2px_8px_rgba(204,0,0,.25)] hover:bg-brand-dark transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Бүртгүүлж байна...' : 'Бүртгүүлэх →'}
                </button>
              </div>

              {showOAuth && (<>
              {/* DAN OAuth separator and button */}
              <div className="flex items-center gap-3 my-6">
                <div className="flex-1 h-px" style={{ background: 'var(--esl-border)' }} />
                <span className="text-xs font-medium" style={{ color: 'var(--esl-text-muted)' }}>эсвэл</span>
                <div className="flex-1 h-px" style={{ background: 'var(--esl-border)' }} />
              </div>

              <a
                href={buildAuthHref('/api/auth/google', { role }, redirectTarget)}
                className="w-full flex items-center justify-center gap-2.5 py-3.5 rounded-xl font-bold text-sm border-none cursor-pointer transition-all hover:shadow-md no-underline"
                style={{ background: 'var(--esl-bg-card)', border: '1.5px solid var(--esl-border)', color: 'var(--esl-text-primary)' }}
              >
                <svg width="18" height="18" viewBox="0 0 48 48">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.18 1.48-4.97 2.36-8.16 2.36-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                Google-ээр бүртгүүлэх
              </a>

              <a
                href={buildAuthHref('/api/auth/dan', {}, redirectTarget)}
                className="w-full flex items-center justify-center gap-2 py-3.5 rounded-xl font-bold text-base text-white border-none cursor-pointer transition-all hover:opacity-90 no-underline mt-3"
                style={{ background: '#2563EB' }}
              >
                🇲🇳 ДАН-аар нэвтрэх
              </a>
              <p className="text-center text-xs mt-2" style={{ color: 'var(--esl-text-muted)' }}>
                E-Mongolia иргэний нэвтрэлт
              </p>
              </>)}

              <p className="text-center text-sm mt-6" style={{ color: 'var(--esl-text-muted)' }}>
                Данс байгаа юу?{' '}
                <button onClick={() => setMode('login')} className="text-brand font-bold bg-transparent border-none cursor-pointer">
                  Нэвтрэх
                </button>
              </p>
            </>
          )}
        </div>
      </div>

      {!site && <MobileNav />}
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { User, Phone, Save, Lock, Loader2, ShieldCheck } from 'lucide-react';
import PhoneSmsVerify from '@/components/auth/PhoneSmsVerify';
import {
  DashboardPage,
  DashboardHeader,
  DashboardPanel,
  DashboardSecondaryButton,
} from '@/components/dashboard/DashboardShell';

const API = process.env.NEXT_PUBLIC_API_URL || '';

export default function SettingsPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [savedPhone, setSavedPhone] = useState('');
  const [phoneVerifiedAt, setPhoneVerifiedAt] = useState<string | null>(null);
  const [phoneVerifyEnabled, setPhoneVerifyEnabled] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');

  const headers = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('token') || ''}`,
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2500);
  };

  useEffect(() => {
    fetch(`${API}/api/user/settings`, { headers: headers() })
      .then((r) => r.json())
      .then((res) => {
        if (res.success && res.data) {
          setName(res.data.name || '');
          setEmail(res.data.email || '');
          setPhone(res.data.phone || '');
          setSavedPhone(res.data.phone || '');
          setPhoneVerifiedAt(res.data.phoneVerifiedAt || null);
          setPhoneVerifyEnabled(Boolean(res.data.phoneVerifyEnabled));
        }
      })
      .catch(() => showToast('Мэдээлэл ачаалахад алдаа гарлаа'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch(`${API}/api/user/settings`, {
        method: 'PUT',
        headers: headers(),
        body: JSON.stringify({ name, phone }),
      });
      const data = await res.json();
      if ((data.success || res.ok) && data.data?.phoneNeedsVerification) {
        showToast('Нэр хадгалагдлаа. Шинэ утсаа баталгаажуулна уу.');
        setVerifying(true);
      } else if (data.success || res.ok) showToast('Амжилттай хадгаллаа ✓');
      else showToast(data.error || data.message || 'Алдаа гарлаа');
    } catch {
      showToast('Алдаа гарлаа');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <DashboardPage>
        <div className="flex min-h-[40vh] items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-[#E8242C]" />
        </div>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage className="max-w-2xl">
      <DashboardHeader
        badge="Миний данс"
        title="Тохиргоо"
        subtitle="Профайл, холбоо барих мэдээлэл"
        actions={<DashboardSecondaryButton href="/dashboard">Самбар</DashboardSecondaryButton>}
      />

      <DashboardPanel
        title="Профайл мэдээлэл"
        action={<User className="h-4 w-4 text-[#E8242C]" />}
      >
        <div className="space-y-4">
          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-[var(--esl-text-muted)]">
              Нэр
            </label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[10px] font-bold uppercase tracking-widest text-[var(--esl-text-muted)]">
              Имэйл
            </label>
            <input
              value={email}
              readOnly
              className="w-full cursor-not-allowed rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-muted)] outline-none"
            />
          </div>
          <div>
            <label className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-widest text-[var(--esl-text-muted)]">
              <Phone className="h-3 w-3" /> Утас
            </label>
            <div className="flex gap-2">
              <input
                value={phone}
                onChange={(e) => { setPhone(e.target.value); setVerifying(false); }}
                placeholder="+976 9900 0000"
                className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]"
              />
              {phoneVerifyEnabled && phone.trim() && (phone !== savedPhone || !phoneVerifiedAt) && !verifying && (
                <button
                  type="button"
                  onClick={() => setVerifying(true)}
                  className="shrink-0 cursor-pointer rounded-xl border border-[#E8242C] bg-transparent px-4 text-xs font-bold text-[#E8242C]"
                >
                  Баталгаажуулах
                </button>
              )}
            </div>
            {phoneVerifyEnabled && phone === savedPhone && phoneVerifiedAt && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-green-600">
                <ShieldCheck className="h-3.5 w-3.5" /> Баталгаажсан дугаар
              </p>
            )}
            {phoneVerifyEnabled && phone.trim() && (phone !== savedPhone || !phoneVerifiedAt) && !verifying && (
              <p className="mt-1.5 text-[11px] text-[var(--esl-text-muted)]">Худалдан авагч, дэлгүүр тантай холбогдохын тулд утсаа баталгаажуулна уу.</p>
            )}
            {verifying && (
              <div className="mt-3">
                <PhoneSmsVerify
                  phone={phone}
                  purpose="link"
                  onCancel={() => setVerifying(false)}
                  onVerified={async (id) => {
                    const res = await fetch(`${API}/api/verify/complete`, { method: 'POST', headers: headers(), body: JSON.stringify({ id }) });
                    const body = await res.json().catch(() => ({}));
                    setVerifying(false);
                    if (res.ok && body?.data?.phone) {
                      setPhone(body.data.phone);
                      setSavedPhone(body.data.phone);
                      setPhoneVerifiedAt(body.data.phoneVerifiedAt);
                      showToast('Утас баталгаажлаа ✓');
                    } else {
                      showToast(body?.error || 'Утас холбоход алдаа гарлаа');
                    }
                  }}
                />
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-[#E8242C] py-3 text-sm font-bold text-white transition hover:bg-[#C41E25] disabled:opacity-60"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Хадгалж байна...
              </>
            ) : (
              <>
                <Save className="h-4 w-4" /> Хадгалах
              </>
            )}
          </button>
        </div>
      </DashboardPanel>

      <div className="mt-4 sm:mt-5">
        <DashboardPanel title="Аюулгүй байдал" action={<Lock className="h-4 w-4 text-[#E8242C]" />}>
          <PasswordChange phone={savedPhone} phoneVerified={Boolean(phoneVerifiedAt)} verifyEnabled={phoneVerifyEnabled} authHeaders={headers} onDone={showToast} />
        </DashboardPanel>
      </div>

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-5 py-3 text-sm font-medium text-[var(--esl-text-primary)] shadow-lg">
          {toast}
        </div>
      )}
    </DashboardPage>
  );
}

/** Нууц үг солих: хуучин нууц үгээр, эсвэл мартсан бол бүртгэлтэй утсаа баталгаажуулж */
function PasswordChange({ phone, verifyEnabled, authHeaders, onDone }: {
  phone: string; phoneVerified: boolean; verifyEnabled: boolean;
  authHeaders: () => Record<string, string>; onDone: (msg: string) => void;
}) {
  const [mode, setMode] = useState<'current' | 'phone'>('current');
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [verifyingPhone, setVerifyingPhone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const field = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]';
  const canPhone = Boolean(phone) && verifyEnabled;

  const submit = async (extra: Record<string, string>) => {
    setErr('');
    if (next.length < 8) { setErr('Шинэ нууц үг дор хаяж 8 тэмдэгт байна'); return; }
    if (next !== again) { setErr('Шинэ нууц үг давтан оруулсантай таарахгүй байна'); return; }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/change-password', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ newPassword: next, ...extra }) });
      const b = await res.json().catch(() => ({}));
      if (!res.ok || !b?.success) throw new Error(b?.error || 'Алдаа гарлаа');
      setCurrent(''); setNext(''); setAgain('');
      onDone('Нууц үг шинэчлэгдлээ ✓');
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Алдаа гарлаа');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      <p className="m-0 text-sm font-semibold text-[var(--esl-text-primary)]">Нууц үг солих</p>
      {canPhone && (
        <div className="flex gap-2 text-xs">
          <button type="button" onClick={() => { setMode('current'); setErr(''); }} className={`cursor-pointer rounded-full border px-3 py-1.5 font-semibold ${mode === 'current' ? 'border-transparent bg-[#E8242C] text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>Хуучин нууц үгээр</button>
          <button type="button" onClick={() => { setMode('phone'); setErr(''); }} className={`cursor-pointer rounded-full border px-3 py-1.5 font-semibold ${mode === 'phone' ? 'border-transparent bg-[#E8242C] text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>Мартсан — утсаар</button>
        </div>
      )}
      {mode === 'current' && <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} placeholder="Одоогийн нууц үг" className={field} />}
      <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} placeholder="Шинэ нууц үг (8+ тэмдэгт)" className={field} />
      <input type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} placeholder="Шинэ нууц үг давтах" className={field} />
      {err && <p className="m-0 text-sm text-red-500">{err}</p>}
      {mode === 'phone' && verifyingPhone ? (
        <PhoneSmsVerify phone={phone} purpose="link" onCancel={() => setVerifyingPhone(false)}
          onVerified={async (id) => { setVerifyingPhone(false); await submit({ phoneVerificationId: id }); }} />
      ) : (
        <button type="button" disabled={busy || !next || !again || (mode === 'current' && !current)}
          onClick={() => {
            if (mode === 'current') { void submit({ currentPassword: current }); return; }
            if (next.length < 8 || next !== again) { setErr(next.length < 8 ? 'Шинэ нууц үг дор хаяж 8 тэмдэгт байна' : 'Шинэ нууц үг давтан оруулсантай таарахгүй байна'); return; }
            setVerifyingPhone(true);
          }}
          className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none bg-[#E8242C] px-5 text-sm font-bold text-white disabled:opacity-50">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {mode === 'current' ? 'Нууц үг солих' : `${phone} утсаа баталгаажуулж солих`}
        </button>
      )}
      {!canPhone && <p className="m-0 text-xs text-[var(--esl-text-muted)]">Нууц үгээ мартсан бол дээр утсаа холбож баталгаажуулсны дараа утсаар сэргээх боломжтой.</p>}
    </div>
  );
}

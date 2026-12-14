'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquare, RefreshCw, Smartphone } from 'lucide-react';

/**
 * Verify.MN утас баталгаажуулалт: хэрэглэгч дэлгэцэн дээрх текстийг 144773 руу
 * өөрийн утаснаас SMS-ээр илгээнэ. Утсан дээр товч дарахад мессежийн апп шууд нээгдэнэ,
 * компьютер дээр QR кодыг утсаараа уншуулна.
 */
interface StartData {
  id: string;
  phone: string;
  text: string;
  shortcode: string;
  smsUri: string;
  displayInstruction: string;
  expiresAt: string;
}

type Phase = 'starting' | 'waiting' | 'verified' | 'expired' | 'error';

interface Props {
  phone: string;
  purpose: 'register' | 'link' | 'login';
  onVerified: (verificationId: string) => void;
  onCancel?: () => void;
}

export default function PhoneSmsVerify({ phone, purpose, onVerified, onCancel }: Props) {
  const [phase, setPhase] = useState<Phase>('starting');
  const [data, setData] = useState<StartData | null>(null);
  const [error, setError] = useState('');
  const [qr, setQr] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(300);
  const verifiedRef = useRef(false);
  // Эцэг компонент inline функц дамжуулдаг тул polling-ийг дахин эхлүүлэхгүйн тулд ref-д хадгална.
  const onVerifiedRef = useRef(onVerified);
  useEffect(() => { onVerifiedRef.current = onVerified; }, [onVerified]);

  const start = useCallback(async () => {
    verifiedRef.current = false;
    setPhase('starting');
    setError('');
    setData(null);
    setQr('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/verify/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(purpose === 'link' && token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ phone, purpose }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body?.data?.id) throw new Error(body?.error || 'Баталгаажуулалт эхлүүлж чадсангүй');
      const d = body.data as StartData;
      setData(d);
      setPhase('waiting');
      try {
        const QR = await import('qrcode');
        setQr(await QR.toDataURL(d.smsUri, { margin: 1, width: 160 }));
      } catch {
        // QR нь зөвхөн компьютерт туслах; гарахгүй бол заавар хангалттай.
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Баталгаажуулалт эхлүүлж чадсангүй');
      setPhase('error');
    }
  }, [phone, purpose]);

  useEffect(() => {
    const t = window.setTimeout(start, 0);
    return () => window.clearTimeout(t);
  }, [start]);

  // 3 секунд тутам төлөв асууна.
  useEffect(() => {
    if (phase !== 'waiting' || !data) return;
    const poll = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/verify/status?id=${data.id}`, { cache: 'no-store' });
        const body = await res.json().catch(() => ({}));
        const status = body?.data?.status;
        if (status === 'VERIFIED' && !verifiedRef.current) {
          verifiedRef.current = true;
          setPhase('verified');
          onVerifiedRef.current(data.id);
        } else if (status === 'EXPIRED' || status === 'USED') {
          setPhase('expired');
        }
      } catch {
        // Сүлжээ түр тасарвал дараагийн асуултаар үргэлжилнэ.
      }
    }, 3000);
    return () => window.clearInterval(poll);
  }, [phase, data]);

  // Үлдсэн хугацаа.
  useEffect(() => {
    if (phase !== 'waiting' || !data) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.round((new Date(data.expiresAt).getTime() - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [phase, data]);

  const box = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4';

  if (phase === 'starting') {
    return (
      <div className={`${box} flex items-center gap-2 text-sm text-[var(--esl-text-muted)]`}>
        <Loader2 className="h-4 w-4 animate-spin text-[#E8242C]" /> Баталгаажуулалт бэлдэж байна...
      </div>
    );
  }

  if (phase === 'error') {
    return (
      <div className={`${box} space-y-3`}>
        <p className="m-0 text-sm text-red-500">{error}</p>
        <div className="flex gap-2">
          <button type="button" onClick={start} className="flex cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#E8242C] px-4 py-2 text-xs font-bold text-white">
            <RefreshCw className="h-3.5 w-3.5" /> Дахин оролдох
          </button>
          {onCancel && <button type="button" onClick={onCancel} className="cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-4 py-2 text-xs font-semibold text-[var(--esl-text-secondary)]">Болих</button>}
        </div>
      </div>
    );
  }

  if (phase === 'verified') {
    return (
      <div className={`${box} flex items-center gap-2 text-sm font-semibold text-green-600`}>
        <CheckCircle2 className="h-5 w-5" /> {data?.phone} дугаар баталгаажлаа
      </div>
    );
  }

  if (phase === 'expired') {
    return (
      <div className={`${box} space-y-3`}>
        <p className="m-0 text-sm text-[var(--esl-text-secondary)]">Хугацаа дууслаа. Шинэ текст аваад дахин илгээнэ үү.</p>
        <div className="flex gap-2">
          <button type="button" onClick={start} className="flex cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#E8242C] px-4 py-2 text-xs font-bold text-white">
            <RefreshCw className="h-3.5 w-3.5" /> Дахин эхлүүлэх
          </button>
          {onCancel && <button type="button" onClick={onCancel} className="cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-4 py-2 text-xs font-semibold text-[var(--esl-text-secondary)]">Болих</button>}
        </div>
      </div>
    );
  }

  if (!data) return null;
  const mm = Math.floor(secondsLeft / 60);
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className={`${box} space-y-4`}>
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8242C]/10 text-[#E8242C]">
          <MessageSquare className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Утсаа баталгаажуулна уу</p>
          <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)]">
            <b>{data.phone}</b> дугаараасаа доорх текстийг <b>{data.shortcode}</b> руу SMS-ээр илгээнэ үү. Код ирэхгүй — та өөрөө илгээнэ.
          </p>
        </div>
      </div>

      <div className="flex items-center gap-4">
        <div className="flex-1 space-y-2">
          <div className="grid grid-cols-2 gap-2 text-center">
            <div className="rounded-xl bg-[var(--esl-bg-section)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-widest text-[var(--esl-text-muted)]">Текст</div>
              <div className="font-mono text-2xl font-black tracking-[0.25em] text-[var(--esl-text-primary)]">{data.text}</div>
            </div>
            <div className="rounded-xl bg-[var(--esl-bg-section)] px-3 py-2">
              <div className="text-[10px] uppercase tracking-widest text-[var(--esl-text-muted)]">Дугаар</div>
              <div className="font-mono text-2xl font-black text-[var(--esl-text-primary)]">{data.shortcode}</div>
            </div>
          </div>
          <a
            href={data.smsUri}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#E8242C] py-3 text-sm font-bold text-white no-underline md:hidden"
          >
            <Smartphone className="h-4 w-4" /> Мессеж апп нээх
          </a>
        </div>
        {qr && (
          <div className="hidden shrink-0 text-center md:block">
            {/* eslint-disable-next-line @next/next/no-img-element -- data URL QR */}
            <img src={qr} alt="SMS илгээх QR" width={120} height={120} className="rounded-lg bg-white p-1" />
            <div className="mt-1 text-[10px] text-[var(--esl-text-muted)]">Утсаараа уншуулна</div>
          </div>
        )}
      </div>

      <p className="m-0 text-[11px] leading-relaxed text-[var(--esl-text-muted)]">
        Том, жижиг үсгийг яг адил бичнэ. Хоёр SIM-тэй бол энэ дугаарын SIM-ээс илгээнэ. Операторын SMS-ийн энгийн төлбөр (ойролцоогоор 150₮) гарна.
      </p>

      <div className="flex items-center justify-between text-xs text-[var(--esl-text-muted)]">
        <span className="flex items-center gap-1.5"><Loader2 className="h-3.5 w-3.5 animate-spin" /> SMS хүлээж байна · {mm}:{ss}</span>
        {onCancel && <button type="button" onClick={onCancel} className="cursor-pointer border-none bg-transparent text-xs font-semibold text-[var(--esl-text-secondary)] underline">Болих</button>}
      </div>
    </div>
  );
}

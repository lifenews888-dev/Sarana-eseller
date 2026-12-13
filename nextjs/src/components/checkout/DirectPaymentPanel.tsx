'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Clock, Copy, Landmark, Loader2, QrCode, Store } from 'lucide-react';

/**
 * Шууд төлбөр — худалдан авагч мөнгөө дэлгүүрийн өөрийн данс / QPay QR руу шилжүүлнэ.
 * eseller мөнгө дамжуулахгүй; дэлгүүр хүлээн авснаа баталгаажуулна.
 */
interface PaymentState {
  orderId: string;
  orderNumber: string | null;
  amount: number;
  reference: string;
  shopName: string | null;
  shopPhone: string | null;
  payTo: { bankName: string | null; accountNumber: string | null; accountHolder: string | null; qpayQrUrl: string | null; note: string | null } | null;
  state: 'awaiting' | 'buyer_paid' | 'confirmed' | 'cancelled';
}

function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl bg-[var(--esl-bg-section)] px-3 py-2.5">
      <div className="min-w-0 text-left">
        <div className="text-[10px] uppercase tracking-widest text-[var(--esl-text-muted)]">{label}</div>
        <div className="truncate font-mono text-sm font-bold text-[var(--esl-text-primary)]">{value}</div>
      </div>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          } catch {
            // хуулах эрхгүй орчинд дугаар харагдсаар байна
          }
        }}
        className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-[var(--esl-border)] bg-transparent px-2.5 py-1.5 text-xs font-semibold text-[var(--esl-text-secondary)]"
      >
        {copied ? <CheckCircle2 className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
        {copied ? 'Хуулсан' : 'Хуулах'}
      </button>
    </div>
  );
}

export default function DirectPaymentPanel({ orderId }: { orderId: string }) {
  const [data, setData] = useState<PaymentState | null>(null);
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  // Захиалагч, дэлгүүрээс бусад хүнд (нэвтрээгүй г.м.) самбар харагдахгүй
  const [hidden, setHidden] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/orders/${orderId}/payment`, { headers: authHeaders(), cache: 'no-store' });
      const body = await res.json().catch(() => ({}));
      if (res.status === 401 || res.status === 404) { setHidden(true); return; }
      if (!res.ok) throw new Error(body?.error || 'Төлбөрийн мэдээлэл авахад алдаа гарлаа');
      setData(body.data);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
    }
  }, [orderId]);

  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  // Дэлгүүр баталгаажуулахыг 10 секунд тутам шалгана
  useEffect(() => {
    if (!data || data.state === 'confirmed' || data.state === 'cancelled') return;
    const poll = window.setInterval(load, 10_000);
    return () => window.clearInterval(poll);
  }, [data, load]);

  async function markPaid() {
    setSending(true);
    try {
      const res = await fetch(`/api/orders/${orderId}/payment`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ action: 'buyer_paid' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Мэдэгдэж чадсангүй');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Алдаа гарлаа');
    } finally {
      setSending(false);
    }
  }

  if (hidden) return null;
  const box = 'bg-[var(--esl-bg-section)] rounded-xl border border-[var(--esl-border)] p-5 space-y-4 text-left';

  if (!data) {
    return (
      <div className={`${box} flex items-center gap-2 text-sm text-[var(--esl-text-muted)]`}>
        {error ? <span className="text-red-500">{error}</span> : <><Loader2 className="h-4 w-4 animate-spin" /> Төлбөрийн мэдээлэл ачааллаж байна...</>}
      </div>
    );
  }

  if (data.state === 'confirmed') {
    return (
      <div className={`${box} flex items-center gap-2 text-sm font-semibold text-green-600`}>
        <CheckCircle2 className="h-5 w-5" /> {data.shopName || 'Дэлгүүр'} төлбөрийг хүлээн авч, захиалга баталгаажлаа.
      </div>
    );
  }

  const pay = data.payTo;

  return (
    <div className={box}>
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--esl-brand-bg)] text-[var(--esl-brand)]">
          <Store className="h-4 w-4" />
        </div>
        <div>
          <h3 className="m-0 font-semibold text-[var(--esl-text-primary)]">Дэлгүүрт шууд төлөх</h3>
          <p className="m-0 mt-0.5 text-xs text-[var(--esl-text-muted)]">
            Төлбөр <b>{data.shopName || 'дэлгүүрийн'}</b> өөрийн дансанд шууд орно. Шилжүүлэхдээ гүйлгээний утгад захиалгын дугаараа заавал бичнэ үү.
          </p>
        </div>
      </div>

      <div className="space-y-2">
        <CopyRow label="Дүн" value={`${data.amount.toLocaleString()}₮`} />
        <CopyRow label="Гүйлгээний утга" value={data.reference} />
      </div>

      {pay?.accountNumber && (
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--esl-text-secondary)]">
            <Landmark className="h-3.5 w-3.5" /> Банкны шилжүүлэг
          </div>
          {pay.bankName && <CopyRow label="Банк" value={pay.bankName} />}
          <CopyRow label="Дансны дугаар" value={pay.accountNumber} />
          {pay.accountHolder && <CopyRow label="Данс эзэмшигч" value={pay.accountHolder} />}
        </div>
      )}

      {pay?.qpayQrUrl && (
        <div className="space-y-2 text-center">
          <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-[var(--esl-text-secondary)]">
            <QrCode className="h-3.5 w-3.5" /> Дэлгүүрийн QPay QR — банкны аппаараа уншуулна
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element -- дэлгүүрийн байршуулсан QR */}
          <img src={pay.qpayQrUrl} alt="Дэлгүүрийн QPay QR" className="mx-auto h-[200px] w-[200px] rounded-xl bg-white object-contain p-2" />
          <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">QR-аар төлөхдөө дүнгээ {data.amount.toLocaleString()}₮ гэж өөрөө оруулна.</p>
        </div>
      )}

      {pay?.note && <p className="m-0 rounded-xl bg-[var(--esl-bg-card)] px-3 py-2 text-xs text-[var(--esl-text-secondary)]">{pay.note}</p>}

      {data.state === 'awaiting' ? (
        <button
          type="button"
          onClick={markPaid}
          disabled={sending || !pay}
          className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-[var(--esl-brand)] py-3 text-sm font-bold text-white disabled:opacity-50"
        >
          {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
          Төлбөрөө шилжүүлсэн
        </button>
      ) : (
        <div className="flex items-center gap-2 rounded-xl bg-amber-500/10 px-3 py-2.5 text-xs font-semibold text-amber-600">
          <Clock className="h-4 w-4 shrink-0" /> Дэлгүүр дансаа шалгаад баталгаажуулахыг хүлээж байна.
          {data.shopPhone && <span className="font-normal">Асуух зүйл байвал: {data.shopPhone}</span>}
        </div>
      )}

      {error && <p className="m-0 text-xs text-red-500">{error}</p>}
      <p className="m-0 text-[11px] leading-relaxed text-[var(--esl-text-muted)]">
        eseller.mn таны мөнгийг хадгалдаггүй — төлбөр дэлгүүрийн дансанд шууд орно. Зөвхөн дээрх данс, QR руу шилжүүлнэ үү.
      </p>
    </div>
  );
}

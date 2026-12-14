'use client';

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Landmark, Loader2, QrCode, Receipt, Save, Upload, X } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

/**
 * Дэлгүүрийн "Худалдан авагчаас төлбөр авах" тохиргоо.
 * Худалдан авагч мөнгөө энэ данс / QPay QR руу ШУУД шилжүүлнэ — eseller дамжуулахгүй.
 */
const BANKS = [
  'Хаан банк',
  'Голомт банк',
  'Худалдаа хөгжлийн банк',
  'Төрийн банк',
  'Хас банк',
  'Богд банк',
  'Капитрон банк',
  'Ариг банк',
  'Тээвэр хөгжлийн банк',
  'Үндэсний хөрөнгө оруулалтын банк',
  'Чингис хаан банк',
  'М банк',
];

interface Info {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  qpayQrUrl: string;
  note: string;
  taxId: string;
  vatPayer: boolean;
}

const EMPTY: Info = { bankName: 'Хаан банк', accountNumber: '', accountHolder: '', qpayQrUrl: '', note: '', taxId: '', vatPayer: false };

const inputCls =
  'w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm text-[var(--esl-text-primary)] bg-[var(--esl-bg-page)] focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40';

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function ShopPaymentSettings() {
  const [info, setInfo] = useState<Info>(EMPTY);
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  useEffect(() => {
    fetch('/api/store/payment-info', { headers: authHeaders() })
      .then((r) => r.json())
      .then((res) => {
        const p = res?.data?.paymentInfo;
        if (p) {
          setInfo({
            bankName: p.bankName || 'Хаан банк',
            accountNumber: p.accountNumber || '',
            accountHolder: p.accountHolder || '',
            qpayQrUrl: p.qpayQrUrl || '',
            note: p.note || '',
            taxId: p.taxId || '',
            vatPayer: Boolean(p.vatPayer),
          });
        }
        setEnabled(Boolean(res?.data?.enabled));
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  async function uploadQr(file: File) {
    if (!file.type.startsWith('image/')) {
      toast.show('Зөвхөн зураг (PNG, JPG) оруулна уу', 'warn');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('context', 'payment-qr');
      const res = await fetch('/api/upload', { method: 'POST', body: form, headers: authHeaders() });
      const data = await res.json();
      if (!res.ok || !data.url) throw new Error(data.error || 'Зураг хуулахад алдаа гарлаа');
      setInfo((p) => ({ ...p, qpayQrUrl: data.url }));
      toast.show('QR зураг орлоо — "Хадгалах" дарна уу', 'ok');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
    } finally {
      setUploading(false);
    }
  }

  async function save() {
    setSaving(true);
    try {
      const res = await fetch('/api/store/payment-info', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...authHeaders() },
        body: JSON.stringify({ ...info, accountNumber: info.accountNumber.trim() ? info.accountNumber : '', bankName: info.accountNumber.trim() ? info.bankName : '' }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body?.error || 'Хадгалахад алдаа гарлаа');
      setEnabled(Boolean(body?.data?.enabled));
      try { localStorage.setItem('esl-payment-ready', body?.data?.enabled ? '1' : '0'); } catch { /* ignore */ }
      toast.show('Төлбөр хүлээн авах тохиргоо хадгалагдлаа ✓', 'ok');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div id="payment" className="scroll-mt-24 bg-[var(--esl-bg-card)] rounded-xl border border-[var(--esl-border)] p-6">
      <h2 className="text-lg font-bold text-[var(--esl-text-primary)] mb-1 flex items-center gap-2">
        <Landmark className="w-5 h-5 text-[#E8242C]" />
        Худалдан авагчаас төлбөр авах
      </h2>
      <p className="text-xs text-[var(--esl-text-muted)] mb-4">
        Худалдан авагч мөнгөө доорх данс эсвэл QPay QR руу <b>шууд</b> шилжүүлнэ — eseller дамжуулахгүй. Мөнгө орсныг та
        Захиалга хэсгээс “Төлбөр хүлээн авлаа” гэж баталгаажуулна.
      </p>

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-[var(--esl-text-muted)]"><Loader2 className="w-4 h-4 animate-spin" /> Ачааллаж байна...</div>
      ) : (
        <div className="space-y-5">
          <div className={`flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold ${enabled ? 'bg-green-500/10 text-green-600' : 'bg-amber-500/10 text-amber-600'}`}>
            {enabled ? <CheckCircle2 className="w-4 h-4" /> : <X className="w-4 h-4" />}
            {enabled ? 'Идэвхтэй — худалдан авагчид "Дэлгүүрт шууд төлөх" сонголт харагдана' : 'Идэвхгүй — данс эсвэл QPay QR-аа оруулж хадгална уу'}
          </div>

          {/* Банкны данс */}
          <div className="space-y-3">
            <div className="text-sm font-semibold text-[var(--esl-text-primary)] flex items-center gap-1.5"><Landmark className="w-4 h-4" /> Банкны данс</div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <select value={info.bankName} onChange={(e) => setInfo((p) => ({ ...p, bankName: e.target.value }))} className={inputCls}>
                {BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
              <input
                value={info.accountNumber}
                onChange={(e) => setInfo((p) => ({ ...p, accountNumber: e.target.value }))}
                placeholder="Дансны дугаар"
                inputMode="numeric"
                className={inputCls}
              />
            </div>
            <input
              value={info.accountHolder}
              onChange={(e) => setInfo((p) => ({ ...p, accountHolder: e.target.value }))}
              placeholder="Данс эзэмшигчийн нэр (банкинд бүртгэлтэйгээр)"
              className={inputCls}
            />
          </div>

          {/* QPay QR */}
          <div className="space-y-2">
            <div className="text-sm font-semibold text-[var(--esl-text-primary)] flex items-center gap-1.5"><QrCode className="w-4 h-4" /> QPay QR (заавал биш)</div>
            <p className="text-xs text-[var(--esl-text-muted)]">QPay Merchant аппаасаа дэлгүүрийнхээ QR кодын зургийг аваад энд оруулна.</p>
            <div className="flex items-center gap-3">
              {info.qpayQrUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- дэлгүүрийн байршуулсан QR
                <img src={info.qpayQrUrl} alt="QPay QR" className="h-24 w-24 rounded-lg bg-white object-contain p-1" />
              ) : (
                <div className="flex h-24 w-24 items-center justify-center rounded-lg border border-dashed border-[var(--esl-border)] text-[var(--esl-text-muted)]"><QrCode className="w-6 h-6" /></div>
              )}
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  disabled={uploading}
                  className="flex items-center gap-1.5 rounded-lg border border-[var(--esl-border)] px-3 py-2 text-xs font-semibold text-[var(--esl-text-secondary)] disabled:opacity-50"
                >
                  {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />} QR зураг оруулах
                </button>
                {info.qpayQrUrl && (
                  <button type="button" onClick={() => setInfo((p) => ({ ...p, qpayQrUrl: '' }))} className="text-left text-xs text-red-500">Устгах</button>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) void uploadQr(f); e.target.value = ''; }} />
            </div>
          </div>

          <textarea
            value={info.note}
            onChange={(e) => setInfo((p) => ({ ...p, note: e.target.value }))}
            placeholder="Худалдан авагчид харагдах нэмэлт заавар (ж: Шилжүүлсний дараа 9911xxxx руу мессеж бичнэ үү)"
            rows={2}
            maxLength={300}
            className={inputCls}
          />

          {/* Татварын мэдээлэл */}
          <div className="space-y-2 rounded-lg bg-[var(--esl-bg-section)] p-3">
            <div className="text-sm font-semibold text-[var(--esl-text-primary)] flex items-center gap-1.5"><Receipt className="w-4 h-4" /> Татварын мэдээлэл (еБаримтад)</div>
            <input
              value={info.taxId}
              onChange={(e) => setInfo((p) => ({ ...p, taxId: e.target.value }))}
              placeholder="Регистр / ТТД"
              className={inputCls}
            />
            <label className="flex items-center gap-2 text-sm text-[var(--esl-text-primary)]">
              <input type="checkbox" checked={info.vatPayer} onChange={(e) => setInfo((p) => ({ ...p, vatPayer: e.target.checked }))} className="accent-[#E8242C]" />
              НӨАТ төлөгч
            </label>
            <p className="text-[11px] text-[var(--esl-text-muted)]">Худалдан авагчид харагдахгүй. еБаримтыг одоогоор та өөрийн ПОС / еБаримт аппаараа гаргана.</p>
          </div>

          <button
            type="button"
            onClick={save}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-2.5 bg-[#E8242C] text-white rounded-xl text-sm font-semibold hover:bg-[#C41E25] transition-colors disabled:opacity-50"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            Төлбөрийн тохиргоо хадгалах
          </button>
        </div>
      )}
    </div>
  );
}

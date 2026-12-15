'use client';

import { useState } from 'react';
import { CheckCircle2, Loader2, PlayCircle, XCircle } from 'lucide-react';

type Step = { step: string; ok: boolean; detail: string };
type Result = { ok: boolean; steps: Step[]; cleanup: string };

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}` } : {};
}

/** Мөнгөний урсгалын бүрэн шалгалт — захиалга, төлбөр, хүргэлт, дундын данс, шимтгэл, буцаалт, луйвар */
export default function SelfTestPage() {
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [err, setErr] = useState('');

  const runTest = async () => {
    setBusy(true); setErr(''); setRes(null);
    const r = await fetch('/api/admin/self-test', { method: 'POST', headers: headers(), credentials: 'include' }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(false);
    if (b?.success) setRes(b.data); else setErr(b?.error || 'Шалгалт ажиллуулж чадсангүй');
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1 className="m-0 text-2xl font-extrabold text-[var(--esl-text-primary)]">Системийн шалгалт</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">
          Тусгаарлагдсан тест дэлгүүр, худалдан авагч, борлуулагч үүсгэж, жинхэнэ кодын замаар захиалга → төлбөр → хүргэлт → дундын данс → шимтгэл, цуцлалт, луйврын хамгаалалтыг шалгана. Дуусмагц тест бичлэг бүгд устгагдана — бодит хэрэглэгч, дэлгүүрт нөлөөлөхгүй.
        </p>
      </div>
      <button type="button" onClick={runTest} disabled={busy}
        className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none bg-[var(--esl-brand)] px-5 text-sm font-bold text-white disabled:opacity-50">
        {busy ? <Loader2 size={16} className="animate-spin" /> : <PlayCircle size={16} />} {busy ? 'Шалгаж байна…' : 'Шалгалт эхлүүлэх'}
      </button>
      {err && <p className="m-0 text-sm font-semibold text-red-600">{err}</p>}
      {res && (
        <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
          <p className={`m-0 mb-3 text-base font-extrabold ${res.ok ? 'text-emerald-600' : 'text-red-600'}`}>
            {res.ok ? `Бүх ${res.steps.length} шалгалт амжилттай` : `${res.steps.filter((s) => !s.ok).length} шалгалт амжилтгүй`}
          </p>
          <ul className="m-0 list-none space-y-2 p-0">
            {res.steps.map((s, i) => (
              <li key={i} className="flex gap-2 text-sm">
                {s.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-red-600" />}
                <span><b className="text-[var(--esl-text-primary)]">{s.step}</b> <span className="text-[var(--esl-text-muted)]">— {s.detail}</span></span>
              </li>
            ))}
          </ul>
          <p className="m-0 mt-3 text-xs text-[var(--esl-text-muted)]">Цэвэрлэгээ: {res.cleanup}</p>
        </section>
      )}
    </div>
  );
}

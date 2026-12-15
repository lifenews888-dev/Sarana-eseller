'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldAlert } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Flag = {
  id: string; kind: string; severity: string; orderId: string | null; detail: string; createdAt: string;
  seller: { id: string; username: string; legalName: string | null } | null;
};

const KIND: Record<string, string> = {
  self_dealing: 'Өөрөөсөө худалдан авалт',
  duplicate_bank: 'Давхардсан банкны данс',
};

function headers(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Шударга байдлын дохио — систем автоматаар илрүүлсэн сэжигтэй үйлдлүүд */
export default function AdminFraudPage() {
  const toast = useToast();
  const [resolved, setResolved] = useState(false);
  const [rows, setRows] = useState<Flag[] | null>(null);
  const [open, setOpen] = useState(0);

  const load = useCallback(() => {
    fetch(`/api/admin/fraud?resolved=${resolved ? 1 : 0}`, { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => { setRows(b?.success ? b.data.rows : []); if (b?.success) setOpen(b.data.open); })
      .catch(() => setRows([]));
  }, [resolved]);
  useEffect(() => { load(); }, [load]);

  const resolve = async (id: string) => {
    const res = await fetch('/api/admin/fraud', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ id }) }).catch(() => null);
    if (res?.ok) { toast.show('Шийдвэрлэсэн', 'ok'); load(); } else toast.show('Алдаа гарлаа', 'error');
  };

  return (
    <div className="mx-auto max-w-5xl space-y-5 p-4 sm:p-6">
      <div>
        <h1 className="m-0 flex items-center gap-2 text-2xl font-black text-[var(--esl-text-primary)]"><ShieldAlert className="text-red-500" /> Шударга байдал</h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">
          Систем автоматаар хаасан, сэжигтэй үйлдлүүд. Давтагдвал борлуулагчийн эрхийг <Link href="/dashboard/admin/affiliates" className="font-semibold text-[#16a34a] no-underline">Борлуулагчийн өргөдөл</Link> хэсгээс цуцална.
        </p>
      </div>
      <div className="flex gap-2">
        {[{ k: false, l: `Хянах (${open})` }, { k: true, l: 'Шийдвэрлэсэн' }].map((t) => (
          <button key={String(t.k)} type="button" onClick={() => { setRows(null); setResolved(t.k); }}
            className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${resolved === t.k ? 'border-transparent bg-red-600 text-white' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>
            {t.l}
          </button>
        ))}
      </div>
      {rows === null ? (
        <div className="flex h-32 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 className="animate-spin" /></div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--esl-border)] p-10 text-center text-sm text-[var(--esl-text-muted)]">Дохио алга</div>
      ) : (
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
              <div className="min-w-0">
                <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">
                  <span className={`mr-2 rounded px-1.5 py-0.5 text-[11px] font-bold text-white ${r.severity === 'high' ? 'bg-red-600' : 'bg-amber-500'}`}>{r.severity === 'high' ? 'Өндөр' : 'Дунд'}</span>
                  {KIND[r.kind] || r.kind}
                </p>
                <p className="m-0 mt-1 text-sm text-[var(--esl-text-secondary)]">{r.detail}</p>
                <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">
                  {r.seller ? `Борлуулагч: ${r.seller.legalName || ''} @${r.seller.username} · ` : ''}
                  {r.orderId ? `Захиалга …${r.orderId.slice(-6)} · ` : ''}
                  {new Date(r.createdAt).toLocaleString('mn-MN')}
                </p>
              </div>
              {!resolved && (
                <button type="button" onClick={() => resolve(r.id)} className="shrink-0 cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-3 py-1.5 text-sm font-semibold text-[var(--esl-text-primary)]">
                  Шийдвэрлэсэн
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

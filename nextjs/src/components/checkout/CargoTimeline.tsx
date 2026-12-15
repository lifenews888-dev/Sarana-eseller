'use client';

import { Check, Ship } from 'lucide-react';

export type OrderCargo = {
  code?: string; zone: string | null; step: number; cancelled: boolean; label: string;
  steps: string[]; history: { step: number; at?: string }[];
};

/** Гадаадаас карго-гоор ирж буй захиалгын явц — худалдан авагчид */
export default function CargoTimeline({ cargo }: { cargo: OrderCargo | null | undefined }) {
  if (!cargo) return null;
  const when = (i: number) => {
    const at = [...cargo.history].reverse().find((h) => h.step === i)?.at;
    return at ? new Date(at).toLocaleDateString('mn-MN', { month: 'short', day: 'numeric' }) : null;
  };
  return (
    <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><Ship size={17} className="text-[var(--esl-brand)]" /> Гадаадаас ирж буй ачаа</p>
        {cargo.code && <span className="font-mono text-xs text-[var(--esl-text-muted)]">{cargo.code}</span>}
      </div>
      {cargo.cancelled ? (
        <p className="m-0 mt-2 text-sm text-[var(--esl-text-muted)]">Захиалга цуцлагдсан.</p>
      ) : cargo.step < 0 ? (
        <p className="m-0 mt-2 text-sm text-[var(--esl-text-secondary)]">Дэлгүүр нийлүүлэгчид захиалж байна.</p>
      ) : (
        <ol className="m-0 mt-3 list-none space-y-2.5 p-0">
          {cargo.steps.map((label, i) => {
            const done = i <= cargo.step;
            const d = when(i);
            return (
              <li key={i} className="flex items-center gap-3">
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${done ? 'bg-[var(--esl-brand)] text-white' : 'border border-[var(--esl-border)] text-[var(--esl-text-muted)]'}`}>
                  {done ? <Check size={13} /> : i + 1}
                </span>
                <span className={`flex-1 text-sm ${i === cargo.step ? 'font-bold text-[var(--esl-text-primary)]' : done ? 'text-[var(--esl-text-secondary)]' : 'text-[var(--esl-text-muted)]'}`}>{label}</span>
                {done && d && <span className="text-xs text-[var(--esl-text-muted)]">{d}</span>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}

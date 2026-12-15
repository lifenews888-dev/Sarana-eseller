'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, ChevronRight, CircleAlert, ClipboardList, Settings2 } from 'lucide-react';

type Item = { key: string; label: string; hint: string; count: number; href: string; oldestAt: string | null; urgent: boolean };
type Setup = { key: string; label: string; hint: string; done: boolean; href: string };
type Data = { items: Item[]; setup: Setup[]; total: number };

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function waited(iso: string | null): string {
  if (!iso) return '';
  const h = Math.floor((Date.now() - new Date(iso).getTime()) / 3_600_000);
  if (h < 1) return 'саяхан';
  if (h < 24) return `${h} цаг хүлээж байна`;
  return `${Math.floor(h / 24)} өдөр хүлээж байна`;
}

/** Админы нүүр: хүлээгдэж буй бүх ажил нэг дор, хамгийн яаралтай нь эхэндээ */
export default function ActionCenter() {
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = () => fetch('/api/admin/action-items', { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => { if (alive) { if (b?.success) setData(b.data); else setErr(true); } })
      .catch(() => { if (alive) setErr(true); });
    load();
    const id = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(id); };
  }, []);

  if (err && !data) return null;
  if (!data) return <div className="mb-5 h-28 animate-pulse rounded-2xl bg-[var(--esl-bg-section)]" />;

  const open = data.items.filter((i) => i.count > 0).sort((a, b) => Number(b.urgent) - Number(a.urgent) || (a.oldestAt || '').localeCompare(b.oldestAt || ''));
  const missing = data.setup.filter((s) => !s.done);

  return (
    <div className="mb-5 grid gap-4 lg:grid-cols-3">
      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 lg:col-span-2">
        <div className="mb-3 flex items-center gap-2">
          <ClipboardList size={18} className="text-[var(--esl-brand)]" />
          <h2 className="m-0 text-base font-extrabold text-[var(--esl-text-primary)]">
            {data.total > 0 ? `Хийх ажил · ${data.total}` : 'Хийх ажил'}
          </h2>
        </div>
        {open.length === 0 ? (
          <p className="m-0 flex items-center gap-2 rounded-xl bg-emerald-500/10 p-3 text-sm font-semibold text-emerald-700">
            <CheckCircle2 size={16} /> Хүлээгдэж буй ажил алга — бүгд шийдэгдсэн
          </p>
        ) : (
          <ul className="m-0 list-none space-y-2 p-0">
            {open.map((i) => (
              <li key={i.key}>
                <Link href={i.href} prefetch={false}
                  className={`flex items-center gap-3 rounded-xl border p-3 no-underline transition hover:border-[var(--esl-brand)]/40 ${i.urgent ? 'border-red-500/40 bg-red-500/5' : 'border-[var(--esl-border)] bg-[var(--esl-bg-section)]'}`}>
                  <span className={`flex h-9 min-w-9 items-center justify-center rounded-lg px-2 text-sm font-extrabold text-white ${i.urgent ? 'bg-red-600' : 'bg-[var(--esl-brand)]'}`}>{i.count}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-[var(--esl-text-primary)]">{i.label}</span>
                    <span className="block truncate text-[11px] text-[var(--esl-text-muted)]">
                      {i.oldestAt ? <b className={i.urgent ? 'text-red-600' : ''}>{waited(i.oldestAt)}</b> : null}{i.oldestAt ? ' · ' : ''}{i.hint}
                    </span>
                  </span>
                  <ChevronRight size={16} className="shrink-0 text-[var(--esl-text-muted)]" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <div className="mb-3 flex items-center gap-2">
          <Settings2 size={18} className="text-[var(--esl-text-muted)]" />
          <h2 className="m-0 text-base font-extrabold text-[var(--esl-text-primary)]">Тохиргоо {data.setup.length - missing.length}/{data.setup.length}</h2>
        </div>
        <ul className="m-0 list-none space-y-1.5 p-0">
          {data.setup.map((s) => (
            <li key={s.key}>
              <Link href={s.href} prefetch={false} className="flex items-start gap-2 rounded-lg p-1.5 no-underline hover:bg-[var(--esl-bg-section)]">
                {s.done ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" /> : <CircleAlert size={16} className="mt-0.5 shrink-0 text-amber-500" />}
                <span className="min-w-0">
                  <span className={`block text-sm font-semibold ${s.done ? 'text-[var(--esl-text-muted)]' : 'text-[var(--esl-text-primary)]'}`}>{s.label}</span>
                  {!s.done && <span className="block text-[11px] text-[var(--esl-text-muted)]">{s.hint}</span>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

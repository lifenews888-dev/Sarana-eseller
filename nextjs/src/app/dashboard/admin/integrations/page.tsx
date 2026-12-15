'use client';

import { Suspense, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, CircleAlert, CircleDashed, Loader2, Lock, RefreshCw } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import ShopImportsPanel from '@/components/admin/ShopImportsPanel';
import AliExpressConnect from '@/components/admin/AliExpressConnect';

type Field = { key: string; label: string; secret: boolean; optional?: boolean; hint?: string };
type Item = {
  id: string; group: string; name: string; enables: string; fields: Field[]; locked?: boolean; testable?: boolean;
  status: { configured: boolean; partial: boolean; fields: { key: string; set: boolean }[] };
};

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}

/** Платформын бүх гадны холболт — админ нэг дор тохируулна; дэлгүүрүүд зөвхөн хэрэглэнэ */
export default function AdminIntegrationsPage() {
  return <Suspense fallback={null}><AdminIntegrationsInner /></Suspense>;
}

function AdminIntegrationsInner() {
  const toast = useToast();
  const sp = useSearchParams();
  const [items, setItems] = useState<Item[] | null>(null);
  const [canEdit, setCanEdit] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, { ok: boolean; message: string }>>({});
  const [pendingDeploy, setPendingDeploy] = useState(false);
  const [err, setErr] = useState('');
  const [view, setView] = useState<'platform' | 'shops'>(sp.get('view') === 'shops' ? 'shops' : 'platform');

  const load = useCallback(() => {
    fetch('/api/admin/integrations', { headers: headers(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => { if (b?.success) { setItems(b.data.integrations); setCanEdit(b.data.canEdit); } else setErr(b?.error || 'Ачаалж чадсангүй'); })
      .catch(() => setErr('Сүлжээний алдаа'));
  }, []);
  useEffect(() => { load(); }, [load]);
  // AliExpress-ийн зөвшөөрлөөс буцаж ирэхэд үр дүнг харуулна
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const r = q.get('aliexpress');
    if (!r) return;
    if (r === 'connected') toast.show('AliExpress бүртгэл амжилттай холбогдлоо', 'ok');
    else toast.show(`AliExpress холбогдсонгүй: ${q.get('reason') || 'алдаа'}`, 'error');
    window.history.replaceState(null, '', window.location.pathname);
    const t = window.setTimeout(() => setOpen('aliexpress'), 0);
    return () => window.clearTimeout(t);
  }, [toast]);

  const post = async (body: Record<string, unknown>, key: string) => {
    setBusy(key);
    const r = await fetch('/api/admin/integrations', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify(body) }).catch(() => null);
    const b = await r?.json().catch(() => null);
    setBusy(null);
    if (!b?.success) { toast.show(b?.error || 'Алдаа гарлаа', 'error'); return null; }
    return b.data;
  };

  const save = async (it: Item) => {
    const vals = Object.fromEntries(it.fields.map((f) => [f.key, values[f.key] || '']).filter(([, v]) => v));
    const d = await post({ action: 'save', id: it.id, values: vals }, `save-${it.id}`);
    if (d) {
      toast.show(`${d.saved.length} утга Vercel-д хадгалагдлаа. Үйлчлэхийн тулд «Шинэчлэх» дарна уу.`, 'ok');
      setValues((v) => { const n = { ...v }; it.fields.forEach((f) => delete n[f.key]); return n; });
      setPendingDeploy(true);
    }
  };
  const remove = async (it: Item, key: string) => {
    if (!window.confirm(`${key}-г устгах уу? Энэ холболт ажиллахаа болино.`)) return;
    const d = await post({ action: 'remove', id: it.id, key }, `rm-${key}`);
    if (d) { toast.show('Устгалаа. «Шинэчлэх» дарна уу.', 'ok'); setPendingDeploy(true); }
  };
  const test = async (it: Item) => {
    const d = await post({ action: 'test', id: it.id }, `test-${it.id}`);
    if (d) setTests((t) => ({ ...t, [it.id]: d }));
  };
  const redeploy = async () => {
    if (!window.confirm('Сайтыг шинэ тохиргоотой дахин байршуулах уу? (1–2 минут, сайт тасрахгүй)')) return;
    const d = await post({ action: 'redeploy' }, 'redeploy');
    if (d) { toast.show('Шинэчлэлт эхэллээ — 1–2 минутын дараа «Шалгах» дарна уу', 'ok'); setPendingDeploy(false); }
  };

  if (err) return <p className="text-sm text-red-600">{err}</p>;
  if (!items) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-[var(--esl-text-muted)]" /></div>;
  const groups = [...new Set(items.map((i) => i.group))];
  const ready = items.filter((i) => i.status.configured).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Холболтууд</h1>
          <p className="text-sm text-[var(--esl-text-secondary)]">
            Бүх гадны системийн холболтыг эндээс тохируулна — дэлгүүрүүд юу ч тохируулах шаардлагагүй, бүгдэд автоматаар ажиллана.
            Нууц утга зөвхөн Vercel-д шифрлэгдэж хадгалагдах бөгөөд дахин харагдахгүй. {ready}/{items.length} холбогдсон.
          </p>
        </div>
        <button type="button" onClick={redeploy} disabled={!canEdit || busy === 'redeploy'}
          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-none px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 ${pendingDeploy ? 'bg-[var(--esl-brand)]' : 'bg-[var(--esl-text-muted)]'}`}>
          <RefreshCw size={15} className={busy === 'redeploy' ? 'animate-spin' : ''} /> Шинэчлэх (тохиргоог үйлчлүүлэх)
        </button>
      </div>
      <div className="flex gap-2 border-b border-[var(--esl-border)]">
        {([['platform', 'Платформын холболт'], ['shops', 'Дэлгүүрийн бараа оруулах']] as const).map(([k, l]) => (
          <button key={k} type="button" onClick={() => setView(k)}
            className={`-mb-px cursor-pointer border-x-0 border-t-0 border-b-2 bg-transparent px-3 py-2.5 text-sm font-semibold ${view === k ? 'border-b-[var(--esl-brand)] text-[var(--esl-brand)]' : 'border-b-transparent text-[var(--esl-text-muted)]'}`}>{l}</button>
        ))}
      </div>
      {view === 'shops' ? <ShopImportsPanel /> : <>
      {!canEdit && (
        <p className="m-0 rounded-xl border border-amber-500/40 bg-amber-500/5 p-3 text-sm text-amber-700">
          Эндээс тохируулахын тулд эхлээд Vercel холболт (VERCEL_API_TOKEN, VERCEL_PROJECT_ID) Vercel дээр тохируулагдсан байх ёстой. Одоогоор зөвхөн төлөв харагдана.
        </p>
      )}
      {pendingDeploy && <p className="m-0 rounded-xl bg-[var(--esl-brand-bg)] p-3 text-sm font-semibold text-[var(--esl-brand)]">Хадгалсан өөрчлөлт «Шинэчлэх» дарсны дараа үйлчилнэ.</p>}

      {groups.map((g) => (
        <section key={g} className="space-y-2">
          <p className="m-0 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">{g}</p>
          {items.filter((i) => i.group === g).map((it) => {
            const st = it.status;
            const isOpen = open === it.id;
            return (
              <div key={it.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)]">
                <button type="button" onClick={() => setOpen(isOpen ? null : it.id)} className="flex w-full cursor-pointer items-center gap-3 border-none bg-transparent p-4 text-left">
                  {st.configured ? <CheckCircle2 size={20} className="shrink-0 text-emerald-600" /> : st.partial ? <CircleAlert size={20} className="shrink-0 text-amber-500" /> : <CircleDashed size={20} className="shrink-0 text-[var(--esl-text-muted)]" />}
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--esl-text-primary)]">{it.name} {it.locked && <Lock size={12} className="text-[var(--esl-text-muted)]" />}</span>
                    <span className="block text-xs text-[var(--esl-text-muted)]">{it.enables}</span>
                  </span>
                  <span className={`shrink-0 text-xs font-semibold ${st.configured ? 'text-emerald-600' : st.partial ? 'text-amber-600' : 'text-[var(--esl-text-muted)]'}`}>
                    {st.configured ? 'Холбогдсон' : st.partial ? 'Дутуу' : 'Холбогдоогүй'}
                  </span>
                </button>
                {isOpen && (
                  <div className="space-y-3 border-t border-[var(--esl-border)] p-4">
                    {it.locked && <p className="m-0 text-xs text-[var(--esl-text-muted)]">Аюулгүй байдлын үүднээс энэ холболтыг зөвхөн Vercel → Settings → Environment Variables дээр тохируулна.</p>}
                    {it.fields.map((f) => {
                      const set = st.fields.find((x) => x.key === f.key)?.set;
                      return (
                        <label key={f.key} className="block">
                          <span className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--esl-text-muted)]">
                            <span>{f.label}{f.optional ? ' (сонголттой)' : ''} · <code className="font-mono">{f.key}</code></span>
                            <span className={set ? 'text-emerald-600' : ''}>{set ? 'тохируулсан' : 'хоосон'}</span>
                          </span>
                          {!it.locked && (
                            <span className="flex gap-2">
                              <input type={f.secret ? 'password' : 'text'} autoComplete="off" value={values[f.key] || ''} disabled={!canEdit}
                                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                                placeholder={set ? 'Өөрчлөх бол шинэ утга оруулна' : f.hint || 'Утга оруулна'}
                                className="min-w-0 flex-1 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none disabled:opacity-60" />
                              {set && canEdit && (
                                <button type="button" onClick={() => remove(it, f.key)} disabled={busy === `rm-${f.key}`}
                                  className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-2.5 text-xs text-[var(--esl-text-muted)]">Устгах</button>
                              )}
                            </span>
                          )}
                          {f.hint && <span className="mt-0.5 block text-[11px] text-[var(--esl-text-muted)]">{f.hint}</span>}
                        </label>
                      );
                    })}
                    {it.id === 'aliexpress' && <AliExpressConnect onChange={load} />}
                    <div className="flex flex-wrap items-center gap-2">
                      {!it.locked && (
                        <button type="button" onClick={() => save(it)} disabled={!canEdit || busy === `save-${it.id}`}
                          className="cursor-pointer rounded-lg border-none bg-[var(--esl-brand)] px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Хадгалах</button>
                      )}
                      {it.testable && (
                        <button type="button" onClick={() => test(it)} disabled={busy === `test-${it.id}`}
                          className="cursor-pointer rounded-lg border border-[var(--esl-border)] bg-transparent px-4 py-2 text-xs font-semibold text-[var(--esl-text-primary)]">
                          {busy === `test-${it.id}` ? 'Шалгаж байна…' : 'Шалгах'}
                        </button>
                      )}
                      {tests[it.id] && <span className={`text-xs font-semibold ${tests[it.id].ok ? 'text-emerald-600' : 'text-red-600'}`}>{tests[it.id].message}</span>}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      ))}
      </>}
    </div>
  );
}

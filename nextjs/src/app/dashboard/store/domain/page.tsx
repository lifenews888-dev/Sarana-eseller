'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle2, Clock, Copy, ExternalLink, Globe, Loader2, Trash2 } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { confirmDialog } from '@/lib/confirm-dialog';
import { DashboardPage, DashboardHeader } from '@/components/dashboard/DashboardShell';

interface DomainState {
  shopLink: string | null;
  subdomain: string | null;
  subdomainLive: boolean | null;
  domain: string | null;
  verified: boolean;
  planAllowed: boolean;
  planReason: string | null;
  autoConnect: boolean;
  dns: { aRecord: string; cname: string };
  check?: { dns: boolean; vercel: boolean | null };
}

function authHeaders(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

/*
 * Дэлгүүрийн вэбсайтын хаяг & өөрийн домайн.
 * Өмнөх хуудас бүх зүйлийг зөвхөн хөтчийн localStorage-д хадгалж, "баталгаажсан" гэж зохиодог байв.
 */
export default function DomainPage() {
  const toast = useToast();
  const [st, setSt] = useState<DomainState | null>(null);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState<'save' | 'check' | 'remove' | null>(null);

  const call = useCallback(async (method: 'GET' | 'POST' | 'PUT' | 'DELETE', body?: unknown) => {
    const res = await fetch('/api/store/domain', { method, headers: authHeaders(), body: body ? JSON.stringify(body) : undefined });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || j.success === false) throw new Error(j.error || 'Алдаа гарлаа');
    return j.data as DomainState;
  }, []);

  useEffect(() => {
    call('GET').then(setSt).catch((e) => toast.show(e.message, 'error'));
  }, [call, toast]);

  const copy = (t: string) => navigator.clipboard.writeText(t).then(() => toast.show('Хуулагдлаа', 'ok')).catch(() => {});

  async function save() {
    setBusy('save');
    try { setSt(await call('POST', { domain: input })); setInput(''); toast.show('Домайн бүртгэгдлээ — доорх DNS тохиргоог хийнэ үү', 'ok'); }
    catch (e) { toast.show((e as Error).message, 'error'); }
    finally { setBusy(null); }
  }
  async function check() {
    setBusy('check');
    try {
      const s = await call('PUT');
      setSt(s);
      toast.show(s.verified ? 'Домайн холбогдлоо!' : s.check?.dns ? 'DNS зөв — холболт идэвхжихийг хүлээж байна' : 'DNS хараахан заагаагүй байна', s.verified ? 'ok' : 'warn');
    } catch (e) { toast.show((e as Error).message, 'error'); }
    finally { setBusy(null); }
  }
  async function remove() {
    if (!(await confirmDialog('Өөрийн домайныг салгах уу? Энэ хаягаар сайт нээгдэхээ болино.', { okText: 'Салгах', danger: true }))) return;
    setBusy('remove');
    try { setSt(await call('DELETE')); toast.show('Салгагдлаа', 'ok'); }
    catch (e) { toast.show((e as Error).message, 'error'); }
    finally { setBusy(null); }
  }

  const card = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5';

  return (
    <DashboardPage>
      <DashboardHeader badge="Дэлгүүрийн тохиргоо" title="Вэбсайт & домайн" subtitle="Таны дэлгүүр өөрийн брэндтэй бие даасан вэбсайт шиг нээгдэнэ." />

      {!st ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : (
        <div className="space-y-5">
          <section className={card}>
            <h2 className="m-0 mb-3 flex items-center gap-2 text-base font-bold text-[var(--esl-text-primary)]"><Globe className="h-4 w-4" /> Таны сайтын хаяг</h2>
            {st.shopLink && (
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <code className="min-w-0 flex-1 truncate rounded-xl bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]">{st.shopLink}</code>
                <div className="flex gap-2">
                  <button type="button" onClick={() => copy(st.shopLink!)} className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-[var(--esl-border)] bg-transparent px-3 py-2.5 text-sm font-bold text-[var(--esl-text-primary)]"><Copy className="h-4 w-4" /> Хуулах</button>
                  <a href={st.shopLink} target="_blank" rel="noopener noreferrer" className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#E8242C] px-3 py-2.5 text-sm font-bold text-white no-underline"><ExternalLink className="h-4 w-4" /> Нээх</a>
                </div>
              </div>
            )}
            {st.subdomain && (
              <div className="mt-3 rounded-xl bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm">
                <span className="text-[var(--esl-text-muted)]">Богино хаяг: </span>
                {st.subdomainLive ? (
                  <a href={`https://${st.subdomain}`} target="_blank" rel="noopener noreferrer" className="font-bold text-[#E8242C] no-underline">{st.subdomain} ↗</a>
                ) : (
                  <span className="font-bold text-[var(--esl-text-primary)]">{st.subdomain} <span className="font-normal text-amber-600">— бэлтгэгдэж байна (хэдэн минут), хуудсаа дараа дахин нээнэ үү</span></span>
                )}
              </div>
            )}
            <p className="m-0 mt-3 text-xs text-[var(--esl-text-muted)]">
              Нэр, лого, өнгө, нүүр зураг, зарлалаа <Link href="/dashboard/store/store-settings" className="font-bold text-[#E8242C] no-underline">Нүүр хуудас & дизайн</Link>-аас өөрчилнө.
            </p>
          </section>

          <section className={card}>
            <h2 className="m-0 mb-1 text-base font-bold text-[var(--esl-text-primary)]">Өөрийн домайн холбох</h2>
            <p className="m-0 mb-4 text-xs text-[var(--esl-text-muted)]">Жишээ: <b>mystore.mn</b> — худалдан авагч шууд таны сайт руу орно. Домайнаа .mn бүртгэгч (Datacom, Mongolia.mn гэх мэт)-ээс авна.</p>

            {!st.planAllowed ? (
              <div className="rounded-xl bg-amber-500/10 p-4 text-sm text-amber-700">
                {st.planReason || 'Өөрийн домайн Стандарт багцаас эхлэн боломжтой.'}{' '}
                <Link href="/dashboard/store/package" className="font-bold text-[#E8242C] no-underline">Багц харах →</Link>
              </div>
            ) : !st.domain ? (
              <div className="flex flex-col gap-2 sm:flex-row">
                <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="mystore.mn" inputMode="url" autoCapitalize="none"
                  className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
                <button type="button" onClick={() => void save()} disabled={busy !== null || input.trim().length < 4}
                  className="cursor-pointer rounded-xl border-none bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-50">
                  {busy === 'save' ? 'Хадгалж байна…' : 'Холбох'}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <code className="rounded-xl bg-[var(--esl-bg-section)] px-3 py-2 text-sm font-bold text-[var(--esl-text-primary)]">{st.domain}</code>
                  {st.verified ? (
                    <span className="flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-bold text-emerald-600"><CheckCircle2 className="h-3.5 w-3.5" /> Холбогдсон</span>
                  ) : (
                    <span className="flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-bold text-amber-600"><Clock className="h-3.5 w-3.5" /> Хүлээгдэж буй</span>
                  )}
                  {st.verified && (
                    <a href={`https://${st.domain}`} target="_blank" rel="noopener noreferrer" className="text-sm font-bold text-[#E8242C] no-underline">Нээх ↗</a>
                  )}
                </div>

                {!st.verified && (
                  <>
                    <div className="rounded-xl border border-[var(--esl-border)] p-4">
                      <p className="m-0 mb-2 text-sm font-bold text-[var(--esl-text-primary)]">1. Домайн бүртгэгчийнхээ DNS хэсэгт дараах 2 бичлэг нэмнэ:</p>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead><tr className="text-[var(--esl-text-muted)]"><th className="py-1 pr-3">Төрөл</th><th className="py-1 pr-3">Нэр (Host)</th><th className="py-1">Утга</th></tr></thead>
                          <tbody className="font-mono text-[var(--esl-text-primary)]">
                            <tr><td className="py-1 pr-3">A</td><td className="py-1 pr-3">@</td><td className="py-1"><button type="button" onClick={() => copy(st.dns.aRecord)} className="cursor-pointer border-none bg-transparent p-0 font-mono text-[var(--esl-text-primary)]">{st.dns.aRecord} ⧉</button></td></tr>
                            <tr><td className="py-1 pr-3">CNAME</td><td className="py-1 pr-3">www</td><td className="py-1"><button type="button" onClick={() => copy(st.dns.cname)} className="cursor-pointer border-none bg-transparent p-0 font-mono text-[var(--esl-text-primary)]">{st.dns.cname} ⧉</button></td></tr>
                          </tbody>
                        </table>
                      </div>
                      <p className="m-0 mt-2 text-xs text-[var(--esl-text-muted)]">2. DNS шинэчлэгдэхэд 10 минутаас хэдэн цаг болно. Дараа нь «Шалгах» дарна уу.</p>
                      {!st.autoConnect && (
                        <p className="m-0 mt-2 text-xs text-amber-600">DNS зөв болсны дараа eseller-ийн баг домайныг идэвхжүүлнэ (SSL автоматаар).</p>
                      )}
                    </div>
                    {st.check && (
                      <p className="m-0 text-xs text-[var(--esl-text-secondary)]">
                        Сүүлийн шалгалт: DNS {st.check.dns ? '✓ зөв' : '✗ хараахан заагаагүй'}
                        {st.check.dns ? ` · Сайт ${st.check.vercel ? '✓ идэвхтэй' : 'идэвхжүүлэлт хүлээгдэж байна'}` : ''}
                      </p>
                    )}
                  </>
                )}

                <div className="flex gap-2">
                  {!st.verified && (
                    <button type="button" onClick={() => void check()} disabled={busy !== null}
                      className="flex-1 cursor-pointer rounded-xl border-none bg-[#E8242C] px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50 sm:flex-none">
                      {busy === 'check' ? 'Шалгаж байна…' : 'Шалгах'}
                    </button>
                  )}
                  <button type="button" onClick={() => void remove()} disabled={busy !== null}
                    className="flex cursor-pointer items-center gap-1 rounded-xl border border-[var(--esl-border)] bg-transparent px-4 py-2.5 text-sm font-bold text-[var(--esl-text-secondary)] disabled:opacity-50">
                    <Trash2 className="h-4 w-4" /> Салгах
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </DashboardPage>
  );
}

'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, MessageCircle, Save } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import { DashboardPage, DashboardHeader } from '@/components/dashboard/DashboardShell';

/*
 * Чат тохиргоо — худалдан авагч дэлгүүрт анх бичихэд автоматаар илгээгдэх мэндчилгээ.
 * Өмнөх хуудас: хадгалсан тохиргоогоо уншдаггүй (хадгалах бүрт анхны утгаар дарж бичдэг),
 * өнгө / шуурхай хариу / AI туслах тохиргоо нь сайтын хаана ч хэрэглэгддэггүй,
 * утсан дээр 380px тогтмол өргөнтэй тул эвдэрдэг байв.
 */
export default function ChatSettingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [welcome, setWelcome] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const shopKey = user?.store?.slug || 'me';
  const shopName = user?.store?.name || 'Дэлгүүр';

  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetch(`/api/chat/widget/${encodeURIComponent(shopKey)}`)
      .then((r) => r.json())
      .then((j) => {
        if (!alive) return;
        const text = typeof j?.welcomeText === 'string' ? j.welcomeText : '';
        setWelcome(j?.welcomeEnabled ? text : (text && !text.endsWith('-д тавтай морилно уу!') ? text : `Сайн байна уу! ${shopName}-д хандсанд баярлалаа. Удахгүй хариулна.`));
        setEnabled(j?.welcomeEnabled !== false);
      })
      .catch(() => {})
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [user, shopKey, shopName]);

  async function save() {
    setSaving(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch(`/api/chat/widget/${encodeURIComponent(shopKey)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ welcomeText: welcome, welcomeEnabled: enabled }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error || 'Хадгалж чадсангүй');
      toast.show('Хадгалагдлаа', 'ok');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <DashboardPage>
      <DashboardHeader badge="Дэлгүүрийн тохиргоо" title="Чат тохиргоо" subtitle="Худалдан авагч танд анх бичихэд автоматаар илгээгдэх мэндчилгээ." />

      {loading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span>
                <span className="block text-sm font-bold text-[var(--esl-text-primary)]">Автомат мэндчилгээ</span>
                <span className="block text-xs text-[var(--esl-text-muted)]">Шинэ яриа эхлэхэд таны нэрээр илгээгдэнэ</span>
              </span>
              <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="h-5 w-5 accent-[#E8242C]" />
            </label>
            <textarea value={welcome} onChange={(e) => setWelcome(e.target.value.slice(0, 500))} rows={4} disabled={!enabled}
              placeholder="Жишээ: Сайн байна уу! Ажлын цагаар 10 минутад хариулна. Хүргэлт өдөр бүр 14:00 цагт гардаг."
              className="mt-4 w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-3 text-sm text-[var(--esl-text-primary)] outline-none disabled:opacity-50" />
            <div className="mt-1 text-right text-[11px] text-[var(--esl-text-muted)]">{welcome.length}/500</div>
            <button type="button" onClick={() => void save()} disabled={saving}
              className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none bg-[#E8242C] py-3 text-sm font-bold text-white disabled:opacity-60">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Хадгалах
            </button>
          </section>

          <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5">
            <p className="m-0 mb-3 text-xs font-bold uppercase tracking-wide text-[var(--esl-text-muted)]">Худалдан авагчид харагдах нь</p>
            <div className="space-y-2 rounded-xl bg-[var(--esl-bg-section)] p-4">
              {enabled && welcome.trim() && (
                <div className="w-fit max-w-[80%] rounded-2xl rounded-bl-md bg-[var(--esl-bg-card)] px-3 py-2 text-sm text-[var(--esl-text-primary)]">
                  <span className="mb-0.5 block text-[10px] font-bold text-[var(--esl-text-muted)]">{shopName}</span>
                  {welcome}
                </div>
              )}
              <div className="ml-auto w-fit max-w-[80%] rounded-2xl rounded-br-md bg-[#E8242C] px-3 py-2 text-sm text-white">Сайн байна уу, энэ бараа байгаа юу?</div>
            </div>
            <Link href="/dashboard/store/chat" className="mt-4 flex items-center gap-2 text-sm font-bold text-[#E8242C] no-underline">
              <MessageCircle className="h-4 w-4" /> Ирсэн чатууд руу очих →
            </Link>
          </section>
        </div>
      )}
    </DashboardPage>
  );
}

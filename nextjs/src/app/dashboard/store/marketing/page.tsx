'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { Copy, Download, Link2, Megaphone, QrCode, Sparkles, Tag, Users } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import { DashboardPage, DashboardHeader } from '@/components/dashboard/DashboardShell';

/*
 * Маркетинг — дэлгүүрийн холбоос, QR, бэлэн текст.
 * Өмнө нь: зохиомол статистик (142 клик, 38 хуваалцсан, 12 захиалагч), ажилладаггүй /store/username холбоос,
 * утгагүй "реферал" линк, "Хурдан хүргэлт / Хямд үнэ" гэх баталгаагүй текст байв.
 */

const TEMPLATES = [
  {
    platform: 'Facebook',
    text: (url: string, name: string) =>
      `🛍️ ${name} — одоо eseller.mn дээр!\n\nБүх бараагаа нэг дороос үзэж, онлайнаар захиалаарай.\n\n👉 ${url}`,
  },
  {
    platform: 'Instagram',
    text: (url: string, name: string) =>
      `✨ ${name} онлайн дэлгүүр нээгдлээ\n\nШинэ бараанууд, үнэ, захиалга — холбоосоор орж үзээрэй.\n🔗 ${url}\n\n#eseller #онлайндэлгүүр`,
  },
  {
    platform: 'Мессеж',
    text: (url: string, name: string) =>
      `Сайн байна уу! ${name} дэлгүүрийн бараануудыг эндээс үзэж, захиалах боломжтой: ${url}`,
  },
];

export default function MarketingPage() {
  const { user } = useAuth();
  const toast = useToast();
  const storeName = user?.store?.name || 'Миний дэлгүүр';
  const slug = user?.store?.slug || '';
  const storeUrl = slug ? `https://eseller.mn/s/${slug}` : '';
  const [qr, setQr] = useState('');

  useEffect(() => {
    if (!storeUrl) return;
    QRCode.toDataURL(storeUrl, { width: 720, margin: 2, errorCorrectionLevel: 'M' }).then(setQr).catch(() => setQr(''));
  }, [storeUrl]);

  function copy(text: string, label: string) {
    navigator.clipboard.writeText(text)
      .then(() => toast.show(`${label} хуулагдлаа`, 'ok'))
      .catch(() => toast.show('Хуулах боломжгүй байна', 'error'));
  }

  const card = 'rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5';

  return (
    <DashboardPage>
      <DashboardHeader badge="Маркетинг & өсөлт" title="Дэлгүүрээ сурталчлах" subtitle="Холбоос, QR код, бэлэн текст — хуулж аваад нийтлэхэд бэлэн." />

      {!storeUrl ? (
        <div className={card}>Дэлгүүрийн хаяг (slug) тохируулаагүй байна.{' '}
          <Link href="/dashboard/store/store-settings" className="font-bold text-[#E8242C] no-underline">Тохируулах →</Link></div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className={card}>
            <h2 className="m-0 mb-1 flex items-center gap-2 text-base font-bold text-[var(--esl-text-primary)]"><Link2 className="h-4 w-4" /> Дэлгүүрийн холбоос</h2>
            <p className="m-0 mb-3 text-xs text-[var(--esl-text-muted)]">FB пэйж, Instagram bio, мессежэндээ тавина.</p>
            <div className="flex gap-2">
              <input readOnly value={storeUrl} className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
              <button type="button" onClick={() => copy(storeUrl, 'Холбоос')}
                className="flex cursor-pointer items-center gap-1 rounded-xl border-none bg-[#E8242C] px-4 text-sm font-bold text-white"><Copy className="h-4 w-4" /> Хуулах</button>
            </div>
          </section>

          <section className={card}>
            <h2 className="m-0 mb-1 flex items-center gap-2 text-base font-bold text-[var(--esl-text-primary)]"><QrCode className="h-4 w-4" /> QR код</h2>
            <p className="m-0 mb-3 text-xs text-[var(--esl-text-muted)]">Лангуу, уут, нэрийн хуудсан дээр хэвлэж тавина.</p>
            <div className="flex items-center gap-4">
              {qr ? <img src={qr} alt="Дэлгүүрийн QR" className="h-32 w-32 rounded-lg bg-white p-1" /> : <div className="h-32 w-32 animate-pulse rounded-lg bg-[var(--esl-bg-section)]" />}
              {qr && (
                <a href={qr} download={`eseller-${slug}-qr.png`}
                  className="flex items-center gap-1 rounded-xl border border-[var(--esl-border)] px-4 py-2.5 text-sm font-bold text-[var(--esl-text-primary)] no-underline">
                  <Download className="h-4 w-4" /> PNG татах
                </a>
              )}
            </div>
          </section>

          <section className={`${card} lg:col-span-2`}>
            <h2 className="m-0 mb-1 flex items-center gap-2 text-base font-bold text-[var(--esl-text-primary)]"><Megaphone className="h-4 w-4" /> Бэлэн текст</h2>
            <p className="m-0 mb-3 text-xs text-[var(--esl-text-muted)]">Хүргэлт, хямдрал зэрэг нөхцөлөө өөрөө нэмж бичээрэй.</p>
            <div className="grid gap-3 md:grid-cols-3">
              {TEMPLATES.map((t) => {
                const text = t.text(storeUrl, storeName);
                return (
                  <div key={t.platform} className="rounded-xl border border-[var(--esl-border)] p-3">
                    <div className="mb-2 text-xs font-bold text-[var(--esl-text-secondary)]">{t.platform}</div>
                    <pre className="m-0 mb-3 max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg bg-[var(--esl-bg-section)] p-3 font-sans text-xs text-[var(--esl-text-secondary)]">{text}</pre>
                    <button type="button" onClick={() => copy(text, `${t.platform} текст`)}
                      className="w-full cursor-pointer rounded-lg border-none bg-[var(--esl-bg-section)] py-2 text-sm font-semibold text-[var(--esl-text-primary)]">Текст хуулах</button>
                  </div>
                );
              })}
            </div>
          </section>

          {[
            { href: '/dashboard/store/ai-poster', icon: Sparkles, title: 'AI постер', desc: 'Барааныхаа зургаар FB/IG-д бэлэн постер хийх' },
            { href: '/dashboard/store/promo-codes', icon: Tag, title: 'Промо код', desc: 'Хямдралын код үүсгэж хуваалцах' },
            { href: '/dashboard/store/products', icon: Users, title: 'Борлуулагчдад нээх', desc: 'Бараандаа комисс тохируулбал борлуулагчид зарж өгнө' },
          ].map((l) => (
            <Link key={l.href} href={l.href} prefetch={false} className={`${card} flex items-center gap-3 no-underline`}>
              <l.icon className="h-5 w-5 shrink-0 text-[#E8242C]" />
              <span>
                <span className="block text-sm font-bold text-[var(--esl-text-primary)]">{l.title}</span>
                <span className="block text-xs text-[var(--esl-text-muted)]">{l.desc}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </DashboardPage>
  );
}

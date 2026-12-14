'use client';

import Link from 'next/link';
import { Menu, Search, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import SafeImage from '@/components/ui/SafeImage';

/**
 * Дэлгүүрийн өөрийн вэбсайтын толгой ба хөл.
 * Дэлгүүрийн холбоосоор (eseller.mn/s/…, дэлгүүр.eseller.mn, өөрийн домайн) ороход
 * eseller-ийн ерөнхий цэсний оронд тухайн дэлгүүрийн брэндтэй бие даасан сайт шиг харагдана.
 */
export function ShopSiteHeader({
  name, logoUrl, primaryColor, cartCount, base, onHome = false, announcement, hasSale = false, hasBlog = false,
}: {
  name: string; logoUrl?: string | null; primaryColor: string; cartCount: number; base: string; onHome?: boolean;
  /** Дээд талын гүйдэг зарлал */
  announcement?: string;
  /** Хямдралтай бараа байвал цэсэнд "Хямдрал" */
  hasSale?: boolean;
  /** Нийтлэл байвал цэсэнд "Нийтлэл" */
  hasBlog?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Нүүр дээр хэсэг рүү гүйлгэнэ; бараа/сагс/төлбөрийн хуудаснаас нүүрний тухайн хэсэг рүү буцна
  const home = base || '/';
  const anchor = (id: string) => (onHome ? `#${id}` : `${home}#${id}`);
  const links = [
    { href: anchor('products'), label: 'Бүтээгдэхүүн', sale: false },
    ...(hasSale ? [{ href: onHome ? '?tab=sale#products' : `${home}?tab=sale#products`, label: 'Хямдрал', sale: true }] : []),
    ...(hasBlog ? [{ href: `${base}/blog`, label: 'Нийтлэл', sale: false }] : []),
    { href: anchor('about'), label: 'Бидний тухай', sale: false },
    { href: anchor('contact'), label: 'Холбоо барих', sale: false },
  ];
  const iconBtn = 'relative flex h-10 w-10 items-center justify-center rounded-full no-underline transition hover:bg-[var(--esl-bg-section)]';
  return (
    <>
      {announcement && (
        <div className="overflow-hidden py-2 text-xs font-semibold text-white sm:text-sm" style={{ background: `color-mix(in srgb, ${primaryColor} 70%, #000)` }}>
          <div className="esl-marquee flex w-max gap-16 whitespace-nowrap">
            {Array.from({ length: 6 }).map((_, i) => <span key={i} aria-hidden={i > 0}>✦ {announcement}</span>)}
          </div>
          <style>{`@keyframes eslMarquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}.esl-marquee{animation:eslMarquee 40s linear infinite}@media (prefers-reduced-motion:reduce){.esl-marquee{animation:none}}`}</style>
        </div>
      )}
      <header className="sticky top-0 z-40 border-b backdrop-blur" style={{ background: 'color-mix(in srgb, var(--esl-bg-page) 88%, transparent)', borderColor: 'var(--esl-border)' }}>
        <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-4 sm:h-[72px] sm:px-6 md:grid-cols-[1fr_auto_1fr]">
          <a href={onHome ? '#top' : home} className="flex min-w-0 items-center gap-2.5 no-underline">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full ring-1 ring-[var(--esl-border)]" style={{ background: logoUrl ? '#fff' : primaryColor }}>
              {logoUrl ? <SafeImage src={logoUrl} alt={name} className="h-full w-full object-cover" /> : <span className="text-lg font-black text-white">{name.charAt(0).toUpperCase()}</span>}
            </span>
            <span className="truncate text-base font-black sm:text-lg" style={{ color: 'var(--esl-text-primary)' }}>{name}</span>
          </a>
          <nav className="hidden items-center gap-7 md:flex">
            {links.map((l) => (
              <a key={l.label} href={l.href} className="text-sm font-semibold no-underline transition hover:opacity-100"
                style={{ color: l.sale ? `color-mix(in srgb, ${primaryColor} 45%, #ff8f8f)` : 'var(--esl-text-secondary)' }}>{l.label}</a>
            ))}
          </nav>
          <div className="flex items-center justify-end gap-1" style={{ color: 'var(--esl-text-primary)' }}>
            <a href={onHome ? '#products' : `${home}?focus=search#products`} aria-label="Хайх" className={iconBtn} style={{ color: 'inherit' }}
              onClick={() => { if (onHome) window.setTimeout(() => document.getElementById('shop-search')?.focus(), 400); }}>
              <Search className="h-5 w-5" />
            </a>
            <Link href={`${base}/cart`} prefetch={false} aria-label="Сагс" className={iconBtn} style={{ color: 'inherit' }}>
              <ShoppingBag className="h-5 w-5" />
              {cartCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-black text-white" style={{ background: primaryColor }}>
                  {cartCount}
                </span>
              )}
            </Link>
            <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Цэс"
              className={`${iconBtn} cursor-pointer border-0 bg-transparent md:hidden`} style={{ color: 'inherit' }}>
              {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {open && (
          <nav className="border-t px-4 py-2 md:hidden" style={{ borderColor: 'var(--esl-border)' }}>
            {links.map((l) => (
              <a key={l.label} href={l.href} onClick={() => setOpen(false)} className="block py-3 text-sm font-semibold no-underline" style={{ color: 'var(--esl-text-primary)' }}>{l.label}</a>
            ))}
          </nav>
        )}
      </header>
    </>
  );
}

export function ShopSiteFooter({
  name, phone, email, location, footerText, primaryColor, base = '', onHome = false, about, socials = [], hasBlog = false, hasFaq = false,
}: {
  name: string; phone?: string; email?: string; location?: string; footerText?: string; primaryColor: string;
  base?: string; onHome?: boolean;
  /** Дэлгүүрийн товч танилцуулга */
  about?: string;
  socials?: { key: string; label: string; url: string }[];
  hasBlog?: boolean;
  hasFaq?: boolean;
}) {
  const year = new Date().getFullYear();
  const home = base || '/';
  const anchor = (id: string) => (onHome ? `#${id}` : `${home}#${id}`);
  const menu = [
    { href: anchor('products'), label: 'Бүтээгдэхүүн' },
    ...(hasBlog ? [{ href: `${base}/blog`, label: 'Нийтлэл' }] : []),
    ...(hasFaq ? [{ href: anchor('faq'), label: 'Түгээмэл асуулт' }] : []),
    { href: anchor('terms'), label: 'Хүргэлт, төлбөрийн нөхцөл' },
    { href: anchor('about'), label: 'Бидний тухай' },
  ];
  const head = 'm-0 mb-3 text-sm font-black';
  return (
    <footer className="border-t" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-section)' }}>
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-[1.3fr_1fr_1.2fr]">
        <div>
          <p className="m-0 text-lg font-black" style={{ color: 'var(--esl-text-primary)' }}>{name}</p>
          {about && <p className="m-0 mt-3 line-clamp-4 text-sm leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{about}</p>}
          {socials.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {socials.map((s) => (
                <a key={s.key} href={s.url} target="_blank" rel="noopener noreferrer"
                  className="rounded-full border px-3 py-1.5 text-xs font-semibold no-underline"
                  style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}>{s.label}</a>
              ))}
            </div>
          )}
        </div>
        <div>
          <p className={head} style={{ color: 'var(--esl-text-primary)' }}>Туслах цэс</p>
          <ul className="m-0 list-none space-y-2.5 p-0 text-sm">
            {menu.map((m) => (
              <li key={m.label}><a href={m.href} className="no-underline" style={{ color: 'var(--esl-text-secondary)' }}>{m.label}</a></li>
            ))}
          </ul>
        </div>
        <div>
          <p className={head} style={{ color: 'var(--esl-text-primary)' }}>Холбоо барих</p>
          <ul className="m-0 list-none space-y-2.5 p-0 text-sm" style={{ color: 'var(--esl-text-secondary)' }}>
            {location && <li>Хаяг: {location}</li>}
            {phone && <li>Утас: <a href={`tel:${phone}`} className="font-semibold no-underline" style={{ color: primaryColor }}>{phone}</a></li>}
            {email && <li>И-мэйл: <a href={`mailto:${email}`} className="no-underline" style={{ color: 'var(--esl-text-secondary)' }}>{email}</a></li>}
            {footerText && <li className="whitespace-pre-line">{footerText}</li>}
          </ul>
        </div>
      </div>
      <div className="mx-auto max-w-6xl border-t px-4 py-5 text-xs sm:px-6" style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-muted)' }}>
        © {year} {name} · <a href="https://eseller.mn/terms" className="no-underline" style={{ color: 'var(--esl-text-muted)' }}>Үйлчилгээний нөхцөл</a> · <a href="https://eseller.mn" className="font-semibold no-underline" style={{ color: 'var(--esl-text-muted)' }}>eseller.mn</a> платформ дээр ажилладаг
      </div>
    </footer>
  );
}

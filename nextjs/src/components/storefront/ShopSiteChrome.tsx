'use client';

import Link from 'next/link';
import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import SafeImage from '@/components/ui/SafeImage';

/**
 * Дэлгүүрийн өөрийн вэбсайтын толгой ба хөл.
 * Дэлгүүрийн холбоосоор (eseller.mn/s/…, дэлгүүр.eseller.mn, өөрийн домайн) ороход
 * eseller-ийн ерөнхий цэсний оронд тухайн дэлгүүрийн брэндтэй бие даасан сайт шиг харагдана.
 */
export function ShopSiteHeader({
  name, logoUrl, primaryColor, cartCount, base, onHome = false,
}: { name: string; logoUrl?: string | null; primaryColor: string; cartCount: number; base: string; onHome?: boolean }) {
  const [open, setOpen] = useState(false);
  // Нүүр дээр хэсэг рүү гүйлгэнэ; бараа/сагс/төлбөрийн хуудаснаас нүүрний тухайн хэсэг рүү буцна
  const home = base || '/';
  const anchor = (id: string) => (onHome ? `#${id}` : `${home}#${id}`);
  const links = [
    { href: anchor('products'), label: 'Бараа' },
    { href: anchor('about'), label: 'Бидний тухай' },
    { href: anchor('contact'), label: 'Холбоо барих' },
  ];
  return (
    <header className="sticky top-0 z-40 border-b backdrop-blur" style={{ background: 'color-mix(in srgb, var(--esl-bg-card) 92%, transparent)', borderColor: 'var(--esl-border)' }}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:px-6">
        <a href={onHome ? '#top' : home} className="flex min-w-0 items-center gap-2.5 no-underline">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl" style={{ background: logoUrl ? '#fff' : primaryColor }}>
            {logoUrl ? <SafeImage src={logoUrl} alt={name} className="h-full w-full object-cover" /> : <span className="text-lg font-black text-white">{name.charAt(0).toUpperCase()}</span>}
          </span>
          <span className="truncate text-base font-black sm:text-lg" style={{ color: 'var(--esl-text-primary)' }}>{name}</span>
        </a>
        <nav className="ml-auto hidden items-center gap-6 md:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-semibold no-underline" style={{ color: 'var(--esl-text-secondary)' }}>{l.label}</a>
          ))}
        </nav>
        <Link href={`${base}/cart`} prefetch={false} aria-label="Сагс"
          className="relative ml-auto flex h-10 w-10 items-center justify-center rounded-xl no-underline md:ml-2" style={{ background: primaryColor, color: '#fff' }}>
          <ShoppingBag className="h-5 w-5" />
          {cartCount > 0 && (
            <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-white px-1 text-[11px] font-black" style={{ color: primaryColor, boxShadow: '0 0 0 2px ' + primaryColor }}>
              {cartCount}
            </span>
          )}
        </Link>
        <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Цэс"
          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl border bg-transparent md:hidden" style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-primary)' }}>
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <nav className="border-t px-4 py-2 md:hidden" style={{ borderColor: 'var(--esl-border)' }}>
          {links.map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block py-3 text-sm font-semibold no-underline" style={{ color: 'var(--esl-text-primary)' }}>{l.label}</a>
          ))}
        </nav>
      )}
    </header>
  );
}

export function ShopSiteFooter({
  name, phone, email, location, footerText, primaryColor,
}: { name: string; phone?: string; email?: string; location?: string; footerText?: string; primaryColor: string }) {
  const year = new Date().getFullYear();
  return (
    <footer className="mt-4 border-t" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-card)' }}>
      <div className="mx-auto grid max-w-6xl gap-6 px-4 py-10 sm:grid-cols-2 sm:px-6">
        <div>
          <p className="m-0 text-base font-black" style={{ color: 'var(--esl-text-primary)' }}>{name}</p>
          {footerText && <p className="m-0 mt-2 whitespace-pre-line text-sm" style={{ color: 'var(--esl-text-muted)' }}>{footerText}</p>}
        </div>
        <div className="space-y-1.5 text-sm sm:text-right" style={{ color: 'var(--esl-text-secondary)' }}>
          {phone && <p className="m-0"><a href={`tel:${phone}`} className="no-underline" style={{ color: primaryColor }}>{phone}</a></p>}
          {email && <p className="m-0">{email}</p>}
          {location && <p className="m-0">{location}</p>}
        </div>
      </div>
      <div className="border-t py-4 text-center text-xs" style={{ borderColor: 'var(--esl-border)', color: 'var(--esl-text-muted)' }}>
        © {year} {name} · <a href="https://eseller.mn/terms" className="no-underline" style={{ color: 'var(--esl-text-muted)' }}>Үйлчилгээний нөхцөл</a> · <a href="https://eseller.mn" className="no-underline" style={{ color: 'var(--esl-text-muted)' }}>eseller.mn</a> дээр бүтээв
      </div>
    </footer>
  );
}

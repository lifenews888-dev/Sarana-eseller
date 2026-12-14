import type { CSSProperties } from 'react';

export type ShopTheme = 'light' | 'brand';

/** storefrontConfig.siteTheme → 'light' (анхны утга: цагаан, цэвэр) эсвэл 'brand' (брэндийн өнгөтэй бараан) */
export function readShopTheme(cfg: Record<string, unknown> | null | undefined): ShopTheme {
  return cfg?.siteTheme === 'brand' ? 'brand' : 'light';
}

/** Цагаан загвар — хэрэглэгчийн eseller дээрх харанхуй горимоос үл хамааран дэлгүүрийн сайт цагаан */
const LIGHT: CSSProperties = {
  ['--esl-bg-page' as string]: '#ffffff',
  ['--esl-bg-card' as string]: '#ffffff',
  ['--esl-bg-section' as string]: '#f6f6f4',
  ['--esl-bg-elevated' as string]: '#f2f2f0',
  ['--esl-bg-muted' as string]: '#f2f2f0',
  ['--esl-bg-input' as string]: '#ffffff',
  ['--esl-border' as string]: '#e8e8e5',
  ['--esl-border-strong' as string]: '#d4d4d0',
  ['--esl-text-primary' as string]: '#141414',
  ['--esl-text' as string]: '#141414',
  ['--esl-text-secondary' as string]: '#3f3f3c',
  ['--esl-text-muted' as string]: '#76766f',
  ['--esl-text-disabled' as string]: '#a8a8a2',
  ['--esl-shadow-card' as string]: '0 1px 2px rgba(0,0,0,.05)',
  colorScheme: 'light',
  background: '#ffffff',
  color: '#141414',
};

/**
 * Дэлгүүрийн сайтыг брэндийн өнгөөр будна: дэвсгэр, карт, хүрээ нь брэндийн өнгийн бараан сүүдэр,
 * бичиг цайвар. eseller-ийн CSS хувьсагчдыг дарж бичдэг тул доторх бүх бүрэлдэхүүн автоматаар дагана.
 */
export function shopThemeStyle(primary: string, theme: ShopTheme): CSSProperties {
  if (theme !== 'brand') return LIGHT;
  const mix = (pct: number, base: string) => `color-mix(in srgb, ${primary} ${pct}%, ${base})`;
  return {
    ['--esl-bg-page' as string]: mix(20, '#070807'),
    ['--esl-bg-card' as string]: mix(26, '#111311'),
    ['--esl-bg-section' as string]: mix(23, '#0c0e0c'),
    ['--esl-bg-elevated' as string]: mix(32, '#161816'),
    ['--esl-bg-muted' as string]: mix(30, '#151715'),
    ['--esl-bg-input' as string]: mix(18, '#0d0f0d'),
    ['--esl-border' as string]: mix(30, '#2b2e2b'),
    ['--esl-border-strong' as string]: mix(40, '#3a3d3a'),
    ['--esl-text-primary' as string]: '#f4f4f2',
    ['--esl-text' as string]: '#f4f4f2',
    ['--esl-text-secondary' as string]: 'rgba(244,244,242,.8)',
    ['--esl-text-muted' as string]: 'rgba(244,244,242,.58)',
    ['--esl-text-disabled' as string]: 'rgba(244,244,242,.38)',
    ['--esl-shadow-card' as string]: '0 1px 2px rgba(0,0,0,.35)',
    colorScheme: 'dark',
    background: 'var(--esl-bg-page)',
    color: 'var(--esl-text-primary)',
  };
}

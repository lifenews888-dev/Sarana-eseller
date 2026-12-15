// Платформын шимтгэл — НЭГ эх сурвалж. Админ «Шимтгэл» хуудаснаас өөрчилнө (SystemSettings.platformFee).
// Төлбөр, дундын данс, POS, борлуулагчийн комисс, тайлан, буух үнийн тооцоолуур бүгд үүнийг уншина.
import { prisma } from '@/lib/prisma';
import { PLATFORM_FEE_RATE_PUBLIC } from '@/lib/landed-cost-constants';

export const DEFAULT_PLATFORM_FEE_PCT = PLATFORM_FEE_RATE_PUBLIC * 100; // 2
export const PLATFORM_FEE_MIN = 0;
export const PLATFORM_FEE_MAX = 20;

export function clampFeePct(v: unknown): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.min(PLATFORM_FEE_MAX, Math.max(PLATFORM_FEE_MIN, n)) * 100) / 100;
}

let cache: { pct: number; at: number } | null = null;
const TTL = 60_000;

/** Одоогийн платформын шимтгэл (%) — 1 минут кэштэй */
export async function getPlatformFeePct(): Promise<number> {
  if (cache && Date.now() - cache.at < TTL) return cache.pct;
  const row = await prisma.systemSettings.findFirst({ where: { key: 'main' }, select: { platformFee: true } }).catch(() => null);
  const pct = clampFeePct(row?.platformFee) ?? DEFAULT_PLATFORM_FEE_PCT;
  cache = { pct, at: Date.now() };
  return pct;
}

/** Синхрон хэрэглээнд: хамгийн сүүлд уншсан утга (анх 2%) */
export function platformFeePctCached(): number {
  return cache?.pct ?? DEFAULT_PLATFORM_FEE_PCT;
}

export async function setPlatformFeePct(pct: number): Promise<number> {
  const v = clampFeePct(pct);
  if (v === null) throw new Error('Шимтгэлийн хувь буруу');
  await prisma.systemSettings.upsert({ where: { key: 'main' }, update: { platformFee: v }, create: { key: 'main', platformFee: v } });
  cache = { pct: v, at: Date.now() };
  return v;
}

export function platformFeeOf(amount: number, pct: number): number {
  return Math.round((Number(amount) || 0) * pct / 100);
}

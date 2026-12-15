'use client';
import { useEffect, useState } from 'react';

let shared: number | null = null;
let inflight: Promise<number> | null = null;

/** Клиентэд платформын шимтгэл (%) — админы тохиргооноос; ачаалах хүртэл 2 */
export function usePlatformFeePct(): number {
  const [pct, setPct] = useState<number>(shared ?? 2);
  useEffect(() => {
    if (shared !== null) return;
    inflight ??= fetch('/api/platform/fee').then((r) => r.json()).then((d) => {
      const v = Number(d?.platformFeePct);
      shared = Number.isFinite(v) ? v : 2;
      return shared;
    }).catch(() => 2);
    let alive = true;
    inflight.then((v) => { if (alive) setPct(v); });
    return () => { alive = false; };
  }, []);
  return pct;
}

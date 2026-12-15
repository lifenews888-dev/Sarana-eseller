'use client';
import { usePlatformFeePct } from '@/lib/hooks/usePlatformFee';

/** Админы тохируулсан платформын шимтгэл (бүх дэлгүүрт ижил) */
export default function PlatformFeeText({ prefix = 'Платформын шимтгэл', suffix = ' — бүх дэлгүүрт ижил' }: { prefix?: string; suffix?: string }) {
  const pct = usePlatformFeePct();
  return <>{prefix} {pct}%{suffix}</>;
}

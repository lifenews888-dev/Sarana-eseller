import { NextResponse } from 'next/server';
import { getPlatformFeePct } from '@/lib/platform-fee';

// GET /api/platform/fee — платформын шимтгэл (%) нийтэд ил тод харуулахад
export async function GET() {
  const pct = await getPlatformFeePct();
  return NextResponse.json({ platformFeePct: pct }, { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } });
}

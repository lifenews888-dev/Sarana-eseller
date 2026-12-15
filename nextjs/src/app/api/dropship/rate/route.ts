import { NextResponse } from 'next/server';
import { getUsdRate } from '@/lib/fx';
import { getPlatformFeePct } from '@/lib/platform-fee';

// GET /api/dropship/rate — тооцоолуурт өнөөдрийн ханш
export async function GET() {
  const rate = await getUsdRate();
  if (!rate) return NextResponse.json({ error: 'Ханш авч чадсангүй' }, { status: 502 });
  return NextResponse.json({ usdRate: rate, platformFeePct: await getPlatformFeePct() });
}

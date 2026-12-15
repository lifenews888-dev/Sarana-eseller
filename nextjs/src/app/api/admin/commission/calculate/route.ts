import { NextRequest, NextResponse } from 'next/server';
import { requireAdminDB } from '@/lib/api-auth';
import { getPlatformFeePct, platformFeeOf } from '@/lib/platform-fee';

// POST /api/admin/commission/calculate { orderTotal, affiliatePct? } — бодит дүрмээр жишээ тооцоо
export async function POST(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;
  const body = await req.json().catch(() => ({}));
  const total = Math.max(0, Math.round(Number(body?.orderTotal) || 0));
  const affPct = Math.min(50, Math.max(0, Number(body?.affiliatePct) || 0));
  const feePct = await getPlatformFeePct();
  const platform = platformFeeOf(total, feePct);
  const affiliate = Math.round(total * affPct / 100);
  return NextResponse.json({ total, feePct, platform, affiliatePct: affPct, affiliate, shop: Math.max(0, total - platform - affiliate) });
}

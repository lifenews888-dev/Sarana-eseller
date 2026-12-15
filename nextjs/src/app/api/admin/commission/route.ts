import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminDB } from '@/lib/api-auth';
import { getPlatformFeePct, setPlatformFeePct, clampFeePct, PLATFORM_FEE_MIN, PLATFORM_FEE_MAX } from '@/lib/platform-fee';
import { clampDeliveryPct, getDeliveryCommissionPct, setDeliveryCommissionPct, DELIVERY_COMMISSION_MAX } from '@/lib/delivery-pay';
import { DELIVERY_FEE } from '@/lib/order-pricing-constants';

// GET/PATCH /api/admin/commission — платформын шимтгэл (НЭГ эх сурвалж, бодит тооцоонд шууд үйлчилнэ)
export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;
  const last = await prisma.adminLog.findFirst({ where: { action: 'platform_fee.update' }, orderBy: { createdAt: 'desc' }, select: { createdAt: true, after: true } }).catch(() => null);
  return NextResponse.json({
    platformFeePct: await getPlatformFeePct(),
    min: PLATFORM_FEE_MIN,
    max: PLATFORM_FEE_MAX,
    affiliateMaxPct: 50,
    deliveryCommissionPct: await getDeliveryCommissionPct(),
    deliveryCommissionMax: DELIVERY_COMMISSION_MAX,
    ubDeliveryFee: DELIVERY_FEE,
    lastChange: last ? { at: last.createdAt, ...(last.after as object) } : null,
  });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;
  const body = await req.json().catch(() => ({}));
  // Хүргэлтийн шимтгэл (жолоочийн хөлснөөс)
  if (body?.deliveryCommissionPct !== undefined) {
    const d = clampDeliveryPct(body.deliveryCommissionPct);
    if (d === null || Number(body.deliveryCommissionPct) !== d) return NextResponse.json({ error: `Хүргэлтийн шимтгэл 0–${DELIVERY_COMMISSION_MAX}% хооронд байна` }, { status: 400 });
    const beforeD = await getDeliveryCommissionPct();
    const savedD = await setDeliveryCommissionPct(d);
    await prisma.adminLog.create({ data: { adminId: admin.id, action: 'delivery_commission.update', before: { deliveryCommissionPct: beforeD }, after: { deliveryCommissionPct: savedD } } }).catch(() => null);
    return NextResponse.json({ success: true, deliveryCommissionPct: savedD });
  }
  const pct = clampFeePct(body?.platformFeePct);
  if (pct === null || Number(body?.platformFeePct) !== pct) {
    return NextResponse.json({ error: `Шимтгэл ${PLATFORM_FEE_MIN}–${PLATFORM_FEE_MAX}% хооронд байна` }, { status: 400 });
  }
  const before = await getPlatformFeePct();
  const saved = await setPlatformFeePct(pct);
  await prisma.adminLog.create({ data: { adminId: admin.id, action: 'platform_fee.update', before: { platformFeePct: before }, after: { platformFeePct: saved } } }).catch(() => null);
  return NextResponse.json({ success: true, platformFeePct: saved });
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { parseShopPaymentInfo } from '@/lib/shop-payment';

// GET/PUT /api/affiliate/payout-info — дэлгүүрүүд комисс шилжүүлэх борлуулагчийн данс
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { payoutInfo: true } });
  if (!profile) return errorJson('Борлуулагчийн бүртгэл олдсонгүй', 404);
  const info = profile.payoutInfo;
  return json({
    payoutInfo: info ? { bankName: info.bankName, accountNumber: info.accountNumber, accountHolder: info.accountHolder } : null,
    enabled: Boolean(info?.bankName && info?.accountNumber && info?.accountHolder),
  });
}

export async function PUT(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { id: true } });
  if (!profile) return errorJson('Борлуулагчийн бүртгэл олдсонгүй', 404);
  const body = await req.json().catch(() => ({}));
  const parsed = parseShopPaymentInfo({ bankName: body?.bankName, accountNumber: body?.accountNumber, accountHolder: body?.accountHolder });
  if ('error' in parsed) return errorJson(parsed.error, 400);
  const info = parsed.data;
  if (!info.accountNumber) return errorJson('Дансны дугаараа оруулна уу', 400);
  await prisma.sellerProfile.update({
    where: { id: profile.id },
    data: { payoutInfo: { bankName: info.bankName, accountNumber: info.accountNumber, accountHolder: info.accountHolder, updatedAt: new Date() } },
  });
  return json({ message: 'Хадгалагдлаа', enabled: true });
}

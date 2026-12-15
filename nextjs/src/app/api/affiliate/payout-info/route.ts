import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { parseShopPaymentInfo } from '@/lib/shop-payment';
import { rejectDuplicateBank } from '@/lib/affiliate-payout';
import { kycStatusOf } from '@/lib/affiliate-kyc';
import { flagFraud } from '@/lib/fraud-guard';

// GET/PUT /api/affiliate/payout-info — дэлгүүрүүд комисс шилжүүлэх борлуулагчийн данс
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { payoutInfo: true, pendingPayout: true, pendingPayoutAt: true } });
  if (!profile) return errorJson('Борлуулагчийн бүртгэл олдсонгүй', 404);
  const info = profile.payoutInfo;
  const pend = profile.pendingPayout;
  return json({
    payoutInfo: info ? { bankName: info.bankName, accountNumber: info.accountNumber, accountHolder: info.accountHolder } : null,
    enabled: Boolean(info?.bankName && info?.accountNumber && info?.accountHolder),
    // Солих хүсэлт — админ батлах хүртэл дэлгүүрүүд хуучин данс руу шилжүүлнэ
    pendingPayout: pend?.accountNumber ? { bankName: pend.bankName, accountNumber: pend.accountNumber, accountHolder: pend.accountHolder, requestedAt: profile.pendingPayoutAt } : null,
  });
}

export async function PUT(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { id: true, kycStatus: true, payoutInfo: true } });
  if (!profile) return errorJson('Борлуулагчийн бүртгэл олдсонгүй', 404);
  const body = await req.json().catch(() => ({}));
  const parsed = parseShopPaymentInfo({ bankName: body?.bankName, accountNumber: body?.accountNumber, accountHolder: body?.accountHolder });
  if ('error' in parsed) return errorJson(parsed.error, 400);
  const info = parsed.data;
  if (!info.bankName || !info.accountNumber || !info.accountHolder) return errorJson('Банк, дансны дугаар, эзэмшигчийн нэрээ бүрэн оруулна уу', 400);
  const same = (profile.payoutInfo?.accountNumber || '').replace(/\s+/g, '') === info.accountNumber.replace(/\s+/g, '');
  if (same && profile.payoutInfo?.bankName === info.bankName && profile.payoutInfo?.accountHolder === info.accountHolder) {
    return json({ message: 'Өөрчлөлт алга', enabled: true });
  }
  const dupErr = await rejectDuplicateBank(auth.id, info.accountNumber);
  if (dupErr) return errorJson(dupErr, 409);
  const data = { bankName: info.bankName, accountNumber: info.accountNumber, accountHolder: info.accountHolder, updatedAt: new Date() };

  // Батлагдсан борлуулагчийн данс шууд солигдохгүй: хулгайлсан бүртгэлээр шимтгэлийг өөр данс руу эргүүлэхээс хамгаална
  if (kycStatusOf(profile) === 'approved') {
    await prisma.sellerProfile.update({ where: { id: profile.id }, data: { pendingPayout: data, pendingPayoutAt: new Date() } });
    await flagFraud({ kind: 'payout_change', severity: 'low', userId: auth.id, sellerProfileId: profile.id, detail: `Шимтгэлийн данс солих хүсэлт (••••${info.accountNumber.slice(-4)}) — админ батлана` });
    return json({ message: 'Шинэ данс админ шалгаж батласны дараа идэвхжинэ. Тэр хүртэл дэлгүүрүүд одоогийн дансанд шилжүүлнэ.', pending: true });
  }
  await prisma.sellerProfile.update({ where: { id: profile.id }, data: { payoutInfo: data } });
  return json({ message: 'Хадгалагдлаа', enabled: true });
}

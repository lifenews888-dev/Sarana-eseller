import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, signToken } from '@/lib/api-auth';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { isVerifyConfigured } from '@/lib/verifyMn';
import { parseShopPaymentInfo } from '@/lib/shop-payment';
import { flagFraud } from '@/lib/fraud-guard';
import { kycStatusOf, maskRegister, normalizeRegisterNumber } from '@/lib/affiliate-kyc';

const RESERVED = new Set(['www', 'api', 'admin', 'dashboard', 'cdn', 'mail', 'dev', 'staging', 'app', 'help', 'support', 'blog']);

// Борлуулагч болох — шалгууртай:
//  1. Утас Verify.MN-ээр баталгаажсан байх
//  2. Овог нэр, регистр, шимтгэл авах данс бөглөнө → kycStatus = pending
//  3. Админ хянаж батална (/dashboard/admin/affiliates) → approved үед л холбоос, шимтгэл
// Батлагдсаны дараа POST дахин дуудахад борлуулагчийн эрхтэй шинэ токен буцаана.

async function loadUser(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: { id: true, name: true, email: true, phone: true, phoneVerifiedAt: true, role: true, username: true, entityType: true },
  });
}

// GET — өргөдлийн төлөв
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const user = await loadUser(auth.id);
  if (!user) return errorJson('Хэрэглэгч олдсонгүй', 404);
  const profile = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
    select: { kycStatus: true, legalName: true, registerNumber: true, kycNote: true, kycSubmittedAt: true, payoutInfo: true, username: true },
  });
  return json({
    status: kycStatusOf(profile),
    phone: user.phone || null,
    phoneVerified: Boolean(user.phoneVerifiedAt),
    phoneVerifyEnabled: isVerifyConfigured(),
    legalName: profile?.legalName || '',
    storeName: profile?.username && !/^\d+$/.test(profile.username) ? profile.username : '',
    registerMasked: maskRegister(profile?.registerNumber),
    bankName: profile?.payoutInfo?.bankName || '',
    accountHolder: profile?.payoutInfo?.accountHolder || '',
    accountMasked: profile?.payoutInfo?.accountNumber ? `••••${profile.payoutInfo.accountNumber.slice(-4)}` : '',
    note: profile?.kycNote || null,
    submittedAt: profile?.kycSubmittedAt || null,
  });
}

// POST — өргөдөл илгээх (эсвэл батлагдсан бол эрхтэй токен авах)
export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;

  const user = await loadUser(auth.id);
  if (!user) return errorJson('Хэрэглэгч олдсонгүй', 404);

  const existing = await prisma.sellerProfile.findUnique({ where: { userId: user.id } });
  const status = kycStatusOf(existing);

  // Батлагдсан → борлуулагчийн эрхтэй токен
  if (existing && status === 'approved') {
    let role = user.role;
    if (!canSeeAffiliateSalesTools(role)) {
      role = 'affiliate';
      await prisma.user.update({ where: { id: user.id }, data: { role } });
    }
    if (!existing.isActive) await prisma.sellerProfile.update({ where: { id: existing.id }, data: { isActive: true } });
    const token = signToken({ id: user.id, email: user.email ?? undefined, role, name: user.name ?? undefined, entityType: user.entityType });
    const res = json({ status: 'approved', token, role, shareLink: `${req.nextUrl.origin}/r/${existing.username}` });
    res.cookies.set('auth-token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 30 * 24 * 60 * 60, path: '/' });
    return res;
  }
  if (status === 'pending') return json({ status: 'pending' });

  // Шалгуурууд
  if (isVerifyConfigured() && !user.phoneVerifiedAt) {
    return errorJson('Эхлээд утасны дугаараа баталгаажуулна уу', 400);
  }
  const body = await req.json().catch(() => ({}));
  const legalName = typeof body?.legalName === 'string' ? body.legalName.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (legalName.length < 4 || !/^[А-ЯӨҮЁа-яөүё\s.-]+$/.test(legalName)) {
    return errorJson('Овог нэрээ иргэний үнэмлэх дээрхээр кириллээр бичнэ үү');
  }
  const registerNumber = normalizeRegisterNumber(body?.registerNumber);
  if (!registerNumber) return errorJson('Регистрийн дугаар буруу байна (жишээ: УБ99112233)');
  const payout = parseShopPaymentInfo({ bankName: body?.bankName, accountNumber: body?.accountNumber, accountHolder: body?.accountHolder });
  if ('error' in payout) return errorJson(payout.error);
  if (!payout.data.bankName || !payout.data.accountNumber || !payout.data.accountHolder) {
    return errorJson('Шимтгэл авах банкны дансаа бүрэн бөглөнө үү');
  }

  // Дэлгүүрийн хаяг (нэр.eseller.mn) — борлуулагч өөрөө сонгоно. Утасны дугаар хаяг болохгүй.
  const storeName = typeof body?.storeName === 'string' ? body.storeName.trim().toLowerCase() : '';
  if (!/^[a-z][a-z0-9-]{2,29}$/.test(storeName) || storeName.endsWith('-') || /^\d+$/.test(storeName.replace(/-/g, ''))) {
    return errorJson('Дэлгүүрийн хаяг: латин жижиг үсгээр эхэлсэн 3–30 тэмдэгт (үсэг, тоо, зураас)');
  }
  const nameTaken = RESERVED.has(storeName)
    || await prisma.sellerProfile.findFirst({ where: { username: storeName, NOT: { userId: user.id } }, select: { id: true } })
    || await prisma.shop.findFirst({ where: { OR: [{ slug: storeName }, { storefrontSlug: storeName }] }, select: { id: true } });
  if (nameTaken) return errorJson('Энэ хаяг аль хэдийн ашиглагдаж байна — өөр нэр сонгоно уу', 409);

  const dup = await prisma.sellerProfile.findFirst({
    where: { registerNumber, NOT: { userId: user.id }, kycStatus: { in: ['pending', 'approved'] } },
    select: { id: true },
  });
  if (dup) return errorJson('Энэ регистрээр өөр борлуулагчийн бүртгэл байна', 409);
  // Нэг банкны дансаар олон борлуулагч — шимтгэлийг нэг хүнд төвлөрүүлэх оролдлого
  const acct = payout.data.accountNumber.replace(/\s+/g, '');
  const sameBank = await prisma.sellerProfile.findMany({
    where: { NOT: { userId: user.id }, kycStatus: { in: ['pending', 'approved'] } },
    select: { id: true, payoutInfo: true },
    take: 5000,
  });
  const bankDup = sameBank.find((p) => (p.payoutInfo?.accountNumber || '').replace(/\s+/g, '') === acct);
  if (bankDup) {
    await flagFraud({ kind: 'duplicate_bank', severity: 'high', userId: user.id, sellerProfileId: bankDup.id, detail: `Өөр борлуулагчийн дансаар (${acct.slice(-4)}) өргөдөл гаргахыг оролдсон` });
    return errorJson('Энэ дансыг өөр борлуулагч ашиглаж байна. Өөрийн нэр дээрх дансаа оруулна уу.', 409);
  }
  if (!body?.agreeRules) return errorJson('Шударга байдлын дүрмийг уншиж зөвшөөрнө үү');

  const kyc = {
    kycStatus: 'pending',
    legalName,
    registerNumber,
    kycSubmittedAt: new Date(),
    kycNote: null,
    payoutInfo: { set: payout.data },
  };

  if (existing) {
    await prisma.sellerProfile.update({ where: { id: existing.id }, data: { ...kyc, username: storeName, isActive: true } });
  } else {
    const username = storeName;
    await prisma.sellerProfile.create({
      data: { userId: user.id, username, displayName: user.name || legalName, isActive: true, commissionRate: 10, sellerType: 'REGULAR', ...kyc },
    });
  }
  return json({ status: 'pending' }, 201);
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, signToken } from '@/lib/api-auth';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { isVerifyConfigured } from '@/lib/verifyMn';
import { parseShopPaymentInfo } from '@/lib/shop-payment';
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

  const dup = await prisma.sellerProfile.findFirst({
    where: { registerNumber, NOT: { userId: user.id }, kycStatus: { in: ['pending', 'approved'] } },
    select: { id: true },
  });
  if (dup) return errorJson('Энэ регистрээр өөр борлуулагчийн бүртгэл байна', 409);

  const kyc = {
    kycStatus: 'pending',
    legalName,
    registerNumber,
    kycSubmittedAt: new Date(),
    kycNote: null,
    payoutInfo: { set: payout.data },
  };

  if (existing) {
    await prisma.sellerProfile.update({ where: { id: existing.id }, data: { ...kyc, isActive: true } });
  } else {
    const base = (user.username || user.email?.split('@')[0] || user.phone || `aff${user.id.slice(-6)}`)
      .toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || `aff${user.id.slice(-6)}`;
    let username = base.length >= 3 ? base : `aff${base}${user.id.slice(-4)}`;
    // Нэр нь нэр.eseller.mn хаяг болно — борлуулагч болон дэлгүүрийн нэртэй давхцахгүй
    const taken = async (u: string) => Boolean(
      await prisma.sellerProfile.findUnique({ where: { username: u }, select: { id: true } })
      || await prisma.shop.findFirst({ where: { OR: [{ slug: u }, { storefrontSlug: u }] }, select: { id: true } })
      || RESERVED.has(u),
    );
    for (let i = 1; await taken(username); i++) username = `${base}${i}`;
    await prisma.sellerProfile.create({
      data: { userId: user.id, username, displayName: user.name || legalName, isActive: true, commissionRate: 10, sellerType: 'REGULAR', ...kyc },
    });
  }
  return json({ status: 'pending' }, 201);
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, signToken } from '@/lib/api-auth';
import { isVerifyConfigured } from '@/lib/verifyMn';
import { maskRegister, normalizeRegisterNumber } from '@/lib/affiliate-kyc';
import { driverStatusOf, normalizeLicense, normalizePlate, NEEDS_LICENSE, VEHICLE_TYPES, ADMIN_ROLES } from '@/lib/driver-kyc';

// Жолооч болох — шалгууртай:
//  1. Утас Verify.MN-ээр баталгаажсан байх
//  2. Овог нэр, регистр, тээврийн хэрэгсэл (машин/мотоциклд жолооны үнэмлэх, улсын дугаар) → pending
//  3. Админ хянаж батална (/dashboard/admin/drivers) → approved үед л захиалга, худалдан авагчийн мэдээлэл харагдана
// Батлагдсаны дараа POST {activate:true} нь жолоочийн эрхтэй шинэ токен буцаана.

// Жолооч болж болох үүрэг. Дэлгүүр эзэд жолооч болохгүй (нэг бүртгэлд нэг үндсэн ажил).
const CAN_APPLY = ['buyer', 'delivery', 'driver', 'affiliate'];

async function loadUser(id: string) {
  return prisma.user.findUnique({ where: { id }, select: { id: true, name: true, email: true, phone: true, phoneVerifiedAt: true, role: true, entityType: true } });
}

export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const user = await loadUser(auth.id);
  if (!user) return errorJson('Хэрэглэгч олдсонгүй', 404);
  const p = await prisma.driverProfile.findUnique({ where: { userId: user.id } });
  return json({
    status: driverStatusOf(p),
    canApply: CAN_APPLY.includes(user.role) || ADMIN_ROLES.includes(user.role),
    role: user.role,
    phone: user.phone || null,
    phoneVerified: Boolean(user.phoneVerifiedAt),
    phoneVerifyEnabled: isVerifyConfigured(),
    legalName: p?.legalName || '',
    registerMasked: maskRegister(p?.registerNumber),
    vehicleType: p?.vehicleType || '',
    plateNumber: p?.plateNumber || '',
    area: p?.area || '',
    note: p?.note || null,
    submittedAt: p?.submittedAt || null,
  });
}

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const user = await loadUser(auth.id);
  if (!user) return errorJson('Хэрэглэгч олдсонгүй', 404);
  const existing = await prisma.driverProfile.findUnique({ where: { userId: user.id } });
  const status = driverStatusOf(existing);
  const body = await req.json().catch(() => ({}));

  // Батлагдсан → жолоочийн эрхтэй токен
  if (status === 'approved') {
    if (!body?.activate) return json({ status });
    let role = user.role;
    if (!['delivery', 'driver', ...ADMIN_ROLES].includes(role)) {
      role = 'delivery';
      await prisma.user.update({ where: { id: user.id }, data: { role } });
    }
    const token = signToken({ id: user.id, email: user.email ?? undefined, role, name: user.name ?? undefined, entityType: user.entityType });
    const res = json({ status, token, role });
    res.cookies.set('auth-token', token, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', maxAge: 30 * 24 * 60 * 60, path: '/' });
    return res;
  }
  if (status === 'pending') return json({ status });
  if (status === 'suspended') return errorJson('Таны жолоочийн эрх түр зогссон байна. Админтай холбогдоно уу.', 403);
  if (!CAN_APPLY.includes(user.role)) return errorJson('Дэлгүүрийн бүртгэлээр жолооч болох боломжгүй — тусдаа бүртгэл үүсгэнэ үү', 403);

  if (isVerifyConfigured() && !user.phoneVerifiedAt) return errorJson('Эхлээд утасны дугаараа баталгаажуулна уу');
  const legalName = typeof body?.legalName === 'string' ? body.legalName.replace(/\s+/g, ' ').trim().slice(0, 80) : '';
  if (legalName.length < 4 || !/^[А-ЯӨҮЁа-яөүё\s.-]+$/.test(legalName)) return errorJson('Овог нэрээ иргэний үнэмлэх дээрхээр кириллээр бичнэ үү');
  const registerNumber = normalizeRegisterNumber(body?.registerNumber);
  if (!registerNumber) return errorJson('Регистрийн дугаар буруу байна (жишээ: УБ99112233)');
  const vehicleType = typeof body?.vehicleType === 'string' && VEHICLE_TYPES[body.vehicleType] ? body.vehicleType : '';
  if (!vehicleType) return errorJson('Тээврийн хэрэгслээ сонгоно уу');
  let licenseNumber = '';
  let plateNumber: string | null = null;
  if (NEEDS_LICENSE.has(vehicleType)) {
    licenseNumber = normalizeLicense(body?.licenseNumber) || '';
    if (!licenseNumber) return errorJson('Жолооны үнэмлэхийн дугаараа бичнэ үү');
    plateNumber = normalizePlate(body?.plateNumber);
    if (!plateNumber) return errorJson('Улсын дугаар буруу байна (жишээ: 1234УБА)');
  }
  const area = typeof body?.area === 'string' ? body.area.trim().slice(0, 60) : '';
  if (!body?.agreeRules) return errorJson('Жолоочийн дүрмийг уншиж зөвшөөрнө үү');

  // Нэг регистрээр олон жолооч — нэг хүн олон бүртгэлээр захиалга булаах оролдлого
  const dup = await prisma.driverProfile.findFirst({
    where: { registerNumber, NOT: { userId: user.id }, status: { in: ['pending', 'approved', 'suspended'] } },
    select: { id: true },
  });
  if (dup) return errorJson('Энэ регистрээр өөр жолоочийн бүртгэл байна', 409);
  if (plateNumber) {
    const dupPlate = await prisma.driverProfile.findFirst({ where: { plateNumber, NOT: { userId: user.id }, status: { in: ['pending', 'approved'] } }, select: { id: true } });
    if (dupPlate) return errorJson('Энэ улсын дугаартай машин өөр жолоочид бүртгэлтэй байна', 409);
  }

  const data = { legalName, registerNumber, licenseNumber, vehicleType, plateNumber, area: area || null, status: 'pending', note: null, submittedAt: new Date(), reviewedBy: null, reviewedAt: null };
  if (existing) await prisma.driverProfile.update({ where: { id: existing.id }, data });
  else await prisma.driverProfile.create({ data: { userId: user.id, ...data } });
  return json({ status: 'pending' }, 201);
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ok, fail } from '@/lib/api-envelope';
import { getAuthUser } from '@/lib/api-auth';
import { consumeVerification } from '@/lib/verifyMn';

// POST /api/verify/complete { id } — нэвтэрсэн хэрэглэгчийн бүртгэлд баталгаажсан утсыг холбоно.
// (Шинэ бүртгэлийн үед /api/auth/register phoneVerificationId-г шууд хүлээн авна.)
export async function POST(req: NextRequest) {
  const auth = getAuthUser(req);
  if (!auth) return fail('Нэвтрэх шаардлагатай', 401);
  const body = await req.json().catch(() => ({}));

  const used = await consumeVerification(body?.id, 'link', { userId: auth.id });
  if (!used.ok) return fail(used.error, 400);

  const taken = await prisma.user.findFirst({ where: { phone: used.phone, NOT: { id: auth.id } }, select: { id: true } });
  if (taken) return fail('Энэ дугаар өөр бүртгэлд холбогдсон байна', 409);

  await prisma.user.update({ where: { id: auth.id }, data: { phone: used.phone, phoneVerifiedAt: new Date() } });
  return ok({ phone: used.phone, phoneVerifiedAt: new Date().toISOString() });
}

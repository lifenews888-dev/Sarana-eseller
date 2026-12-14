import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { fail } from '@/lib/api-envelope';
import { checkRateLimit } from '@/lib/rate-limit';
import { consumeVerification } from '@/lib/verifyMn';
import { buildLoginResponse, findLoginUserByPhone } from '@/lib/auth-session';

// POST /api/auth/phone-login { phoneVerificationId }
// Хэрэглэгч Verify.MN-ээр (144773 руу SMS илгээж) дугаараа баталгаажуулсны дараа нууц үггүйгээр нэвтэрнэ.
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return Response.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const consumed = await consumeVerification(body?.phoneVerificationId, 'login');
  if (!consumed.ok) return fail(consumed.error, 400);

  const user = await findLoginUserByPhone(consumed.phone);
  if (!user) return fail('Энэ дугаараар бүртгэл олдсонгүй', 404);
  if (!user.phoneVerifiedAt) {
    await prisma.user.update({ where: { id: user.id }, data: { phoneVerifiedAt: new Date() } }).catch(() => null);
  }
  return buildLoginResponse(user);
}

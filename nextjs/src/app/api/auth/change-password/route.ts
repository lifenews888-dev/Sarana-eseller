import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/api-auth';
import { ok, fail } from '@/lib/api-envelope';
import { checkRateLimit } from '@/lib/rate-limit';
import { consumeVerification } from '@/lib/verifyMn';

// POST /api/auth/change-password { newPassword, currentPassword? , phoneVerificationId? }
// Хуучин нууц үгээ мэдэх бол түүгээр, мартсан бол бүртгэлтэй утсаа Verify.MN-ээр баталгаажуулж шинэчилнэ.
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return Response.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => ({}));
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';
  if (newPassword.length < 8) return fail('Шинэ нууц үг дор хаяж 8 тэмдэгт байна', 400);
  if (newPassword.length > 128) return fail('Нууц үг хэт урт байна', 400);

  const user = await prisma.user.findUnique({ where: { id: auth.id }, select: { id: true, password: true, phone: true } });
  if (!user) return fail('Хэрэглэгч олдсонгүй', 404);

  if (typeof body?.currentPassword === 'string' && body.currentPassword) {
    const valid = user.password ? await bcrypt.compare(body.currentPassword, user.password).catch(() => false) : false;
    if (!valid) return fail('Одоогийн нууц үг буруу байна', 400);
  } else if (body?.phoneVerificationId) {
    if (!user.phone) return fail('Бүртгэлд утас холбогдоогүй байна', 400);
    const consumed = await consumeVerification(body.phoneVerificationId, 'link', { userId: user.id, phone: user.phone });
    if (!consumed.ok) return fail(consumed.error, 400);
  } else {
    return fail('Одоогийн нууц үгээ оруулах эсвэл утсаа баталгаажуулна уу', 400);
  }

  if (user.password && await bcrypt.compare(newPassword, user.password).catch(() => false)) {
    return fail('Шинэ нууц үг хуучинтайгаа ижил байна', 400);
  }
  await prisma.user.update({ where: { id: user.id }, data: { password: await bcrypt.hash(newPassword, 12) } });
  return ok({ message: 'Нууц үг шинэчлэгдлээ' });
}

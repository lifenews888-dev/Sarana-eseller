import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import bcrypt from 'bcryptjs';
import { ok, fail } from '@/lib/api-envelope';
import { buildLoginResponse, LOGIN_USER_INCLUDE } from '@/lib/auth-session';
import { checkRateLimit } from '@/lib/rate-limit';

export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return Response.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  try {
    const { email, phone, password } = await req.json();

    if ((!email && !phone) || !password) {
      return fail('Имэйл/утас болон нууц үг оруулна уу', 400);
    }

    // Login by email OR phone
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          ...(email ? [{ email: email.toLowerCase() }] : []),
          ...(phone ? [{ phone }] : []),
        ],
      },
      include: LOGIN_USER_INCLUDE,
    });

    if (!user) {
      return fail('Хэрэглэгч олдсонгүй', 401);
    }

    // OTP-only accounts may have empty password hash — force reset / OTP path.
    if (!user.password) {
      return fail('Энэ данс нууц үггүй. "SMS-ээр нэвтрэх" эсвэл Google/ДАН-аар нэвтэрнэ үү', 401);
    }

    let isValid = false;
    try {
      isValid = await bcrypt.compare(password, user.password);
    } catch {
      isValid = false;
    }
    if (!isValid) {
      return fail('Имэйл эсвэл нууц үг буруу', 401);
    }

    return buildLoginResponse(user);
  } catch (e: unknown) {
    console.error('LOGIN ERROR:', (e as Error).message);
    return fail('Нэвтрэхэд алдаа гарлаа', 500);
  }
}

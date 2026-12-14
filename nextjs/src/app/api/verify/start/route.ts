import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ok, fail } from '@/lib/api-envelope';
import { getAuthUser } from '@/lib/api-auth';
import { normalizeMnPhone } from '@/lib/phoneOtp';
import { checkRateLimit } from '@/lib/rate-limit';
import { callbackUrlFor, createVerifySession, isVerifyConfigured, newVerifyRef, type VerifyPurpose } from '@/lib/verifyMn';

const PER_PHONE_WINDOW_MS = 10 * 60 * 1000;
const PER_PHONE_MAX = 5;

// POST /api/verify/start { phone, purpose: 'register' | 'link' | 'login' }
// Verify.MN session үүсгэнэ. Хэрэглэгч буцаж ирсэн текстийг 144773 руу илгээнэ.
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return Response.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  if (!isVerifyConfigured()) return fail('Утас баталгаажуулах үйлчилгээ одоогоор идэвхгүй байна', 503);

  const body = await req.json().catch(() => ({}));
  const phone = normalizeMnPhone(body?.phone);
  if (!phone) return fail('Утасны дугаар буруу байна (8 оронтой)', 400);
  const purpose: VerifyPurpose = body?.purpose === 'link' ? 'link' : body?.purpose === 'login' ? 'login' : 'register';

  let userId: string | null = null;
  if (purpose === 'link') {
    const auth = getAuthUser(req);
    if (!auth) return fail('Нэвтрэх шаардлагатай', 401);
    userId = auth.id;
    const taken = await prisma.user.findFirst({ where: { phone, NOT: { id: auth.id } }, select: { id: true } });
    if (taken) return fail('Энэ дугаар өөр бүртгэлд холбогдсон байна', 409);
  } else if (purpose === 'login') {
    // SMS-ээр нэвтрэх — тухайн дугаартай бүртгэл байх ёстой
    const owner = await prisma.user.findFirst({ where: { phone }, select: { id: true } });
    if (!owner) return fail('Энэ дугаараар бүртгэл олдсонгүй. Эхлээд бүртгүүлнэ үү.', 404);
    userId = owner.id;
  } else {
    const taken = await prisma.user.findFirst({ where: { phone }, select: { id: true } });
    if (taken) return fail('Энэ дугаараар бүртгэл үүссэн байна. Нэвтэрнэ үү.', 409);
  }

  const recent = await prisma.phoneVerification.count({
    where: { phone, createdAt: { gt: new Date(Date.now() - PER_PHONE_WINDOW_MS) } },
  });
  if (recent >= PER_PHONE_MAX) return fail('Энэ дугаараар хэт олон оролдлого хийлээ. 10 минутын дараа дахин оролдоно уу.', 429);

  const ref = newVerifyRef();
  const created = await createVerifySession(phone, callbackUrlFor(req, ref));
  if (!created.ok) return fail(created.error, created.status);
  const s = created.data;

  const rec = await prisma.phoneVerification.create({
    data: {
      ref,
      sessionId: s.sessionId,
      phone,
      purpose,
      userId,
      text: s.text,
      shortcode: s.shortcode,
      expiresAt: s.expiresAt ? new Date(s.expiresAt) : new Date(Date.now() + 300_000),
    },
  });

  return ok({
    id: rec.id,
    phone,
    text: s.text,
    shortcode: s.shortcode,
    smsUri: s.smsUri,
    displayInstruction: s.displayInstruction,
    expiresAt: rec.expiresAt.toISOString(),
  });
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, json, errorJson } from '@/lib/api-auth';
import { isVerifyConfigured } from '@/lib/verifyMn';

// GET /api/user/settings
export async function GET(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;

  const u = await prisma.user.findUnique({ where: { id: user.id }, select: { name: true, email: true, phone: true, phoneVerifiedAt: true, avatar: true } });
  if (!u) return errorJson('Хэрэглэгч олдсонгүй', 404);

  return json({ ...u, phoneVerifyEnabled: isVerifyConfigured() });
}

// PUT /api/user/settings
export async function PUT(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;

  const { name, phone, avatar } = await req.json();

  // Verify.MN идэвхтэй үед утсыг зөвхөн баталгаажуулалтаар (/api/verify/complete) солино.
  let phoneNeedsVerification = false;
  let phoneUpdate: { phone: string; phoneVerifiedAt: null } | undefined;
  if (phone) {
    const current = await prisma.user.findUnique({ where: { id: user.id }, select: { phone: true } });
    if (current?.phone !== phone) {
      if (isVerifyConfigured()) phoneNeedsVerification = true;
      else {
        const taken = await prisma.user.findFirst({ where: { phone, NOT: { id: user.id } }, select: { id: true } });
        if (taken) return errorJson('Энэ дугаар өөр бүртгэлд холбогдсон байна', 409);
        phoneUpdate = { phone, phoneVerifiedAt: null };
      }
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { ...(name && { name }), ...(phoneUpdate || {}), ...(avatar && { avatar }) },
  });

  return json({ message: 'Хадгалагдлаа', phoneNeedsVerification });
}

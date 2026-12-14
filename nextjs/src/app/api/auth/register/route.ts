import { after } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ensureShopSubdomain } from '@/lib/vercel-domains';
import bcrypt from 'bcryptjs';
import { ok, fail } from '@/lib/api-envelope';
import { signToken } from '@/lib/api-auth';
import { isSmsConfigured } from '@/lib/smsGateway';
import { normalizeMnPhone, verifyPhoneOtp } from '@/lib/phoneOtp';
import { checkRateLimit } from '@/lib/rate-limit';
import { consumeVerification, isVerifyConfigured } from '@/lib/verifyMn';

export async function POST(req: Request) {
  if (checkRateLimit(req).limited) {
    return Response.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  try {
    const { name, email, phone: rawPhone, password, role: requestedRole, otp, phoneVerificationId } = await req.json();
    // Утсыг нэг хэлбэрт оруулна (+976, зай, зураасгүй 8 орон) — давхардал, баталгаажуулалт таарахын тулд.
    const phone = rawPhone ? normalizeMnPhone(rawPhone) || String(rawPhone).trim() : rawPhone;

    if (!name || !password) {
      return fail('Нэр, нууц үг оруулна уу', 400);
    }
    if (!email && !phone) {
      return fail('Имэйл эсвэл утас оруулна уу', 400);
    }
    if (password.length < 6) {
      return fail('Нууц үг 6+ тэмдэгт байх ёстой', 400);
    }

    // Synthetic email for phone-only registration (email is @unique required)
    const normalizedEmail = (email || `${phone}@phone.eseller.mn`).toLowerCase();

    const existing = await prisma.user.findFirst({
      where: {
        OR: [
          { email: normalizedEmail },
          ...(phone ? [{ phone }] : []),
        ],
      },
    });
    if (existing) {
      return fail('Энэ имэйл/утас бүртгэлтэй байна', 400);
    }

    // Утсаар бүртгүүлэхэд утсыг баталгаажуулна.
    // Verify.MN (хэрэглэгч 144773 руу SMS илгээнэ) тохируулсан бол үүнийг ашиглана:
    // 428 + code=PHONE_VERIFY_REQUIRED → клиент /api/verify/start-аар баталгаажуулаад
    // phoneVerificationId-тай дахин илгээнэ.
    // Имэйлээр бүртгүүлж утсыг зөвхөн холбоо барих дугаар болгон өгсөн бол (мобайл апп)
    // бүртгэлийг хаахгүй — утас баталгаажаагүй (phoneVerifiedAt хоосон) хадгалагдана.
    let phoneVerifiedAt: Date | undefined;
    if (phone && isVerifyConfigured() && (!email || phoneVerificationId)) {
      const normalizedPhone = normalizeMnPhone(phone);
      if (!normalizedPhone) return fail('Утасны дугаар буруу байна', 400);
      if (!phoneVerificationId) {
        return Response.json(
          { success: false, data: null, error: 'Утсаа баталгаажуулна уу', code: 'PHONE_VERIFY_REQUIRED', phone: normalizedPhone },
          { status: 428 },
        );
      }
      const v = await consumeVerification(phoneVerificationId, 'register', { phone: normalizedPhone });
      if (!v.ok) return fail(v.error, 400);
      phoneVerifiedAt = new Date();
    } else if (phone && !isVerifyConfigured() && isSmsConfigured()) {
      // Хуучин урсгал: SMS gateway-ээр 6 оронтой код илгээнэ.
      // 428 + code=OTP_REQUIRED → клиент код илгээгээд дахин илгээнэ.
      const normalizedPhone = normalizeMnPhone(phone);
      if (!normalizedPhone) return fail('Утасны дугаар буруу байна', 400);
      if (!otp) {
        return Response.json(
          { success: false, data: null, error: 'Утсанд ирсэн кодыг оруулна уу', code: 'OTP_REQUIRED' },
          { status: 428 },
        );
      }
      const v = await verifyPhoneOtp(normalizedPhone, 'register', String(otp));
      if (!v.ok) return fail(v.error, 400);
    }

    const VALID_ROLES = ['seller', 'affiliate', 'buyer', 'delivery'];
    const role = requestedRole && VALID_ROLES.includes(requestedRole) ? requestedRole : 'buyer';

    const hashed = await bcrypt.hash(password, 12);
    const usernameBase = email ? email.split('@')[0] : phone || 'user';
    const username = usernameBase + Math.floor(Math.random() * 1000);

    const user = await prisma.user.create({
      data: {
        name,
        email: normalizedEmail,
        phone: phone || undefined,
        ...(phoneVerifiedAt ? { phoneVerifiedAt } : {}),
        password: hashed,
        role,
        username,
      },
    });

    // Auto-create SellerProfile for affiliates (commission marketers)
    if (role === 'affiliate') {
      const baseUsername = (email ? email.split('@')[0] : phone || 'aff')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      let affUsername = baseUsername || `aff${user.id.slice(-6)}`;
      let affSuffix = 0;
      while (await prisma.sellerProfile.findFirst({ where: { username: affUsername } })) {
        affSuffix++;
        affUsername = `${baseUsername}${affSuffix}`;
      }
      await prisma.sellerProfile.create({
        data: {
          userId: user.id,
          username: affUsername,
          displayName: name,
          isActive: true,
          commissionRate: 10,
          sellerType: 'REGULAR',
        },
      });
    }

    // Auto-create Shop for sellers
    let shops: Array<{ id: string; name: string; slug: string; logo: string | null; phone: string | null; address: string | null }> = [];
    if (role === 'seller') {
      const baseSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9\u0400-\u04ff]+/g, '-')
        .replace(/^-|-$/g, '') || `shop-${user.id.slice(-6)}`;

      let slug = baseSlug;
      let suffix = 0;
      while (
        await prisma.shop.findFirst({
          where: { OR: [{ slug }, { storefrontSlug: slug }] },
        })
      ) {
        suffix++;
        slug = `${baseSlug}-${suffix}`;
      }

      const shop = await prisma.shop.create({
        data: {
          userId: user.id,
          name,
          slug,
          storefrontSlug: slug,
          industry: 'general',
          locationStatus: 'pending',
        },
        select: { id: true, name: true, slug: true, logo: true, phone: true, address: true },
      });
      shops = [shop];
      // Шинэ дэлгүүрийн slug.eseller.mn хаягийг хариу буцаасны дараа Vercel-д нэмнэ
      after(() => ensureShopSubdomain(slug).then(() => undefined));
    }

    const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name });

    const primaryShop = shops[0]
      ? {
          id: shops[0].id,
          name: shops[0].name,
          slug: shops[0].slug,
          logo: shops[0].logo,
          phone: shops[0].phone,
          address: shops[0].address,
        }
      : null;

    const res = ok(
      {
        token,
        user: {
          _id: user.id,
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          phone: user.phone,
          avatar: user.avatar,
          store: primaryShop,
          shops,
        },
      },
      201,
    );

    // Mirror the token into an httpOnly cookie so Edge middleware can enforce
    // role-based access on /dashboard/* routes. Client code still reads the
    // token from localStorage for the Authorization header.
    res.cookies.set('auth-token', token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 30 * 24 * 60 * 60,
      path: '/',
    });

    return res;
  } catch (e: unknown) {
    return fail((e instanceof Error ? e.message : String(e)) || 'Бүртгэл үүсгэхэд алдаа гарлаа', 500);
  }
}

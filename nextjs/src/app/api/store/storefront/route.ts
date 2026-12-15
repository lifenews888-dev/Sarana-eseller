import { NextRequest, NextResponse } from 'next/server';
import { cleanStorefrontClaims } from '@/lib/honest-claims';
import { prisma } from '@/lib/prisma';
import { getAuthUser, getPreferredShopId, getShopForUser } from '@/lib/api-auth';
import { publicImageOrNull } from '@/lib/image-url';

async function resolveShop(req: NextRequest, userId: string) {
  // Олон дэлгүүртэй эзэн — идэвхтэй сонгосон дэлгүүр дээр ажиллана
  const shopId = await getShopForUser(userId, getPreferredShopId(req));
  return shopId ? prisma.shop.findUnique({ where: { id: shopId } }) : null;
}

// GET — дэлгүүрийн нүүр хуудасны тохиргоо
export async function GET(req: NextRequest) {
  const user = getAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 });

  try {
    const shop = await resolveShop(req, user.id);
    if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 });

    return NextResponse.json({
      config: shop.storefrontConfig || null,
      shop: { id: shop.id, name: shop.name, logo: shop.logo, phone: shop.phone, address: shop.address },
      slug: shop.storefrontSlug || shop.slug,
      isPublished: !!(shop.storefrontConfig as { isPublished?: boolean } | null)?.isPublished,
    });
  } catch (e) {
    console.error('[storefront GET]', (e as Error).message);
    return NextResponse.json({ error: 'Тохиргоо уншихад алдаа гарлаа' }, { status: 500 });
  }
}

const IMAGE_KEYS = ['coverImage', 'banner', 'logoUrl', 'logo'] as const;

// PUT — тохиргоо хадгалах (одоо байгаа талбаруудтай нийлүүлнэ)
export async function PUT(req: NextRequest) {
  const user = getAuthUser(req);
  if (!user) return NextResponse.json({ error: 'Нэвтэрнэ үү' }, { status: 401 });

  try {
    const body = await req.json().catch(() => null);
    const config = body?.config || body;
    if (!config || typeof config !== 'object' || Array.isArray(config)) {
      return NextResponse.json({ error: 'Тохиргоо буруу' }, { status: 400 });
    }

    const shop = await resolveShop(req, user.id);
    if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 });

    const patch: Record<string, unknown> = cleanStorefrontClaims({ ...config });
    for (const key of IMAGE_KEYS) {
      if (key in patch) patch[key] = publicImageOrNull(patch[key]);
    }

    const existing = (shop.storefrontConfig || {}) as Record<string, unknown>;
    const merged = { ...existing, ...patch };

    const name = typeof patch.storeName === 'string' ? patch.storeName.trim().slice(0, 80) : '';
    const logo = (patch.logoUrl ?? patch.logo) as string | null | undefined;

    await prisma.shop.update({
      where: { id: shop.id },
      data: {
        storefrontConfig: merged as object,
        storefrontSlug: shop.storefrontSlug || shop.slug,
        ...(name ? { name } : {}),
        ...(logo ? { logo } : {}),
      },
    });

    return NextResponse.json({ success: true, message: 'Хадгалагдлаа' });
  } catch (e) {
    console.error('[storefront PUT]', (e as Error).message);
    return NextResponse.json({ error: 'Хадгалахад алдаа гарлаа' }, { status: 500 });
  }
}

import { NextRequest } from 'next/server';
import { cleanStorefrontClaims } from '@/lib/honest-claims';
import { prisma } from '@/lib/prisma';
import { requireSeller, json, errorJson } from '@/lib/api-auth';

// GET /api/store/settings
export async function GET(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;

  const shop = await prisma.shop.findFirst({ where: { userId: user.id } });
  if (!shop) return errorJson('Дэлгүүр олдсонгүй', 404);

  const bankInfo = await prisma.user.findUnique({ where: { id: user.id }, select: { bankInfo: true, phone: true } });

  return json({
    name: shop.name,
    slug: shop.slug,
    phone: shop.phone || bankInfo?.phone,
    address: shop.address,
    district: shop.district,
    logo: shop.logo,
    industry: shop.industry,
    allowSellers: shop.allowSellers,
    sellerCommission: shop.sellerCommission,
    storefrontSlug: shop.storefrontSlug,
    storefrontConfig: shop.storefrontConfig,
    bankInfo: bankInfo?.bankInfo,
  });
}

// PUT /api/store/settings
export async function PUT(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;

  const body = await req.json();
  const shop = await prisma.shop.findFirst({ where: { userId: user.id } });
  if (!shop) return errorJson('Дэлгүүр олдсонгүй', 404);

  // Хаяг өөрчлөгдвөл админ дахин шалгана (баталгаажсан хаягийг сольж итгэлийн шаардлагыг тойрохгүй)
  const norm = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const addressChanged = (body.address !== undefined && norm(body.address) !== norm(shop.address))
    || (body.district !== undefined && norm(body.district) !== norm(shop.district));
  const relocate = addressChanged && (norm(body.address) || norm(shop.address)) ? { locationStatus: 'pending', locationVerifiedAt: null } : {};

  await prisma.shop.update({
    where: { id: shop.id },
    data: {
      ...relocate,
      name: body.name || shop.name,
      phone: body.phone,
      address: body.address,
      district: body.district,
      logo: body.logo,
      allowSellers: body.allowSellers,
      sellerCommission: body.sellerCommission,
      storefrontConfig: body.storefrontConfig ? cleanStorefrontClaims(body.storefrontConfig) : body.storefrontConfig,
    },
  });

  if (body.bankInfo) {
    await prisma.user.update({ where: { id: user.id }, data: { bankInfo: body.bankInfo } });
  }

  return json({ message: 'Хадгалагдлаа' });
}

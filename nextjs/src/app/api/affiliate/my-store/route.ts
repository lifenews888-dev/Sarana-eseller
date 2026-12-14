import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth } from '@/lib/api-auth';
import { isValidObjectId } from '@/lib/product-detail';
import { sellerStoreProductIds } from '@/lib/seller-site';

// GET — борлуулагчийн дэлгүүрийн хаяг, барааны тоо
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { id: true, userId: true, username: true, kycStatus: true } });
  if (!profile) return json({ store: null });
  const ids = await sellerStoreProductIds(profile);
  return json({ store: { username: profile.username, url: `https://${profile.username}.eseller.mn`, products: ids.length, approved: profile.kycStatus === 'approved' } });
}

// DELETE ?productId= — барааг өөрийн дэлгүүрээс хасна (холбоосын статистик хадгалагдана)
export async function DELETE(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const productId = req.nextUrl.searchParams.get('productId') || '';
  if (!isValidObjectId(productId)) return errorJson('productId буруу');
  const profile = await prisma.sellerProfile.findUnique({ where: { userId: auth.id }, select: { id: true } });
  if (!profile) return errorJson('Борлуулагчийн бүртгэл алга', 404);
  const row = await prisma.sellerProduct.findFirst({ where: { sellerProfileId: profile.id, productId } });
  if (row) await prisma.sellerProduct.update({ where: { id: row.id }, data: { isApproved: false } });
  else await prisma.sellerProduct.create({ data: { sellerProfileId: profile.id, productId, isApproved: false } });
  return json({ ok: true });
}

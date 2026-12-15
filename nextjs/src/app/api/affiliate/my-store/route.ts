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
  // Эзэмшсэн хэрэглэгчид (12 сар) ба тэдний давтан захиалгаас олсон шимтгэл
  const [customers, ownerOrders] = await Promise.all([
    prisma.customerOwnership.count({ where: { sellerProfileId: profile.id, expiresAt: { gt: new Date() } } }).catch(() => 0),
    prisma.order.findMany({ where: { sellerProfileId: profile.id, attributionType: 'owner' }, select: { id: true }, take: 2000 }).catch(() => []),
  ]);
  const repeat = ownerOrders.length
    ? await prisma.sellerCommission.findMany({ where: { orderId: { in: ownerOrders.map((o) => o.id) }, status: { not: 'cancelled' } }, select: { commissionAmount: true } }).catch(() => [])
    : [];
  return json({
    store: { username: profile.username, url: `https://${profile.username}.eseller.mn`, products: ids.length, approved: profile.kycStatus === 'approved' },
    customers,
    repeatOrders: repeat.length,
    repeatEarned: Math.round(repeat.reduce((s, c) => s + (Number(c.commissionAmount) || 0), 0)),
  });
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

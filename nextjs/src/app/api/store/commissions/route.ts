import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSeller, getShopForUser, json, errorJson } from '@/lib/api-auth';
import { isApprovedAffiliate } from '@/lib/affiliate-kyc';

// GET /api/store/commissions — commissions for this shop
export async function GET(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;

  const shopId = await getShopForUser(user.id);
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);

  const commissions = await prisma.sellerCommission.findMany({
    where: { shopId },
    include: {
      seller: { select: { displayName: true, username: true, avatar: true, commissionRate: true, payoutInfo: true, isActive: true, kycStatus: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  });

  const totalPaid = commissions.filter(c => c.status === 'paid').reduce((s, c) => s + c.commissionAmount, 0);
  const totalPending = commissions.filter(c => c.status === 'pending' || c.status === 'confirmed').reduce((s, c) => s + c.commissionAmount, 0);
  const activeSellers = new Set(commissions.map(c => c.sellerProfileId)).size;

  return json({
    commissions: commissions.map(c => ({
      id: c.id,
      orderId: c.orderId,
      sellerName: c.seller.displayName,
      sellerUsername: c.seller.username,
      // Комисс шилжүүлэх борлуулагчийн данс (зөвхөн тухайн дэлгүүрийн комисст)
      // Төлөх хугацаа болсон (баталгаажсан) бөгөөд эрх нь хүчинтэй борлуулагчийн дансыг л харуулна
      sellerBlocked: !isApprovedAffiliate(c.seller),
      sellerPayout: c.status === 'confirmed' && isApprovedAffiliate(c.seller) && c.seller.payoutInfo?.accountNumber
        ? { bankName: c.seller.payoutInfo.bankName, accountNumber: c.seller.payoutInfo.accountNumber, accountHolder: c.seller.payoutInfo.accountHolder }
        : null,
      orderAmount: c.orderAmount,
      commissionRate: c.commissionRate,
      commissionAmount: c.commissionAmount,
      platformFee: c.platformFee,
      shopAmount: c.shopAmount,
      status: c.status,
      paidAt: c.paidAt,
      createdAt: c.createdAt,
    })),
    stats: { totalPaid, totalPending, activeSellers },
  });
}

// POST /api/store/commissions — дэлгүүр борлуулагчид комиссоо шууд төлснөө тэмдэглэнэ.
// Төлбөр дэлгүүрт шууд ордог тул комиссыг дэлгүүр өөрөө борлуулагчид шилжүүлнэ.
export async function POST(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;

  const shopId = await getShopForUser(user.id);
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);

  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === 'string' ? body.id : '';
  if (!/^[a-f0-9]{24}$/i.test(id) || body?.action !== 'paid') return errorJson('id, action: paid шаардлагатай');

  const commission = await prisma.sellerCommission.findUnique({ where: { id }, select: { id: true, shopId: true, orderId: true, status: true, seller: { select: { isActive: true, kycStatus: true } } } });
  if (!commission || commission.shopId !== shopId) return errorJson('Олдсонгүй', 404);
  if (commission.status === 'cancelled') return errorJson('Цуцлагдсан захиалгын комисс', 409);
  if (commission.status === 'paid') return json({ status: 'paid' });
  if (!isApprovedAffiliate(commission.seller)) return errorJson('Энэ борлуулагчийн эрх цуцлагдсан — комисс төлөхгүй', 409);
  // Дундын данстай захиалгад 72 цагийн маргааны хугацаа дуусч баталгаажсаны дараа л төлнө
  if (commission.status !== 'confirmed') return errorJson('Комисс хараахан баталгаажаагүй (худалдан авагчийн маргааны хугацаа дуусаагүй)', 409);

  // Хүргэгдсэн (баталгаажсан) захиалгын комиссыг л төлсөн гэж тэмдэглэнэ
  const order = await prisma.order.findUnique({ where: { id: commission.orderId }, select: { status: true } });
  if (order?.status !== 'delivered') return errorJson('Захиалга хүргэгдсэний дараа комиссыг төлнө', 409);

  const updated = await prisma.sellerCommission.updateMany({
    where: { id, status: { in: ['pending', 'confirmed'] } },
    data: { status: 'paid', paidAt: new Date() },
  });
  if (updated.count === 0) return errorJson('Төлөв өөрчлөгдсөн байна, дахин ачаална уу', 409);
  await prisma.affiliateConversion.updateMany({ where: { orderId: commission.orderId }, data: { status: 'paid' } }).catch(() => null);
  return json({ status: 'paid' });
}

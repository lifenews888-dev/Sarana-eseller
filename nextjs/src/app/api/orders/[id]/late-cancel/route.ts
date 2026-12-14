import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, json, errorJson } from '@/lib/api-auth';
import { ensureEscrow, refundEscrow } from '@/lib/escrow';
import { voidAffiliateCommission } from '@/lib/affiliate-attribution';
import { restoreOrderStock } from '@/lib/order-stock';
import { LATE_REASON } from '@/lib/shop-trust';
import { notifyUser } from '@/lib/notify';

/**
 * POST /api/orders/[id]/late-cancel — дэлгүүр амласан хугацаандаа хүргээгүй бол
 * худалдан авагч өөрөө цуцалж, дундын данснаас мөнгөө буцааж авна (хэтэвчинд).
 * Дэлгүүрийн найдвартай байдлын үнэлгээнд "хугацаа хэтэрсэн" гэж тооцогдоно.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;
  const { id } = await params;
  if (!/^[a-f0-9]{24}$/i.test(id)) return errorJson('Захиалга олдсонгүй', 404);

  const order = await prisma.order.findUnique({
    where: { id },
    select: { id: true, userId: true, shopId: true, status: true, deliveryDueAt: true, orderNumber: true },
  });
  if (!order) return errorJson('Захиалга олдсонгүй', 404);
  if (order.userId !== user.id) return errorJson('Зөвшөөрөлгүй', 403);
  if (order.status === 'delivered' || order.status === 'cancelled') return errorJson('Энэ захиалгыг цуцлах боломжгүй', 409);
  if (!order.deliveryDueAt || order.deliveryDueAt.getTime() > Date.now()) {
    return errorJson('Хүргэлтийн хугацаа хараахан дуусаагүй байна', 409);
  }

  const escrow = await ensureEscrow(id).catch(() => null);
  if (!escrow || !['HOLDING', 'DISPUTED'].includes(escrow.status)) {
    return errorJson('Энэ захиалгын төлбөр дундын дансанд байхгүй — дэлгүүртэй холбогдож буцаалт хүснэ үү', 409);
  }

  const refunded = await refundEscrow(id, LATE_REASON);
  if (!refunded) return errorJson('Буцаалт хийж чадсангүй. Дахин оролдоно уу.', 500);
  await restoreOrderStock(id).catch(() => null);
  await voidAffiliateCommission(id).catch(() => null);

  if (order.shopId) {
    const shop = await prisma.shop.findUnique({ where: { id: order.shopId }, select: { userId: true } });
    await notifyUser(shop?.userId, {
      type: 'order',
      title: '⚠️ Хугацаа хэтэрсэн захиалга цуцлагдлаа',
      body: `#${order.orderNumber || id.slice(-6)} — амласан хугацаандаа хүргээгүй тул худалдан авагч цуцалж, мөнгө буцаагдлаа.`,
      data: { orderId: id },
    }).catch(() => null);
  }
  return json({ status: 'cancelled', refunded: true });
}

import { prisma } from '@/lib/prisma';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

type Line = { productId: string; quantity: number };

function readLines(items: unknown): Line[] {
  const arr = Array.isArray(items) ? items : [];
  const byId = new Map<string, number>();
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as { productId?: unknown; product?: unknown; quantity?: unknown };
    const id = typeof r.productId === 'string' ? r.productId : typeof r.product === 'string' ? r.product : '';
    if (!OBJECT_ID.test(id)) continue;
    const qty = Math.max(1, Math.floor(Number(r.quantity) || 1));
    byId.set(id, (byId.get(id) || 0) + qty);
  }
  return [...byId].map(([productId, quantity]) => ({ productId, quantity }));
}

/**
 * Төлбөр баталгаажсан захиалгын барааны үлдэгдлийг хасна. Нэг захиалгад НЭГ л удаа (stockAppliedAt).
 * Үлдэгдэлгүй (null) бараа — хязгааргүй, хасахгүй. Үлдэгдэл хүрэлцэхгүй бол 0 болгоно.
 */
export async function applyOrderStock(orderId: string): Promise<void> {
  const claim = await prisma.order.updateMany({
    where: { id: orderId, OR: [{ stockAppliedAt: null }, { stockAppliedAt: { isSet: false } }] },
    data: { stockAppliedAt: new Date() },
  });
  if (claim.count === 0) return;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { items: true } });
  for (const line of readLines(order?.items)) {
    const ok = await prisma.product.updateMany({
      where: { id: line.productId, stock: { gte: line.quantity } },
      data: { stock: { decrement: line.quantity } },
    });
    if (ok.count === 0) {
      await prisma.product.updateMany({ where: { id: line.productId, stock: { gt: 0 } }, data: { stock: 0 } });
    }
  }
}

/** Цуцлагдсан / буцаагдсан захиалгын үлдэгдлийг буцааж нэмнэ — зөвхөн өмнө нь хасагдсан бол. */
export async function restoreOrderStock(orderId: string): Promise<void> {
  const claim = await prisma.order.updateMany({
    where: { id: orderId, stockAppliedAt: { gt: new Date(0) } },
    data: { stockAppliedAt: null },
  });
  if (claim.count === 0) return;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { items: true } });
  for (const line of readLines(order?.items)) {
    // Үлдэгдэл хөтөлдөг (тоотой) бараанд л нэмнэ
    await prisma.product.updateMany({
      where: { id: line.productId, stock: { gte: 0 } },
      data: { stock: { increment: line.quantity } },
    });
  }
}

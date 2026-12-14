import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest, json, errorJson } from '@/lib/api-auth';

async function shopProductIds(shopId: string, userId: string) {
  const products = await prisma.product.findMany({
    where: { OR: [{ shopId }, { userId, shopId: { isSet: false } }, { userId, shopId: null }] },
    select: { id: true, name: true, emoji: true },
  });
  return products;
}

// GET /api/store/reviews — энэ дэлгүүрийн бараанд ирсэн сэтгэгдлүүд
// (Өмнө нь хуудас /api/reviews?storeOwner=true дууддаг байсан ч тэр API productId шаарддаг тул үргэлж хоосон байв.)
export async function GET(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const products = await shopProductIds(ctx.shopId, ctx.user.id);
  if (!products.length) return json({ reviews: [] });
  const byId = new Map(products.map((p) => [p.id, p]));
  const reviews = await prisma.review.findMany({
    where: { productId: { in: products.map((p) => p.id) } },
    orderBy: { createdAt: 'desc' },
    take: 200,
  });
  return json({
    reviews: reviews.map((r) => ({
      id: r.id,
      buyerName: r.buyerName || 'Худалдан авагч',
      productId: r.productId,
      productName: byId.get(r.productId)?.name || '',
      productEmoji: byId.get(r.productId)?.emoji || '',
      rating: r.rating,
      comment: r.comment || '',
      reply: r.sellerReply || '',
      isVerified: r.isVerified,
      status: r.status,
      createdAt: r.createdAt,
    })),
  });
}

// POST /api/store/reviews { id, reply } — дэлгүүрийн хариу (худалдан авагчид барааны хуудсанд харагдана)
export async function POST(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const body = await req.json().catch(() => ({}));
  const id = typeof body.id === 'string' ? body.id : '';
  const reply = typeof body.reply === 'string' ? body.reply.trim().slice(0, 1000) : '';
  if (!id) return errorJson('Сэтгэгдэл сонгоно уу', 400);
  const review = await prisma.review.findUnique({ where: { id }, select: { id: true, productId: true } });
  if (!review) return errorJson('Сэтгэгдэл олдсонгүй', 404);
  const products = await shopProductIds(ctx.shopId, ctx.user.id);
  if (!products.some((p) => p.id === review.productId)) return errorJson('Зөвшөөрөлгүй', 403);
  await prisma.review.update({ where: { id }, data: { sellerReply: reply || null } });
  return json({ id, reply });
}

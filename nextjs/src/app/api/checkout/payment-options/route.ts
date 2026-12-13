import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { ok, fail } from '@/lib/api-envelope';
import { isDemoMode } from '@/lib/payment/qpay';
import { hasDirectPayment } from '@/lib/shop-payment';

// GET /api/checkout/payment-options?productId=… — сагсны дэлгүүр ямар төлбөр хүлээн авахыг хэлнэ.
// Нэг захиалга нэг дэлгүүрийнх (order-pricing) тул эхний бараагаар дэлгүүрийг тодорхойлно.
export async function GET(req: NextRequest) {
  const productId = req.nextUrl.searchParams.get('productId') || '';
  if (!/^[0-9a-f]{24}$/i.test(productId)) return fail('productId буруу', 400);

  const product = await prisma.product.findUnique({ where: { id: productId }, select: { shopId: true, userId: true } });
  if (!product) return fail('Бараа олдсонгүй', 404);
  const shop = product.shopId
    ? await prisma.shop.findUnique({ where: { id: product.shopId }, select: { id: true, name: true, paymentInfo: true } })
    : product.userId
      ? await prisma.shop.findFirst({ where: { userId: product.userId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true, paymentInfo: true } })
      : null;

  return ok({
    shopName: shop?.name ?? null,
    direct: hasDirectPayment(shop?.paymentInfo),
    directMethods: {
      bank: Boolean(shop?.paymentInfo?.accountNumber),
      qpayQr: Boolean(shop?.paymentInfo?.qpayQrUrl),
    },
    // eseller-ийн QPay гэрээ тохируулагдаагүй (demo) үед онлайн QPay-г санал болгохгүй
    qpay: !isDemoMode(),
  });
}

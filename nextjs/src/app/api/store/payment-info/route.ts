import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSeller, json, errorJson, getShopForUser, getPreferredShopId } from '@/lib/api-auth';
import { hasDirectPayment, parseShopPaymentInfo } from '@/lib/shop-payment';

// GET /api/store/payment-info — идэвхтэй дэлгүүрийн төлбөр хүлээн авах мэдээлэл
export async function GET(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;
  const shopId = await getShopForUser(user.id, getPreferredShopId(req));
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true, name: true, paymentInfo: true } });
  if (!shop) return errorJson('Дэлгүүр олдсонгүй', 404);
  return json({ shopId: shop.id, shopName: shop.name, paymentInfo: shop.paymentInfo, enabled: hasDirectPayment(shop.paymentInfo) });
}

// PUT /api/store/payment-info — банкны данс, QPay QR, ТТД хадгална
export async function PUT(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof Response) return user;
  const shopId = await getShopForUser(user.id, getPreferredShopId(req));
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);

  const parsed = parseShopPaymentInfo(await req.json().catch(() => ({})));
  if ('error' in parsed) return errorJson(parsed.error, 400);

  const shop = await prisma.shop.update({
    where: { id: shopId },
    data: { paymentInfo: { set: parsed.data } },
    select: { paymentInfo: true },
  });
  return json({ message: 'Хадгалагдлаа', paymentInfo: shop.paymentInfo, enabled: hasDirectPayment(shop.paymentInfo) });
}

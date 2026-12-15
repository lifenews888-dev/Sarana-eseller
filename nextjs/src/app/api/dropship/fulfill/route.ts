import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, json, errorJson, getShopForUser } from '@/lib/api-auth';
import { placeCJOrder } from '@/lib/aliexpress';
import { ensureCargoParcel, getCargoConfig, markOrdered } from '@/lib/cargo';

// POST /api/dropship/fulfill — fulfill a dropship order
type OrderLineItem = { productId?: string; id?: string; name?: string; price?: number; quantity?: number };

export async function POST(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof NextResponse) return user;

  const { orderId } = await req.json();
  if (!orderId) return errorJson('orderId шаардлагатай');

  // Get order
  if (typeof orderId !== 'string' || !/^[a-f\d]{24}$/i.test(orderId)) return errorJson('Захиалга олдсонгүй', 404);
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) return errorJson('Захиалга олдсонгүй', 404);

  // Аюулгүй байдал: зөвхөн захиалгын дэлгүүрийн эзэн эсвэл админ нийлүүлэгчид илгээнэ
  const dbUser = await prisma.user.findUnique({ where: { id: user.id }, select: { role: true } });
  const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(dbUser?.role || user.role);
  const ownsShop = order.shopId
    ? await prisma.shop.findFirst({ where: { id: order.shopId, userId: user.id }, select: { id: true } })
    : null;
  if (!isAdmin && !ownsShop) return errorJson('Захиалга олдсонгүй', 404);
  if (order.status === 'pending' || order.status === 'cancelled') {
    return errorJson('Төлбөр төлөгдөөгүй эсвэл цуцлагдсан захиалга');
  }

  // Check order has dropship items
  const items = (order.items || []) as OrderLineItem[];
  const dropshipItems = [];

  for (const item of items) {
    const productId = item.productId || item.id;
    if (!productId) continue;
    const dropship = await prisma.dropshipProduct.findFirst({ where: { productId } });
    if (dropship) {
      dropshipItems.push({ item, dropship });
    }
  }

  if (dropshipItems.length === 0) return errorJson('Энэ захиалгад dropship бараа байхгүй');

  // Check if already fulfilled
  const existing = await prisma.dropshipOrder.findUnique({ where: { orderId } });
  if (existing) return errorJson('Аль хэдийн нийлүүлэгчид илгээсэн');

  // Зөвхөн CJ-ийн бараа API-аар захиалагдана; бусад (AliExpress) нийлүүлэгчийн сайтаар гараар
  const cjItems = dropshipItems.filter((d) => d.dropship.supplierName === 'cj');
  const manual = dropshipItems
    .filter((d) => d.dropship.supplierName !== 'cj')
    .map((d) => ({ name: d.item.name, quantity: d.item.quantity || 1, supplierUrl: d.dropship.supplierUrl }));
  if (cjItems.length === 0) {
    return errorJson(`Энэ захиалгын барааг нийлүүлэгчийн сайтаас гараар захиална уу: ${manual.map((m) => `${m.name} ×${m.quantity} (${m.supplierUrl})`).join('; ')}`, 400);
  }

  // Карго нэгтгэл: нийлүүлэгч худалдан авагч руу биш, Хятад дахь хүлээн авах цэг рүү илгээнэ
  const cfg = await getCargoConfig();
  if (!cfg.chinaAddress) return errorJson('Хятад дахь хүлээн авах хаяг тохируулаагүй байна (админ → Карго → Тохиргоо)', 409);
  await ensureCargoParcel(orderId);
  const parcel = await prisma.cargoParcel.findUnique({ where: { orderId } });
  if (!parcel) return errorJson('Ачааны бүртгэл үүсгэж чадсангүй', 500);
  const address = {
    name: `${cfg.chinaContact || 'eseller'} ${parcel.code}`,
    phone: cfg.chinaPhone || '',
    country: 'CN',
    province: '',
    city: '',
    address: cfg.chinaAddress,
    zip: '',
  };

  const result = await placeCJOrder({
    products: cjItems.map((d) => ({ vid: d.dropship.supplierSku || d.dropship.supplierId, quantity: d.item.quantity || 1 })),
    address,
    orderNumber: `ESL-${order.id.slice(-8)}`,
  });

  // Амжилтгүй бол бүртгэхгүй — дахин оролдох боломжтой, хуурамч "илгээгдлээ" гэхгүй
  if (!result.success) {
    return errorJson(`Нийлүүлэгчид илгээж чадсангүй: ${result.error || 'алдаа'}`, 502);
  }

  await markOrdered(parcel.id, parcel.shopId, user.id, result.orderId, result.trackingNumber).catch(() => null);

  const dsOrder = await prisma.dropshipOrder.create({
    data: {
      orderId,
      supplierOrderId: result.orderId,
      status: 'ORDERED',
      trackingNumber: result.trackingNumber,
    },
  });

  return json({
    message: 'Нийлүүлэгчид захиалга илгээгдлээ',
    dropshipOrder: dsOrder,
    ...(manual.length ? { manual } : {}),
  });
}

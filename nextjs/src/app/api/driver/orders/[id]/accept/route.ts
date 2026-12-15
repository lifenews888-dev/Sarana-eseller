import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireDriver, json, errorJson } from '@/lib/api-auth';
import { notifyUser } from '@/lib/notify';
import { DRIVER_DEBT_LIMIT, driverBalance } from '@/lib/delivery-pay';
import { deliveryCodeOf } from '@/lib/delivery-code';

// POST /api/driver/orders/[id]/accept
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const user = await requireDriver(req);
  if (user instanceof NextResponse) return user;

  const { id } = await params;

  // Дэлгүүрээс бэлнээр авсан хүргэлтийн шимтгэлийн өр хэт их бол шинэ захиалга авахгүй
  const balance = await driverBalance(user.id);
  if (balance < -DRIVER_DEBT_LIMIT) {
    return errorJson(`Платформын шимтгэлийн өр ${(-balance).toLocaleString()}₮ болсон. Өрөө барагдуулсны дараа захиалга авна (админтай холбогдоно уу).`, 403);
  }

  const order = await prisma.order.findFirst({
    where: { id, status: 'ready', OR: [{ driverId: null }, { driverId: { isSet: false } }] },
  });
  if (!order) return errorJson('Захиалга авах боломжгүй', 400);

  // Хоёр жолооч зэрэг дарвал зөвхөн нэг нь авна
  const taken = await prisma.order.updateMany({
    where: { id, status: 'ready', OR: [{ driverId: null }, { driverId: { isSet: false } }] },
    data: {
      driverId: user.id,
      status: 'delivering',
      statusHistory: { push: { status: 'delivering', at: new Date().toISOString(), by: user.id, note: 'Жолооч авсан' } },
    },
  });
  if (taken.count === 0) return errorJson('Захиалгыг өөр жолооч авсан', 409);
  const updated = (await prisma.order.findUnique({ where: { id } }))!;

  // Push buyer
  await notifyUser(order.userId, {
    type: 'delivery',
    title: 'Жолооч таны захиалгыг авлаа',
    body: deliveryCodeOf(order.trackingCode)
      ? `Хүргэлт замдаа гарлаа. Барааг хүлээн авахдаа жолоочид хэлэх код: ${deliveryCodeOf(order.trackingCode)}`
      : 'Хүргэлт замдаа гарлаа',
    data: { orderId: id },
  });

  // Шууд төлсөн захиалга: хүргэлтийн мөнгө дэлгүүрт байгаа — жолоочид барааг өгөхдөө хүргэлтийн мөнгийг өгнө
  const fee = Math.round(order.deliveryFee || 0);
  if (order.shopId && fee > 0) {
    const shop = await prisma.shop.findUnique({ where: { id: order.shopId }, select: { userId: true } });
    const direct = order.paymentMethod === 'direct';
    await notifyUser(shop?.userId, {
      type: 'delivery',
      title: '🚚 Жолооч захиалгыг авахаар ирнэ',
      body: direct
        ? `#${order.orderNumber || id.slice(-6)} — барааг өгөхдөө хүргэлтийн ${fee.toLocaleString()}₮-ийг жолоочид өгнө үү`
        : `#${order.orderNumber || id.slice(-6)} — хүргэлтийн төлбөрийг платформ жолоочид шилжүүлнэ`,
      data: { orderId: id, screen: 'seller-orders' },
    }).catch(() => null);
  }

  return json({ order: updated });
}

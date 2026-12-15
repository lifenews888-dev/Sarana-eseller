import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireDriver, json } from '@/lib/api-auth';
import { getCargoConfig } from '@/lib/cargo';
import { maskName } from '@/lib/driver-kyc';
import { deliveryCommissionOf, getDeliveryCommissionPct } from '@/lib/delivery-pay';

/** Захиалга авахаас өмнө зөвхөн дүүрэг харагдана — утас, гудамж, байр, тэмдэглэл нуугдана */
function maskedDelivery(d: unknown): { address: { district: string | null } } | null {
  const a = (d as { address?: { district?: string | null } | null } | null)?.address;
  return a ? { address: { district: a.district || null } } : null;
}

// GET /api/driver/orders?type=available|mine|history
export async function GET(req: NextRequest) {
  const user = await requireDriver(req);
  if (user instanceof NextResponse) return user;

  const type = req.nextUrl.searchParams.get('type') || 'mine';
  const pct = await getDeliveryCommissionPct();
  // Жолоочид харуулах хөлс: хүргэлтийн төлбөр, шимтгэл, цэвэр, мөнгө хаанаас
  const pay = (o: { deliveryFee: number | null; paymentMethod: string | null; driverFee?: number | null; driverCommission?: number | null; driverPayVia?: string | null }) => {
    const fee = Math.round(o.driverFee || o.deliveryFee || 0);
    if (fee <= 0) return null;
    const commission = o.driverCommission ?? deliveryCommissionOf(fee, pct);
    return { fee, commission, net: fee - commission, fromShop: o.paymentMethod === 'direct', status: o.driverPayVia || null };
  };

  if (type === 'available') {
    // Orders ready for driver pickup
    const orders = await prisma.order.findMany({
      where: { status: 'ready', OR: [{ driverId: null }, { driverId: { isSet: false } }] },
      orderBy: { createdAt: 'asc' },
      take: 20,
    });

    // Enrich with buyer + shop
    const buyerIds = [...new Set(orders.map((o) => o.userId).filter(Boolean))];
    const shopIds = [...new Set(orders.map((o) => o.shopId).filter(Boolean) as string[])];

    const [buyers, shops] = await Promise.all([
      prisma.user.findMany({
        where: { id: { in: buyerIds } },
        select: { id: true, name: true },
      }),
      prisma.shop.findMany({
        where: { id: { in: shopIds } },
        select: { id: true, name: true, address: true, phone: true },
      }),
    ]);
    const buyerMap = new Map(buyers.map((b) => [b.id, b]));
    const shopMap = new Map(shops.map((s) => [s.id, s]));
    // Карго-гоор ирсэн захиалгыг дэлгүүрээс биш eseller-ийн УБ агуулахаас авна
    const cargoOrderIds = new Set((await prisma.cargoParcel.findMany({ where: { orderId: { in: orders.map((o) => o.id) }, status: 'OUT_FOR_DELIVERY' }, select: { orderId: true } })).map((p) => p.orderId));
    const cfg = cargoOrderIds.size ? await getCargoConfig() : null;
    const warehouse = cfg ? { id: 'cargo-warehouse', name: 'eseller карго агуулах', address: cfg.ubWarehouseAddress, phone: cfg.ubWarehousePhone } : null;

    return json({
      orders: orders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        total: o.total,
        items: o.items,
        deliveryAddress: null,
        delivery: maskedDelivery(o.delivery),
        createdAt: o.createdAt,
        buyer: { name: maskName(buyerMap.get(o.userId)?.name), phone: null },
        masked: true,
        pay: pay(o),
        shop: cargoOrderIds.has(o.id) ? warehouse : o.shopId ? shopMap.get(o.shopId) || null : null,
        pickupFromWarehouse: cargoOrderIds.has(o.id),
      })),
    });
  }

  // My active deliveries (type=mine) эсвэл хүргэсэн түүх (type=history)
  const history = type === 'history';
  const orders = await prisma.order.findMany({
    where: history
      ? { driverId: user.id, status: 'delivered' }
      : { driverId: user.id, status: { in: ['delivering', 'handed_to_driver'] } },
    orderBy: history ? { updatedAt: 'desc' } : { createdAt: 'desc' },
    take: history ? 50 : 30,
  });
  const shopIdsMine = [...new Set(orders.map((o) => o.shopId).filter(Boolean) as string[])];
  const shopsMine = await prisma.shop.findMany({
    where: { id: { in: shopIdsMine } },
    select: { id: true, name: true, address: true, phone: true },
  });
  const shopMapMine = new Map(shopsMine.map((s) => [s.id, s]));

  const buyerIds = [...new Set(orders.map((o) => o.userId).filter(Boolean))];
  const buyers = await prisma.user.findMany({
    where: { id: { in: buyerIds } },
    select: { id: true, name: true, phone: true },
  });
  const buyerMap = new Map(buyers.map((b) => [b.id, b]));

  return json({
    orders: orders.map((o) => ({
      id: o.id,
      orderNumber: o.orderNumber,
      status: o.status,
      total: o.total,
      items: o.items,
      deliveryAddress: o.deliveryAddress,
      delivery: o.delivery,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
      buyer: buyerMap.get(o.userId) || null,
      shop: o.shopId ? shopMapMine.get(o.shopId) || null : null,
      pay: pay(o),
      // Хүргэхдээ худалдан авагчийн 4 тэмдэгт код шаардана (код нь жолоочид харагдахгүй)
      needsCode: Boolean(o.trackingCode),
    })),
  });
}

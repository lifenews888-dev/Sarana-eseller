import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import {
  CargoError, arriveShipment, createShipment, credit, departShipment, dispatchParcel, getCargoConfig,
  receiveInChina, retryHolds, weighParcel, reweighParcel, cancelParcel, overrideStatus, type CargoStatus,
} from '@/lib/cargo';
import { notifyUser } from '@/lib/notify';

// GET /api/admin/cargo?status= — ачаа, багц, цэнэглэлт, тохиргоо, тайлан
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const status = req.nextUrl.searchParams.get('status');

  // Нэг ачааны дэлгэрэнгүй: бүх түүх + дансны гүйлгээ
  const parcelId = req.nextUrl.searchParams.get('parcel');
  if (parcelId) {
    const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
    if (!p) return errorJson('Ачаа олдсонгүй', 404);
    const [txns, shop, order] = await Promise.all([
      prisma.cargoTxn.findMany({ where: { parcelId: p.id }, orderBy: { createdAt: 'asc' } }),
      prisma.shop.findUnique({ where: { id: p.shopId }, select: { id: true, name: true, phone: true } }),
      prisma.order.findUnique({ where: { id: p.orderId }, select: { orderNumber: true, status: true, delivery: true, items: true } }),
    ]);
    const actorIds = [...new Set((p.events as { by?: string }[]).map((e) => e.by).filter((b): b is string => !!b && /^[a-f0-9]{24}$/i.test(b)))];
    const actors = await prisma.user.findMany({ where: { id: { in: actorIds } }, select: { id: true, name: true, role: true } });
    return json({ parcel: p, txns, shop, order, actors });
  }

  // Бүх дэлгүүрийн карго данс
  if (req.nextUrl.searchParams.get('wallets')) {
    const wallets = await prisma.cargoWallet.findMany({ orderBy: { updatedAt: 'desc' }, take: 300 });
    const shops = await prisma.shop.findMany({ where: { id: { in: wallets.map((w) => w.shopId) } }, select: { id: true, name: true, phone: true } });
    const sm = new Map(shops.map((s) => [s.id, s]));
    return json({ wallets: wallets.map((w) => ({ ...w, shop: sm.get(w.shopId) ?? null })) });
  }

  const [cfg, parcels, shipments, topups, counts] = await Promise.all([
    getCargoConfig(),
    prisma.cargoParcel.findMany({ where: status && status !== 'ALL' ? { status } : { status: { notIn: ['DELIVERED', 'CANCELLED'] } }, orderBy: { createdAt: 'asc' }, take: 300 }),
    prisma.cargoShipment.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.cargoTopup.findMany({ orderBy: { createdAt: 'desc' }, take: 60 }),
    prisma.cargoParcel.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);

  const shopIds = [...new Set([...parcels.map((p) => p.shopId), ...topups.map((t) => t.shopId)])];
  const [shops, wallets, orders] = await Promise.all([
    prisma.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, name: true, phone: true } }),
    prisma.cargoWallet.findMany({ where: { shopId: { in: shopIds } } }),
    prisma.order.findMany({ where: { id: { in: parcels.map((p) => p.orderId) } }, select: { id: true, orderNumber: true, status: true, delivery: true } }),
  ]);
  const sm = new Map(shops.map((s) => [s.id, s]));
  const wm = new Map(wallets.map((w) => [w.shopId, w.balance]));
  const om = new Map(orders.map((o) => [o.id, o]));

  // Тайлан: суутгасан карго/хүргэлт vs тээвэрлэгчийн бодит зардал
  const [charged, cost] = await Promise.all([
    prisma.cargoTxn.aggregate({ where: { type: 'charge' }, _sum: { amount: true } }),
    prisma.cargoShipment.aggregate({ _sum: { carrierCost: true } }),
  ]);
  const shipmentWeights = await prisma.cargoParcel.groupBy({ by: ['shipmentId'], where: { shipmentId: { in: shipments.map((s) => s.id) } }, _count: { _all: true }, _sum: { weightKg: true, cargoFee: true } });
  const swm = new Map(shipmentWeights.map((w) => [w.shipmentId, w]));

  return json({
    config: cfg,
    counts: Object.fromEntries(counts.map((c) => [c.status, c._count._all])),
    parcels: parcels.map((p) => {
      const o = om.get(p.orderId);
      return {
        ...p, events: undefined,
        shop: sm.get(p.shopId) || null, balance: wm.get(p.shopId) ?? 0,
        orderNumber: o?.orderNumber ?? null, orderStatus: o?.status ?? null,
        district: o?.delivery?.address?.district ?? null,
      };
    }),
    shipments: shipments.map((s) => ({ ...s, parcels: swm.get(s.id)?._count._all ?? 0, weightKg: swm.get(s.id)?._sum.weightKg ?? 0, charged: swm.get(s.id)?._sum.cargoFee ?? 0 })),
    topups: topups.map((t) => ({ ...t, shop: sm.get(t.shopId) || null, balance: wm.get(t.shopId) ?? 0 })),
    report: { charged: -(charged._sum.amount ?? 0), carrierCost: cost._sum.carrierCost ?? 0 },
  });
}

const int = (v: unknown, min: number, max: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};
const str = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) || null : undefined);

// POST /api/admin/cargo { action, ... }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const b = await req.json().catch(() => ({}));
  const ids: string[] = Array.isArray(b.parcelIds) ? b.parcelIds.filter((x: unknown) => typeof x === 'string').slice(0, 200) : [];

  try {
    switch (b.action) {
      case 'config': {
        const cfg = await getCargoConfig();
        const kg = Number(b.minChargeKg);
        const updated = await prisma.cargoConfig.update({
          where: { id: cfg.id },
          data: {
            chinaAddress: str(b.chinaAddress, 400), chinaContact: str(b.chinaContact, 80), chinaPhone: str(b.chinaPhone, 40),
            ubWarehouseAddress: str(b.ubWarehouseAddress, 300), ubWarehousePhone: str(b.ubWarehousePhone, 40),
            ratePerKg: int(b.ratePerKg, 0, 200000), lastMileFeeUB: int(b.lastMileFeeUB, 0, 200000), aimagHandoffFee: int(b.aimagHandoffFee, 0, 200000),
            transitDays: int(b.transitDays, 1, 60), ...(Number.isFinite(kg) ? { minChargeKg: Math.min(10, Math.max(0, kg)) } : {}),
            topupBankName: str(b.topupBankName, 80), topupAccount: str(b.topupAccount, 40), topupAccountName: str(b.topupAccountName, 120),
            updatedById: auth.id,
          },
        });
        return json({ config: updated });
      }
      case 'new_shipment':
        return json({ shipment: await createShipment(auth.id) });
      case 'receive_cn': {
        let done = 0;
        for (const id of ids) { await receiveInChina(id, String(b.shipmentId || ''), auth.id); done++; }
        return json({ done });
      }
      case 'depart':
        return json({ done: await departShipment(String(b.shipmentId || ''), auth.id) });
      case 'arrive':
        return json({ done: await arriveShipment(String(b.shipmentId || ''), auth.id, int(b.carrierCost, 0, 1_000_000_000) ?? null) });
      case 'weigh': {
        const p = await weighParcel(String(b.parcelId || ''), Number(b.weightKg), auth.id);
        if (p.status === 'HOLD') {
          const shop = await prisma.shop.findUnique({ where: { id: p.shopId }, select: { userId: true } });
          if (shop) await notifyUser(shop.userId, { type: 'cargo', title: 'Карго данс цэнэглэнэ үү', body: `${p.code}: ${p.holdReason}`, data: { url: '/dashboard/store/cargo' } }).catch(() => null);
        }
        return json({ parcel: p });
      }
      case 'dispatch': {
        let done = 0; let held = 0;
        for (const id of ids) { const p = await dispatchParcel(id, auth.id); if (p.status === 'HOLD') held++; else done++; }
        return json({ done, held });
      }
      case 'topup_confirm':
      case 'topup_reject': {
        const t = await prisma.cargoTopup.findUnique({ where: { id: String(b.topupId || '') } });
        if (!t || t.status !== 'pending') return errorJson('Хүсэлт олдсонгүй эсвэл шийдэгдсэн');
        const claimed = await prisma.cargoTopup.updateMany({
          where: { id: t.id, status: 'pending' },
          data: { status: b.action === 'topup_confirm' ? 'confirmed' : 'rejected', reviewedById: auth.id, reviewedAt: new Date(), note: str(b.note, 300) ?? null },
        });
        if (claimed.count === 0) return errorJson('Аль хэдийн шийдэгдсэн', 409);
        const shop = await prisma.shop.findUnique({ where: { id: t.shopId }, select: { userId: true } });
        if (b.action === 'topup_reject') {
          if (shop) await notifyUser(shop.userId, { type: 'cargo', title: 'Карго цэнэглэлт баталгаажсангүй', body: `${t.reference}: ${str(b.note, 300) || 'Гүйлгээ олдсонгүй'}`, data: { url: '/dashboard/store/cargo' } }).catch(() => null);
          return json({ ok: true });
        }
        const balance = await credit(t.shopId, t.amount, 'topup', `Цэнэглэлт ${t.reference}`, auth.id, { topupId: t.id });
        const released = await retryHolds(t.shopId, auth.id);
        if (shop) await notifyUser(shop.userId, { type: 'cargo', title: 'Карго данс цэнэглэгдлээ', body: `${t.amount.toLocaleString('en-US')}₮ · үлдэгдэл ${balance.toLocaleString('en-US')}₮${released ? ` · ${released} ачаа хөдөлгөөнд орлоо` : ''}`, data: { url: '/dashboard/store/cargo' } }).catch(() => null);
        return json({ balance, released });
      }
      case 'adjust': {
        const amount = int(b.amount, -50_000_000, 50_000_000);
        const note = str(b.note, 300);
        if (!amount || !note || typeof b.shopId !== 'string' || !/^[a-f0-9]{24}$/i.test(b.shopId)) return errorJson('Дэлгүүр, дүн, шалтгаан шаардлагатай');
        const balance = await credit(b.shopId, amount, 'adjust', `Админ засвар: ${note}`, auth.id);
        await prisma.adminLog.create({ data: { adminId: auth.id, action: 'cargo.wallet.adjust', shopId: b.shopId, after: { amount, balance }, note } });
        if (amount > 0) await retryHolds(b.shopId, auth.id);
        return json({ balance });
      }
      case 'reweigh': {
        const reason = str(b.reason, 300);
        if (!reason) return errorJson('Шалтгаан бичнэ үү');
        return json({ parcel: await reweighParcel(String(b.parcelId || ''), Number(b.weightKg), auth.id, reason) });
      }
      case 'cancel': {
        const reason = str(b.reason, 300);
        if (!reason) return errorJson('Шалтгаан бичнэ үү');
        const p = await cancelParcel(String(b.parcelId || ''), auth.id, reason, b.refund !== false);
        await prisma.adminLog.create({ data: { adminId: auth.id, action: 'cargo.parcel.cancel', shopId: p.shopId, after: { parcelId: p.id, refund: b.refund !== false }, note: reason } });
        return json({ parcel: p });
      }
      case 'override': {
        const reason = str(b.reason, 300);
        if (!reason) return errorJson('Шалтгаан бичнэ үү');
        return json({ parcel: await overrideStatus(String(b.parcelId || ''), String(b.status) as CargoStatus, auth.id, reason) });
      }
      default:
        return errorJson('Үйлдэл буруу');
    }
  } catch (e) {
    if (e instanceof CargoError) return errorJson(e.message, e.status);
    console.error('[admin/cargo]', e);
    return errorJson('Алдаа гарлаа', 500);
  }
}

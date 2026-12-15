import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, getShopForUser, getPreferredShopId } from '@/lib/api-auth';
import { CargoError, ensureCargoParcel, getCargoConfig, markOrdered, walletBalance } from '@/lib/cargo';

async function shopOf(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return { error: auth } as const;
  const shopId = await getShopForUser(auth.id, getPreferredShopId(req));
  if (!shopId) return { error: errorJson('Дэлгүүр олдсонгүй', 404) } as const;
  return { auth, shopId } as const;
}

// GET /api/cargo/shop — карго данс, ачаанууд, гүйлгээ, Хятадын хаяг, цэнэглэх заавар
export async function GET(req: NextRequest) {
  const ctx = await shopOf(req);
  if ('error' in ctx) return ctx.error;
  const { shopId } = ctx;

  // Төлбөр баталгаажсан dropship захиалгад бүртгэл дутуу бол үүсгэнэ (хуучин захиалга ч орно)
  const recent = await prisma.order.findMany({
    where: { shopId, status: { in: ['confirmed', 'preparing', 'ready', 'delivering'] } },
    select: { id: true }, orderBy: { createdAt: 'desc' }, take: 60,
  });
  for (const o of recent) await ensureCargoParcel(o.id).catch(() => null);

  const [cfg, balance, parcels, txns, topups] = await Promise.all([
    getCargoConfig(),
    walletBalance(shopId),
    prisma.cargoParcel.findMany({ where: { shopId }, orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.cargoTxn.findMany({ where: { shopId }, orderBy: { createdAt: 'desc' }, take: 50 }),
    prisma.cargoTopup.findMany({ where: { shopId }, orderBy: { createdAt: 'desc' }, take: 10 }),
  ]);
  const orders = await prisma.order.findMany({ where: { id: { in: parcels.map((p) => p.orderId) } }, select: { id: true, orderNumber: true, items: true, status: true } });
  const om = new Map(orders.map((o) => [o.id, o]));
  const dropship = await prisma.dropshipProduct.findMany({
    where: { productId: { in: orders.flatMap((o) => (Array.isArray(o.items) ? o.items : []).map((i) => String((i as { productId?: string; product?: string })?.productId || (i as { product?: string })?.product || ''))) } },
    select: { productId: true, supplierUrl: true, supplierName: true },
  });
  const dm = new Map(dropship.map((d) => [d.productId, d]));

  return json({
    balance,
    config: {
      chinaAddress: cfg.chinaAddress, chinaContact: cfg.chinaContact, chinaPhone: cfg.chinaPhone,
      ratePerKg: cfg.ratePerKg, minChargeKg: cfg.minChargeKg, lastMileFeeUB: cfg.lastMileFeeUB, aimagHandoffFee: cfg.aimagHandoffFee, transitDays: cfg.transitDays,
      topupBankName: cfg.topupBankName, topupAccount: cfg.topupAccount, topupAccountName: cfg.topupAccountName,
    },
    parcels: parcels.map((p) => {
      const o = om.get(p.orderId);
      const items = (Array.isArray(o?.items) ? o!.items : []) as { productId?: string; product?: string; name?: string; quantity?: number }[];
      return {
        id: p.id, code: p.code, status: p.status, holdReason: p.holdReason, zone: p.zone,
        weightKg: p.weightKg, cargoFee: p.cargoFee, lastMileFee: p.lastMileFee,
        supplierOrderRef: p.supplierOrderRef, supplierTracking: p.supplierTracking,
        orderId: p.orderId, orderNumber: o?.orderNumber ?? null, createdAt: p.createdAt,
        items: items.map((i) => {
          const d = dm.get(String(i.productId || i.product || ''));
          return { name: i.name, quantity: i.quantity || 1, supplierUrl: d?.supplierUrl ?? null, supplier: d?.supplierName ?? null };
        }).filter((i) => i.supplierUrl),
      };
    }),
    txns,
    topups,
  });
}

// POST /api/cargo/shop { action: 'topup', amount } | { action: 'ordered', parcelId, supplierOrderRef, supplierTracking }
export async function POST(req: NextRequest) {
  const ctx = await shopOf(req);
  if ('error' in ctx) return ctx.error;
  const { auth, shopId } = ctx;
  const body = await req.json().catch(() => ({}));

  try {
    if (body.action === 'topup') {
      const amount = Math.round(Number(body.amount));
      if (!(amount >= 10000 && amount <= 50_000_000)) return errorJson('Цэнэглэх дүн 10,000₮ – 50,000,000₮ байна');
      const cfg = await getCargoConfig();
      if (!cfg.topupAccount) return errorJson('Цэнэглэх данс одоогоор тохируулагдаагүй байна. Админтай холбогдоно уу.', 409);
      const pending = await prisma.cargoTopup.count({ where: { shopId, status: 'pending' } });
      if (pending >= 3) return errorJson('Хүлээгдэж буй 3 хүсэлт байна — баталгаажихыг хүлээнэ үү', 429);
      const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      for (let i = 0; i < 3; i++) {
        let ref = 'CG-';
        for (let j = 0; j < 6; j++) ref += alphabet[Math.floor(Math.random() * alphabet.length)];
        try {
          const t = await prisma.cargoTopup.create({ data: { shopId, amount, reference: ref } });
          return json({ topup: t });
        } catch (e) {
          if ((e as { code?: string }).code !== 'P2002') throw e;
        }
      }
      return errorJson('Дахин оролдоно уу', 500);
    }
    if (body.action === 'ordered') {
      const p = await markOrdered(String(body.parcelId || ''), shopId, auth.id,
        typeof body.supplierOrderRef === 'string' ? body.supplierOrderRef.trim() : null,
        typeof body.supplierTracking === 'string' ? body.supplierTracking.trim() : null);
      return json({ parcel: p });
    }
    return errorJson('Үйлдэл буруу');
  } catch (e) {
    if (e instanceof CargoError) return errorJson(e.message, e.status);
    throw e;
  }
}

// Карго нэгтгэл: гадаадаас захиалгаар ирэх барааг Хятад дахь цэгт хүлээн авч, багцлан УБ агуулахад
// авчирч, жинлэн дэлгүүрийн урьдчилсан карго данснаас суутгаад жолооч / аймгийн унаагаар хүргэнэ.
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { isAimag } from '@/lib/delivery-zones';

import { CARGO_STATUS, CARGO_LABEL, BUYER_STEPS, buyerStepIndex, type CargoStatus } from '@/lib/cargo-labels';
export { CARGO_STATUS, CARGO_LABEL, BUYER_STEPS, buyerStepIndex, type CargoStatus };

export class CargoError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

const PAID_STATUSES = ['confirmed', 'preparing', 'ready', 'delivering', 'delivered'];

export async function getCargoConfig() {
  const found = await prisma.cargoConfig.findUnique({ where: { key: 'default' } });
  return found ?? prisma.cargoConfig.create({ data: { key: 'default' } });
}

function newCode(prefix: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 6; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-${s}`;
}

function event(status: string, by: string | null, note?: string): Prisma.InputJsonValue {
  return { status, at: new Date().toISOString(), by: by ?? 'system', ...(note ? { note } : {}) };
}

function orderProductIds(items: unknown): string[] {
  return (Array.isArray(items) ? items : [])
    .map((i) => { const it = i as { productId?: unknown; product?: unknown } | null; return typeof it?.productId === 'string' ? it.productId : typeof it?.product === 'string' ? it.product : ''; })
    .filter((v) => /^[a-f0-9]{24}$/i.test(v));
}

/** Захиалгад гадаадаас (dropship) ирэх бараа байгаа эсэх */
export async function orderHasDropship(items: unknown): Promise<boolean> {
  const ids = orderProductIds(items);
  if (ids.length === 0) return false;
  const n = await prisma.dropshipProduct.count({ where: { productId: { in: ids } } });
  return n > 0;
}

/** Төлбөр баталгаажсан, dropship бараатай захиалгад ачааны бүртгэл үүсгэнэ (давтан дуудахад аюулгүй) */
export async function ensureCargoParcel(orderId: string): Promise<void> {
  const exists = await prisma.cargoParcel.findUnique({ where: { orderId }, select: { id: true } });
  if (exists) return;
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, shopId: true, status: true, items: true, delivery: true } });
  if (!order?.shopId || !PAID_STATUSES.includes(order.status)) return;
  if (!(await orderHasDropship(order.items))) return;
  const zone = isAimag(order.delivery?.address?.district ?? null) ? 'AIMAG' : 'UB';
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await prisma.cargoParcel.create({
        data: { orderId, shopId: order.shopId, code: newCode('ESL'), zone, status: 'AWAITING_ORDER', events: [event('AWAITING_ORDER', null, 'Төлбөр баталгаажсан')] },
      });
      return;
    } catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'P2002') {
        if (await prisma.cargoParcel.findUnique({ where: { orderId }, select: { id: true } })) return;
        continue; // код давхардсан — дахин
      }
      throw e;
    }
  }
}

// ── Карго данс ─────────────────────────────────────────

async function wallet(shopId: string) {
  return prisma.cargoWallet.upsert({ where: { shopId }, update: {}, create: { shopId, balance: 0 } });
}

export async function walletBalance(shopId: string): Promise<number> {
  return (await wallet(shopId)).balance;
}

/** Үлдэгдэл хүрвэл атомаар суутгана; хүрэхгүй бол false */
async function charge(shopId: string, amount: number, note: string, parcelId: string | null, byId: string | null): Promise<boolean> {
  if (amount <= 0) return true;
  await wallet(shopId);
  const r = await prisma.cargoWallet.updateMany({ where: { shopId, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
  if (r.count === 0) return false;
  const w = await prisma.cargoWallet.findUnique({ where: { shopId } });
  await prisma.cargoTxn.create({ data: { shopId, type: 'charge', amount: -amount, balanceAfter: w?.balance ?? 0, note, parcelId, byId } });
  return true;
}

export async function credit(shopId: string, amount: number, type: 'topup' | 'refund' | 'adjust', note: string, byId: string | null, extra: { topupId?: string; parcelId?: string } = {}): Promise<number> {
  await wallet(shopId);
  const w = await prisma.cargoWallet.update({ where: { shopId }, data: { balance: { increment: amount } } });
  await prisma.cargoTxn.create({ data: { shopId, type, amount, balanceAfter: w.balance, note, byId, topupId: extra.topupId ?? null, parcelId: extra.parcelId ?? null } });
  return w.balance;
}

// ── Ачааны төлөв ───────────────────────────────────────

async function setStatus(parcelId: string, status: CargoStatus, by: string | null, note?: string, data: Prisma.CargoParcelUpdateInput = {}) {
  return prisma.cargoParcel.update({ where: { id: parcelId }, data: { ...data, status, events: { push: event(status, by, note) } } });
}

export function cargoFeeFor(kg: number, cfg: { ratePerKg: number; minChargeKg: number }): number {
  const billable = Math.max(kg, cfg.minChargeKg || 0);
  return Math.ceil((billable * cfg.ratePerKg) / 100) * 100;
}

/** Дэлгүүр: нийлүүлэгчид захиалсан гэж тэмдэглэнэ */
export async function markOrdered(parcelId: string, shopId: string, byId: string, ref: string | null, tracking: string | null) {
  const p = await prisma.cargoParcel.findFirst({ where: { id: parcelId, shopId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (!['AWAITING_ORDER', 'ORDERED'].includes(p.status)) throw new CargoError('Ачаа аль хэдийн Хятадын агуулахад ирсэн');
  const data = { supplierOrderRef: ref?.slice(0, 120) || p.supplierOrderRef, supplierTracking: tracking?.slice(0, 120) || p.supplierTracking };
  if (p.status === 'ORDERED') return prisma.cargoParcel.update({ where: { id: p.id }, data });
  return setStatus(p.id, 'ORDERED', byId, 'Дэлгүүр нийлүүлэгчид захиалсан', data);
}

/** Админ: Хятадын агуулахад хүлээн авсан → нээлттэй багцад нэмнэ */
export async function receiveInChina(parcelId: string, shipmentId: string, byId: string) {
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (!['AWAITING_ORDER', 'ORDERED', 'RECEIVED_CN'].includes(p.status)) throw new CargoError(`${p.code}: аль хэдийн замд гарсан`);
  const s = await prisma.cargoShipment.findUnique({ where: { id: shipmentId } });
  if (!s || s.status !== 'OPEN') throw new CargoError('Нээлттэй багц сонгоно уу');
  return setStatus(p.id, 'RECEIVED_CN', byId, `Багц ${s.code}`, { shipmentId: s.id });
}

export async function createShipment(byId: string) {
  const d = new Date(Date.now() + 8 * 3600e3);
  const stamp = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  const count = await prisma.cargoShipment.count({ where: { code: { startsWith: `SHP-${stamp}` } } });
  return prisma.cargoShipment.create({ data: { code: `SHP-${stamp}-${count + 1}`, createdById: byId } });
}

export async function departShipment(shipmentId: string, byId: string) {
  const s = await prisma.cargoShipment.findUnique({ where: { id: shipmentId } });
  if (!s || s.status !== 'OPEN') throw new CargoError('Зөвхөн нээлттэй багц замд гарна');
  const parcels = await prisma.cargoParcel.findMany({ where: { shipmentId, status: 'RECEIVED_CN' }, select: { id: true } });
  if (parcels.length === 0) throw new CargoError('Багцад ачаа алга');
  await prisma.cargoShipment.update({ where: { id: s.id }, data: { status: 'IN_TRANSIT', departedAt: new Date() } });
  for (const p of parcels) await setStatus(p.id, 'IN_TRANSIT', byId, `Багц ${s.code} замд гарсан`);
  return parcels.length;
}

export async function arriveShipment(shipmentId: string, byId: string, carrierCost: number | null) {
  const s = await prisma.cargoShipment.findUnique({ where: { id: shipmentId } });
  if (!s || s.status !== 'IN_TRANSIT') throw new CargoError('Зөвхөн замд яваа багц ирнэ');
  await prisma.cargoShipment.update({ where: { id: s.id }, data: { status: 'ARRIVED', arrivedAt: new Date(), ...(carrierCost != null ? { carrierCost } : {}) } });
  const parcels = await prisma.cargoParcel.findMany({ where: { shipmentId, status: 'IN_TRANSIT' }, select: { id: true } });
  for (const p of parcels) await setStatus(p.id, 'AT_UB', byId, `Багц ${s.code} УБ агуулахад ирсэн — жинлэх`);
  return parcels.length;
}

/** Админ: УБ агуулахад жинлээд каргоны төлбөрийг дэлгүүрийн данснаас суутгана */
export async function weighParcel(parcelId: string, kg: number, byId: string) {
  if (!(kg > 0 && kg <= 500)) throw new CargoError('Жин 0–500 кг байна');
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (!['AT_UB', 'HOLD'].includes(p.status) || p.cargoFee != null) throw new CargoError('Жинлэх боломжгүй (УБ агуулахад ирээгүй эсвэл аль хэдийн тооцоологдсон)');
  const cfg = await getCargoConfig();
  if (cfg.ratePerKg <= 0) throw new CargoError('Каргоны ₮/кг тариф тохируулаагүй байна');
  const fee = cargoFeeFor(kg, cfg);
  const ok = await charge(p.shopId, fee, `Карго ${p.code}: ${kg} кг × ${cfg.ratePerKg.toLocaleString('en-US')}₮`, p.id, byId);
  if (!ok) {
    return setStatus(p.id, 'HOLD', byId, `Карго ${fee.toLocaleString('en-US')}₮ — үлдэгдэл хүрэлцээгүй`, { weightKg: kg, holdReason: `Карго ${fee.toLocaleString('en-US')}₮ суутгах үлдэгдэл хүрэлцэхгүй` });
  }
  return setStatus(p.id, 'AT_UB', byId, `Жин ${kg} кг · карго ${fee.toLocaleString('en-US')}₮ суутгасан`, { weightKg: kg, cargoFee: fee, holdReason: null });
}

/** Админ: агуулахаас гаргах — УБ бол жолоочид (захиалга "ready"), аймаг бол унаанд (захиалга "delivering") */
export async function dispatchParcel(parcelId: string, byId: string) {
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (p.cargoFee == null) throw new CargoError('Эхлээд жинлэж, каргоны төлбөрийг суутгана уу');
  if (!['AT_UB', 'HOLD'].includes(p.status)) throw new CargoError('Агуулахад байгаа ачааг л гаргана');
  const order = await prisma.order.findUnique({ where: { id: p.orderId }, select: { id: true, status: true, statusHistory: true } });
  if (!order || order.status === 'cancelled') throw new CargoError('Захиалга цуцлагдсан байна');
  const cfg = await getCargoConfig();
  const aimag = p.zone === 'AIMAG';
  const fee = aimag ? cfg.aimagHandoffFee : cfg.lastMileFeeUB;
  if (p.lastMileFee == null) {
    const ok = await charge(p.shopId, fee, `${aimag ? 'Аймгийн унаанд хүлээлгэх' : 'УБ жолоочийн хүргэлт'} ${p.code}`, p.id, byId);
    if (!ok) {
      return setStatus(p.id, 'HOLD', byId, `Хүргэлт ${fee.toLocaleString('en-US')}₮ — үлдэгдэл хүрэлцээгүй`, { holdReason: `Хүргэлтийн ${fee.toLocaleString('en-US')}₮ суутгах үлдэгдэл хүрэлцэхгүй` });
    }
    await prisma.cargoParcel.update({ where: { id: p.id }, data: { lastMileFee: fee } });
  }
  const history = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  const nextOrderStatus = aimag ? 'delivering' : 'ready';
  await prisma.order.update({
    where: { id: order.id },
    data: {
      status: nextOrderStatus,
      statusHistory: [...history, { status: nextOrderStatus, timestamp: new Date().toISOString(), note: aimag ? 'eseller агуулахаас аймгийн унаанд хүлээлгэсэн' : 'eseller агуулахаас жолоочид бэлэн' }] as Prisma.InputJsonValue[],
    },
  });
  return setStatus(p.id, aimag ? 'HANDED_AIMAG' : 'OUT_FOR_DELIVERY', byId, aimag ? 'Аймгийн унаанд хүлээлгэсэн' : 'Жолоочид бэлэн', { holdReason: null });
}

/** Цэнэглэлт баталгаажсаны дараа хүлээгдэж буй ачааг автоматаар дахин оролдоно */
export async function retryHolds(shopId: string, byId: string): Promise<number> {
  const holds = await prisma.cargoParcel.findMany({ where: { shopId, status: 'HOLD' }, orderBy: { createdAt: 'asc' } });
  let released = 0;
  for (const p of holds) {
    try {
      if (p.cargoFee == null && p.weightKg) {
        const r = await weighParcel(p.id, p.weightKg, byId);
        if (r.status !== 'HOLD') released++;
        else break; // үлдэгдэл дууссан
      } else if (p.cargoFee != null) {
        const r = await dispatchParcel(p.id, byId);
        if (r.status !== 'HOLD') released++;
        else break;
      }
    } catch (e) {
      console.error('[cargo] retry hold', p.id, e);
    }
  }
  return released;
}

/** Захиалгын төлөв өөрчлөгдөхөд ачааг дагуулна */
export async function syncParcelWithOrder(orderId: string, orderStatus: string, byId: string | null) {
  const p = await prisma.cargoParcel.findUnique({ where: { orderId } });
  if (!p) return;
  if (orderStatus === 'delivered' && p.status !== 'DELIVERED') await setStatus(p.id, 'DELIVERED', byId, 'Хүргэгдсэн');
  if (orderStatus === 'cancelled' && !['DELIVERED', 'CANCELLED'].includes(p.status)) await setStatus(p.id, 'CANCELLED', byId, 'Захиалга цуцлагдсан');
}

/** Ачаа агуулахаас гараагүй бол дэлгүүр захиалгыг "бэлэн / хүргэлтэд" болгож болохгүй */
export async function parcelBlocksShopStatus(orderId: string, nextStatus: string): Promise<string | null> {
  if (!['ready', 'delivering', 'delivered'].includes(nextStatus)) return null;
  const p = await prisma.cargoParcel.findUnique({ where: { orderId }, select: { status: true } });
  if (!p) return null;
  if (['OUT_FOR_DELIVERY', 'HANDED_AIMAG', 'DELIVERED', 'CANCELLED'].includes(p.status)) return null;
  return `Энэ захиалга карго-гоор ирж байна (${CARGO_LABEL[p.status as CargoStatus] || p.status}). eseller агуулахаас гарсны дараа хүргэлтэд шилжинэ.`;
}

// ── Админы засвар (бүгд түүхэнд бичигдэнэ) ─────────────

/** Жинг засах — суутгасан дүнгийн зөрүүг нэмж суутгах эсвэл буцаана */
export async function reweighParcel(parcelId: string, kg: number, byId: string, reason: string) {
  if (!(kg > 0 && kg <= 500)) throw new CargoError('Жин 0–500 кг байна');
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (p.cargoFee == null) throw new CargoError('Жинлээгүй ачаа — "Жинлэх" ашиглана уу');
  const cfg = await getCargoConfig();
  const fee = cargoFeeFor(kg, cfg);
  const diff = fee - p.cargoFee;
  if (diff > 0) {
    const ok = await charge(p.shopId, diff, `Карго ${p.code} жин засвар: +${diff.toLocaleString('en-US')}₮ (${reason})`, p.id, byId);
    if (!ok) throw new CargoError(`Дэлгүүрийн үлдэгдэл ${diff.toLocaleString('en-US')}₮ нэмж суутгахад хүрэлцэхгүй`);
  } else if (diff < 0) {
    await credit(p.shopId, -diff, 'refund', `Карго ${p.code} жин засвар: буцаалт (${reason})`, byId, { parcelId: p.id });
  }
  return prisma.cargoParcel.update({
    where: { id: p.id },
    data: { weightKg: kg, cargoFee: fee, events: { push: event(p.status, byId, `Жин засвар ${p.weightKg ?? '?'} → ${kg} кг (${reason})`) } },
  });
}

/** Ачааг цуцлах — сонговол суутгасан карго, хүргэлтийн төлбөрийг дэлгүүрт буцаана */
export async function cancelParcel(parcelId: string, byId: string, reason: string, refund: boolean) {
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (['DELIVERED', 'CANCELLED'].includes(p.status)) throw new CargoError('Хүргэгдсэн эсвэл цуцлагдсан ачаа');
  const paid = (p.cargoFee ?? 0) + (p.lastMileFee ?? 0);
  if (refund && paid > 0) await credit(p.shopId, paid, 'refund', `Ачаа ${p.code} цуцлагдсан — буцаалт (${reason})`, byId, { parcelId: p.id });
  return setStatus(p.id, 'CANCELLED', byId, `Админ цуцалсан: ${reason}${refund && paid ? ` · ${paid.toLocaleString('en-US')}₮ буцаасан` : ''}`, { holdReason: null });
}

/** Буруу дарсан төлвийг засах (мөнгөний хөдөлгөөнгүй алхмуудын хооронд) */
export const OVERRIDABLE: CargoStatus[] = ['AWAITING_ORDER', 'ORDERED', 'RECEIVED_CN', 'IN_TRANSIT', 'AT_UB'];
export async function overrideStatus(parcelId: string, status: CargoStatus, byId: string, reason: string) {
  if (!OVERRIDABLE.includes(status)) throw new CargoError('Энэ төлөвт гараар шилжүүлэхгүй — зохих товчийг ашиглана уу');
  const p = await prisma.cargoParcel.findUnique({ where: { id: parcelId } });
  if (!p) throw new CargoError('Ачаа олдсонгүй', 404);
  if (!OVERRIDABLE.includes(p.status as CargoStatus) && p.status !== 'HOLD') throw new CargoError('Агуулахаас гарсан, хүргэгдсэн эсвэл цуцлагдсан ачааг засахгүй');
  if (p.cargoFee != null && status !== 'AT_UB') throw new CargoError('Каргоны төлбөр суутгагдсан ачааг өмнөх алхам руу буцаахгүй — цуцалж буцаалт хийнэ үү');
  const data: Prisma.CargoParcelUpdateInput = ['AWAITING_ORDER', 'ORDERED'].includes(status) ? { shipmentId: null } : {};
  return setStatus(p.id, status, byId, `Админ засвар (${p.status} → ${status}): ${reason}`, { ...data, holdReason: null });
}

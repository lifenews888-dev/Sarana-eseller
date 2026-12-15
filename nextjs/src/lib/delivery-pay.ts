// Жолоочийн хүргэлтийн хөлс — хүргэлтийн төлбөр жолоочид, платформ хувиар шимтгэл авна (UBCab загвар).
//   QPay (дундын данс) захиалга: хүргэгдэхэд жолоочийн хэтэвчийн «хүлээгдэж буй»-д, дундын данс шилжихэд «үлдэгдэл»-д орно.
//   Дэлгүүрт шууд төлсөн захиалга: хүргэлтийн мөнгө дэлгүүрт байгаа тул дэлгүүр барааг жолоочид өгөхдөө хүргэлтийн мөнгийг өгнө,
//   платформын шимтгэл жолоочийн хэтэвчнээс суутгагдана (хасах үлдэгдэл = платформд өгөх өр).
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { getOrCreateWallet } from '@/lib/wallet-escrow';

export const DEFAULT_DELIVERY_COMMISSION_PCT = 10;
export const DELIVERY_COMMISSION_MAX = 50;
/** Өр энэ дүнгээс давбал шинэ захиалга авахгүй (≈ 50 хүргэлтийн шимтгэл) */
export const DRIVER_DEBT_LIMIT = 30_000;

let cache: { pct: number; at: number } | null = null;

export function clampDeliveryPct(v: unknown): number | null {
  const n = Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.min(DELIVERY_COMMISSION_MAX, Math.max(0, n)) * 100) / 100;
}

export async function getDeliveryCommissionPct(): Promise<number> {
  if (cache && Date.now() - cache.at < 60_000) return cache.pct;
  const row = await prisma.systemSettings.findFirst({ where: { key: 'main' }, select: { deliveryCommission: true } }).catch(() => null);
  const pct = clampDeliveryPct(row?.deliveryCommission) ?? DEFAULT_DELIVERY_COMMISSION_PCT;
  cache = { pct, at: Date.now() };
  return pct;
}

export async function setDeliveryCommissionPct(pct: number): Promise<number> {
  const v = clampDeliveryPct(pct);
  if (v === null) throw new Error('Хувь буруу');
  await prisma.systemSettings.upsert({ where: { key: 'main' }, update: { deliveryCommission: v }, create: { key: 'main', deliveryCommission: v } });
  cache = { pct: v, at: Date.now() };
  return v;
}

export function deliveryCommissionOf(fee: number, pct: number): number {
  return Math.round((Number(fee) || 0) * pct / 100);
}

function entry(e: Record<string, unknown>): Prisma.InputJsonValue {
  return { ...e, createdAt: new Date().toISOString() } as Prisma.InputJsonValue;
}

/** Жолоочийн хэтэвчийн үлдэгдэл (хасах бол өр) */
export async function driverBalance(userId: string): Promise<number> {
  const w = await prisma.wallet.findUnique({ where: { userId }, select: { balance: true } });
  return Math.round(w?.balance || 0);
}

/**
 * Жолооч хүргэснийг бүртгэнэ (нэг удаа). escrow=true бол дундын данснаас төлөгдөнө (pending),
 * үгүй бол дэлгүүр бэлнээр өгсөн гэж үзэж шимтгэлийг хэтэвчнээс суутгана.
 */
export async function recordDriverDelivery(orderId: string, driverId: string, escrow: boolean): Promise<void> {
  const order = await prisma.order.findUnique({ where: { id: orderId }, select: { id: true, orderNumber: true, deliveryFee: true, driverFee: true } });
  const fee = Math.round(order?.deliveryFee || 0);
  if (!order || fee <= 0 || order.driverFee) return;
  const pct = await getDeliveryCommissionPct();
  const commission = deliveryCommissionOf(fee, pct);
  const via = escrow ? 'escrow' : 'shop_cash';
  const set = await prisma.order.updateMany({
    where: { id: orderId, OR: [{ driverFee: null }, { driverFee: { isSet: false } }] },
    data: { driverFee: fee, driverCommission: commission, driverPayVia: via },
  });
  if (set.count === 0) return;
  const label = order.orderNumber || orderId.slice(-6).toUpperCase();
  await getOrCreateWallet(driverId);
  if (escrow) {
    await prisma.wallet.update({
      where: { userId: driverId },
      data: {
        pending: { increment: fee - commission },
        history: { push: entry({ type: 'DELIVERY_PENDING', amount: fee - commission, orderId, description: `Хүргэлт #${label} — ${fee.toLocaleString()}₮ − ${pct}% шимтгэл, худалдан авагч хүлээн авмагц орно`, status: 'PENDING' }) },
      },
    });
  } else {
    await prisma.wallet.update({
      where: { userId: driverId },
      data: {
        balance: { decrement: commission },
        history: { push: entry({ type: 'DELIVERY_COMMISSION', amount: -commission, orderId, description: `Хүргэлт #${label} — хүргэлтийн ${fee.toLocaleString()}₮-ийг дэлгүүрээс авсан, платформын ${pct}% шимтгэл суутгав`, status: 'COMPLETED' }) },
      },
    });
  }
}

/** Дундын данс дэлгүүрт шилжихэд: жолоочийн хүлээгдэж буй хөлсийг үлдэгдэлд шилжүүлнэ */
export async function releaseDriverPay(orderId: string): Promise<void> {
  const o = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, driverId: true, driverFee: true, driverCommission: true, driverPayVia: true } });
  if (!o?.driverId || !o.driverFee || o.driverPayVia !== 'escrow') return;
  const net = o.driverFee - (o.driverCommission || 0);
  const moved = await prisma.order.updateMany({ where: { id: orderId, driverPayVia: 'escrow' }, data: { driverPayVia: 'escrow_paid' } });
  if (moved.count === 0) return;
  const w = await prisma.wallet.findUnique({ where: { userId: o.driverId }, select: { pending: true } });
  await prisma.wallet.update({
    where: { userId: o.driverId },
    data: {
      balance: { increment: net },
      pending: { decrement: Math.min(net, Math.max(0, w?.pending || 0)) },
      history: { push: entry({ type: 'DELIVERY_PAID', amount: net, orderId, description: `Хүргэлт #${o.orderNumber || orderId.slice(-6)} — хөлс хэтэвчид орлоо`, status: 'COMPLETED' }) },
    },
  });
}

/** Захиалга буцаагдвал (худалдан авагчид бүх мөнгө буцна) жолоочийн хүлээгдэж буй хөлсийг цуцална */
export async function voidDriverPay(orderId: string): Promise<void> {
  const o = await prisma.order.findUnique({ where: { id: orderId }, select: { orderNumber: true, driverId: true, driverFee: true, driverCommission: true, driverPayVia: true } });
  if (!o?.driverId || !o.driverFee || o.driverPayVia !== 'escrow') return;
  const net = o.driverFee - (o.driverCommission || 0);
  const moved = await prisma.order.updateMany({ where: { id: orderId, driverPayVia: 'escrow' }, data: { driverPayVia: 'escrow_void' } });
  if (moved.count === 0) return;
  const w = await prisma.wallet.findUnique({ where: { userId: o.driverId }, select: { pending: true } });
  await prisma.wallet.update({
    where: { userId: o.driverId },
    data: {
      pending: { decrement: Math.min(net, Math.max(0, w?.pending || 0)) },
      history: { push: entry({ type: 'DELIVERY_VOID', amount: -net, orderId, description: `Хүргэлт #${o.orderNumber || orderId.slice(-6)} — захиалга буцаагдсан тул хөлс цуцлагдлаа`, status: 'COMPLETED' }) },
    },
  });
}

/** Дэлгүүрт очих хүргэлтийн хэсэг — платформын жолооч хүргэсэн бол дэлгүүрийн цэвэр дүнгээс хасна */
export function shopDeliveryShare(o: { total: number | null; sellerAmount?: number | null; deliveryFee?: number | null }): number {
  const fee = Math.round(o.deliveryFee || 0);
  if (fee <= 0 || !o.total) return 0;
  const ratio = o.sellerAmount && o.sellerAmount > 0 ? o.sellerAmount / o.total : 1;
  return Math.round(fee * ratio);
}

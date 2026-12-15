// Хүргэлтийн код — захиалгын давтагдашгүй trackingCode-ийн сүүлийн 4 тэмдэгт.
// Зөвхөн худалдан авагчид харагдана (имэйл, захиалгын хуудас, жолооч авахад ирэх мэдэгдэл).
// Жолооч хүргэхдээ худалдан авагчаас асууж оруулна — хүргээгүй захиалгыг «хүргэсэн» болгож мөнгө авах боломжгүй.
import { prisma } from '@/lib/prisma';

export const DELIVERY_CODE_LEN = 4;
const MAX_FAILS = 5;
const LOCK_MS = 30 * 60_000;

export function deliveryCodeOf(trackingCode?: string | null): string | null {
  const t = (trackingCode || '').trim().toUpperCase();
  return t.length >= DELIVERY_CODE_LEN ? t.slice(-DELIVERY_CODE_LEN) : null;
}

export type CodeCheck = { ok: true } | { ok: false; error: string; status: number };

/** Жолоочийн оруулсан кодыг шалгана. 5 удаа буруу бол 30 минут түгжинэ. */
export async function checkDeliveryCode(order: { id: string; trackingCode: string | null; deliveryCodeFails?: number | null; deliveryCodeLockedUntil?: Date | null }, input: unknown): Promise<CodeCheck> {
  const expected = deliveryCodeOf(order.trackingCode);
  if (!expected) return { ok: true }; // кодгүй хуучин захиалга
  if (order.deliveryCodeLockedUntil && order.deliveryCodeLockedUntil > new Date()) {
    const min = Math.ceil((order.deliveryCodeLockedUntil.getTime() - Date.now()) / 60_000);
    return { ok: false, status: 429, error: `Код олон удаа буруу орсон тул ${min} минут түгжигдлээ. Худалдан авагчаас кодоо дахин асууна уу.` };
  }
  const got = typeof input === 'string' ? input.replace(/\s+/g, '').toUpperCase() : '';
  if (!got) return { ok: false, status: 400, error: 'Худалдан авагчийн хүргэлтийн кодыг (4 тэмдэгт) оруулна уу' };
  if (got === expected) {
    await prisma.order.update({ where: { id: order.id }, data: { deliveryCodeFails: 0, deliveryCodeLockedUntil: null } }).catch(() => null);
    return { ok: true };
  }
  const fails = (order.deliveryCodeFails || 0) + 1;
  const lock = fails >= MAX_FAILS;
  await prisma.order.update({ where: { id: order.id }, data: { deliveryCodeFails: lock ? 0 : fails, deliveryCodeLockedUntil: lock ? new Date(Date.now() + LOCK_MS) : null } }).catch(() => null);
  return { ok: false, status: 400, error: lock ? 'Код 5 удаа буруу — 30 минут түгжигдлээ' : `Код буруу байна (${MAX_FAILS - fails} оролдлого үлдлээ)` };
}

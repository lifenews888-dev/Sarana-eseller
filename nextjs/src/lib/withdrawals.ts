// Хэтэвчнээс мөнгө татах — нэг эх сурвалж (вэб, апп, дэлгүүр, жолооч бүгд үүгээр).
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { notifyUser } from '@/lib/notify';

export const MIN_WITHDRAWAL = 10_000;

function entry(e: Record<string, unknown>): Prisma.InputJsonValue {
  return { ...e, createdAt: new Date().toISOString() } as Prisma.InputJsonValue;
}

export type WithdrawInput = { amount: unknown; bankName: unknown; accountNumber: unknown; accountHolder?: unknown };

export async function requestWithdrawal(user: { id: string; role?: string }, input: WithdrawInput): Promise<{ ok: true; id: string; balance: number } | { ok: false; error: string; status: number }> {
  const amount = Number(input.amount);
  if (!Number.isInteger(amount) || amount < MIN_WITHDRAWAL) return { ok: false, status: 400, error: `Хамгийн бага ${MIN_WITHDRAWAL.toLocaleString()}₮ татна` };
  const bankName = typeof input.bankName === 'string' ? input.bankName.trim().slice(0, 60) : '';
  const accountNumber = typeof input.accountNumber === 'string' ? input.accountNumber.replace(/\s+/g, '').slice(0, 30) : '';
  if (!bankName || !/^\d{6,20}$/.test(accountNumber)) return { ok: false, status: 400, error: 'Банк, дансны дугаараа зөв оруулна уу' };
  const u = await prisma.user.findUnique({ where: { id: user.id }, select: { name: true, role: true } });
  const accountHolder = (typeof input.accountHolder === 'string' && input.accountHolder.trim() ? input.accountHolder.trim() : u?.name || '').slice(0, 80);
  if (accountHolder.length < 2) return { ok: false, status: 400, error: 'Данс эзэмшигчийн нэрийг оруулна уу' };
  const open = await prisma.withdrawalRequest.count({ where: { userId: user.id, status: 'pending' } });
  if (open >= 3) return { ok: false, status: 409, error: 'Шийдэгдээгүй 3 хүсэлт байна — шилжүүлэгдсэний дараа дахин хүсэлт гаргана уу' };

  // Үлдэгдэл хүрэлцэх үед л хасна — зэрэг илгээсэн хүсэлт давхар гаргахгүй
  const debited = await prisma.wallet.updateMany({ where: { userId: user.id, balance: { gte: amount } }, data: { balance: { decrement: amount } } });
  if (debited.count === 0) return { ok: false, status: 400, error: 'Үлдэгдэл хүрэлцэхгүй' };
  const req = await prisma.withdrawalRequest.create({ data: { userId: user.id, role: u?.role || user.role || null, amount, bankName, accountNumber, accountHolder } });
  const w = await prisma.wallet.update({
    where: { userId: user.id },
    data: { history: { push: entry({ type: 'PAYOUT', amount: -amount, reference: req.id, description: `${bankName} ${accountNumber} руу татах хүсэлт`, status: 'PENDING' }) } },
  });
  return { ok: true, id: req.id, balance: Math.round(w.balance) };
}

/** Админ: банкаар шилжүүлсэн (paid) эсвэл татгалзсан (rejected → мөнгө хэтэвчид буцна) */
export async function processWithdrawal(id: string, adminId: string, action: 'paid' | 'rejected', note?: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await prisma.withdrawalRequest.findUnique({ where: { id } });
  if (!r) return { ok: false, error: 'Хүсэлт олдсонгүй' };
  const moved = await prisma.withdrawalRequest.updateMany({ where: { id, status: 'pending' }, data: { status: action, note: note || null, processedBy: adminId, processedAt: new Date() } });
  if (moved.count === 0) return { ok: false, error: 'Хүсэлт аль хэдийн шийдэгдсэн' };
  if (action === 'rejected') {
    await prisma.wallet.update({
      where: { userId: r.userId },
      data: { balance: { increment: r.amount }, history: { push: entry({ type: 'PAYOUT_REJECTED', amount: r.amount, reference: r.id, description: `Татах хүсэлт буцаагдсан${note ? `: ${note}` : ''} — мөнгө хэтэвчид буцлаа`, status: 'COMPLETED' }) } },
    });
  } else {
    await prisma.wallet.update({
      where: { userId: r.userId },
      data: { history: { push: entry({ type: 'PAYOUT_PAID', amount: 0, reference: r.id, description: `${r.amount.toLocaleString()}₮ ${r.bankName} ${r.accountNumber} руу шилжүүлэгдлээ`, status: 'COMPLETED' }) } },
    });
  }
  await prisma.adminLog.create({ data: { adminId, action: `withdrawal.${action}`, after: { id, amount: r.amount, userId: r.userId }, note: note || null } }).catch(() => null);
  await notifyUser(r.userId, action === 'paid'
    ? { type: 'wallet', title: '💸 Мөнгө шилжүүлэгдлээ', body: `${r.amount.toLocaleString()}₮ ${r.bankName} ${r.accountNumber} руу шилжлээ`, data: { screen: 'wallet' } }
    : { type: 'wallet', title: 'Татах хүсэлт буцаагдлаа', body: `${r.amount.toLocaleString()}₮ хэтэвчид буцлаа${note ? ` — ${note}` : ''}`, data: { screen: 'wallet' } },
  ).catch(() => null);
  return { ok: true };
}

/** Жолоочийн шимтгэлийн өр барагдуулсныг админ бүртгэнэ (жолооч eseller-ийн данс руу шилжүүлсэн) */
export async function recordDebtPayment(userId: string, adminId: string, amount: number, note?: string): Promise<{ ok: true; balance: number } | { ok: false; error: string }> {
  if (!Number.isInteger(amount) || amount <= 0) return { ok: false, error: 'Дүн буруу' };
  const w = await prisma.wallet.upsert({ where: { userId }, create: { userId, balance: 0, pending: 0, escrowHold: 0, history: [] }, update: {} });
  if (w.balance >= 0) return { ok: false, error: 'Энэ жолоочид өр байхгүй' };
  if (amount > Math.round(-w.balance)) return { ok: false, error: `Өр ${Math.round(-w.balance).toLocaleString()}₮ — түүнээс их дүн бүртгэхгүй` };
  const u = await prisma.wallet.update({
    where: { userId },
    data: { balance: { increment: amount }, history: { push: entry({ type: 'DEBT_PAYMENT', amount, description: `Шимтгэлийн өр барагдуулсан${note ? ` (${note})` : ''}`, status: 'COMPLETED' }) } },
  });
  await prisma.adminLog.create({ data: { adminId, action: 'driver.debt_payment', after: { userId, amount, balance: u.balance }, note: note || null } }).catch(() => null);
  await notifyUser(userId, { type: 'wallet', title: 'Өр барагдуулалт бүртгэгдлээ', body: `${amount.toLocaleString()}₮ — үлдэгдэл ${Math.round(u.balance).toLocaleString()}₮`, data: { screen: 'wallet' } }).catch(() => null);
  return { ok: true, balance: Math.round(u.balance) };
}

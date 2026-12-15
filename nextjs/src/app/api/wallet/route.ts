import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, json, errorJson } from '@/lib/api-auth';
import { requestWithdrawal } from '@/lib/withdrawals';

// GET /api/wallet — get wallet balance
export async function GET(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;

  let wallet = await prisma.wallet.findUnique({ where: { userId: user.id } });
  if (!wallet) {
    wallet = await prisma.wallet.create({ data: { userId: user.id, balance: 0, pending: 0 } });
  }

  const withdrawals = await prisma.withdrawalRequest.findMany({ where: { userId: user.id }, orderBy: { createdAt: 'desc' }, take: 20 });
  return json({
    balance: wallet.balance, pending: wallet.pending, history: wallet.history || [],
    withdrawals: withdrawals.map((w) => ({ id: w.id, amount: w.amount, bankName: w.bankName, accountNumber: w.accountNumber, status: w.status, note: w.note, createdAt: w.createdAt, processedAt: w.processedAt })),
  });
}

// POST /api/wallet — хуучин замаар ирсэн татах хүсэлт (нэг эх сурвалж: lib/withdrawals)
export async function POST(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => ({}));
  const r = await requestWithdrawal(user, { amount: body?.amount, bankName: body?.bank ?? body?.bankName, accountNumber: body?.account ?? body?.accountNumber, accountHolder: body?.accountHolder });
  if (!r.ok) return errorJson(r.error, r.status);
  return json({ id: r.id, newBalance: r.balance, message: 'Хүсэлт илгээгдлээ. Админ шалгаж банкаар шилжүүлмэгц мэдэгдэл ирнэ.' });
}

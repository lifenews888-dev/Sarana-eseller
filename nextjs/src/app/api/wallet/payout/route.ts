import { NextRequest } from 'next/server';
import { requireAuth, json, errorJson } from '@/lib/api-auth';
import { requestWithdrawal } from '@/lib/withdrawals';

// POST /api/wallet/payout { amount, bankName, bankAccount|accountNumber, accountHolder? } — банк руу татах хүсэлт (админ шилжүүлнэ)
export async function POST(req: NextRequest) {
  const user = requireAuth(req);
  if (user instanceof Response) return user;
  const body = await req.json().catch(() => ({}));
  const r = await requestWithdrawal(user, { amount: body?.amount, bankName: body?.bankName, accountNumber: body?.accountNumber ?? body?.bankAccount, accountHolder: body?.accountHolder });
  if (!r.ok) return errorJson(r.error, r.status);
  return json({ id: r.id, newBalance: r.balance, message: 'Хүсэлт илгээгдлээ. Админ шалгаж банкаар шилжүүлмэгц мэдэгдэл ирнэ.' });
}

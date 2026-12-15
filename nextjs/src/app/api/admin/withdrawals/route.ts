import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { processWithdrawal } from '@/lib/withdrawals';

// GET /api/admin/withdrawals?status=pending|paid|rejected — хэтэвчнээс мөнгө татах хүсэлтүүд
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const status = req.nextUrl.searchParams.get('status') || 'pending';
  const [rows, counts] = await Promise.all([
    prisma.withdrawalRequest.findMany({ where: { status }, orderBy: { createdAt: status === 'pending' ? 'asc' : 'desc' }, take: 100 }),
    Promise.all(['pending', 'paid', 'rejected'].map((s) => prisma.withdrawalRequest.count({ where: { status: s } }))),
  ]);
  const userIds = [...new Set(rows.map((r) => r.userId))];
  const [users, drivers, shops] = await Promise.all([
    prisma.user.findMany({ where: { id: { in: userIds } }, select: { id: true, name: true, phone: true, email: true, role: true } }),
    prisma.driverProfile.findMany({ where: { userId: { in: userIds } }, select: { userId: true, legalName: true } }),
    prisma.shop.findMany({ where: { userId: { in: userIds } }, select: { userId: true, name: true, paymentInfo: true } }),
  ]);
  const um = new Map(users.map((u) => [u.id, u]));
  const dm = new Map(drivers.map((d) => [d.userId, d.legalName]));
  const sm = new Map(shops.map((s) => [s.userId, s]));
  return json({
    counts: { pending: counts[0], paid: counts[1], rejected: counts[2] },
    rows: rows.map((r) => {
      const u = um.get(r.userId);
      const shop = sm.get(r.userId);
      // Данс эзэмшигчийн нэрийг баталгаажсан нэртэй тулгах (жолоочийн регистрийн нэр / дэлгүүрийн бүртгэлтэй данс эзэмшигч)
      const knownName = dm.get(r.userId) || shop?.paymentInfo?.accountHolder || null;
      return { ...r, user: u ? { name: u.name, phone: u.phone, email: u.email, role: u.role } : null, shopName: shop?.name || null, knownName };
    }),
  });
}

// POST { id, action: paid|rejected, note? }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => ({}));
  const action = body?.action === 'paid' ? 'paid' : body?.action === 'rejected' ? 'rejected' : null;
  if (!action || typeof body?.id !== 'string') return errorJson('Буруу хүсэлт');
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) : '';
  if (action === 'rejected' && !note) return errorJson('Татгалзах шалтгаанаа бичнэ үү');
  const r = await processWithdrawal(body.id, auth.id, action, note || undefined);
  if (!r.ok) return errorJson(r.error, 409);
  return json({ status: action });
}

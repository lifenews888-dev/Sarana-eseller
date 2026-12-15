import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { notifyUser } from '@/lib/notify';
import { VEHICLE_TYPES } from '@/lib/driver-kyc';
import { recordDebtPayment } from '@/lib/withdrawals';

const STATUSES = ['pending', 'approved', 'rejected', 'suspended'] as const;
type S = (typeof STATUSES)[number];

// GET /api/admin/drivers?status=pending|approved|rejected|suspended|none
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const status = req.nextUrl.searchParams.get('status') || 'pending';

  const [counts, noneUsers] = await Promise.all([
    Promise.all(STATUSES.map((s) => prisma.driverProfile.count({ where: { status: s } }))),
    prisma.user.findMany({ where: { role: { in: ['delivery', 'driver'] } }, select: { id: true } }),
  ]);
  const withProfile = new Set((await prisma.driverProfile.findMany({ where: { userId: { in: noneUsers.map((u) => u.id) } }, select: { userId: true } })).map((p) => p.userId));
  const noneIds = noneUsers.map((u) => u.id).filter((id) => !withProfile.has(id));
  const countMap = { ...Object.fromEntries(STATUSES.map((s, i) => [s, counts[i]])), none: noneIds.length };

  if (status === 'none') {
    const users = await prisma.user.findMany({ where: { id: { in: noneIds } }, select: { id: true, name: true, phone: true, phoneVerifiedAt: true, email: true, createdAt: true }, orderBy: { createdAt: 'desc' }, take: 100 });
    return json({
      counts: countMap,
      rows: users.map((u) => ({ id: null, userId: u.id, name: u.name, phone: u.phone, phoneVerified: !!u.phoneVerifiedAt, email: u.email, status: 'none', createdAt: u.createdAt })),
    });
  }
  if (!(STATUSES as readonly string[]).includes(status)) return errorJson('Буруу төлөв');

  const profiles = await prisma.driverProfile.findMany({ where: { status }, orderBy: { submittedAt: status === 'pending' ? 'asc' : 'desc' }, take: 100 });
  const users = await prisma.user.findMany({ where: { id: { in: profiles.map((p) => p.userId) } }, select: { id: true, name: true, phone: true, phoneVerifiedAt: true, email: true, role: true } });
  const um = new Map(users.map((u) => [u.id, u]));
  const delivered = await Promise.all(profiles.map((p) => prisma.order.count({ where: { driverId: p.userId, status: 'delivered' } }).catch(() => 0)));
  const wallets = new Map((await prisma.wallet.findMany({ where: { userId: { in: profiles.map((p) => p.userId) } }, select: { userId: true, balance: true, pending: true } })).map((w) => [w.userId, w]));
  return json({
    counts: countMap,
    rows: profiles.map((p, i) => {
      const u = um.get(p.userId);
      return {
        id: p.id, userId: p.userId, name: u?.name || '', phone: u?.phone || null, phoneVerified: !!u?.phoneVerifiedAt, email: u?.email || null, role: u?.role || null,
        legalName: p.legalName, registerNumber: p.registerNumber, licenseNumber: p.licenseNumber || null,
        vehicle: VEHICLE_TYPES[p.vehicleType] || p.vehicleType, plateNumber: p.plateNumber, area: p.area,
        status: p.status, note: p.note, submittedAt: p.submittedAt, reviewedAt: p.reviewedAt, delivered: delivered[i],
        balance: Math.round(wallets.get(p.userId)?.balance || 0), pending: Math.round(wallets.get(p.userId)?.pending || 0),
      };
    }),
  });
}

// POST { id, action: approve|reject|suspend, note? }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const body = await req.json().catch(() => ({}));
  const action = String(body?.action || '');
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) : '';
  // Жолооч шимтгэлийн өрөө eseller-ийн данс руу шилжүүлсэн — админ бүртгэнэ
  if (action === 'debt_payment') {
    const prof = typeof body?.id === 'string' ? await prisma.driverProfile.findUnique({ where: { id: body.id }, select: { userId: true } }).catch(() => null) : null;
    if (!prof) return errorJson('Жолооч олдсонгүй', 404);
    const r = await recordDebtPayment(prof.userId, auth.id, Number(body?.amount), note || undefined);
    if (!r.ok) return errorJson(r.error);
    return json({ balance: r.balance });
  }
  const p = typeof body?.id === 'string' ? await prisma.driverProfile.findUnique({ where: { id: body.id } }).catch(() => null) : null;
  if (!p) return errorJson('Өргөдөл олдсонгүй', 404);

  const next: S | null = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'suspend' ? 'suspended' : null;
  if (!next) return errorJson('Буруу үйлдэл');
  if (next !== 'approved' && !note) return errorJson('Шалтгаанаа бичнэ үү');

  // Эрх цуцлагдсан жолоочийн гарт байсан захиалгыг буцааж «бэлэн» болгоно — өөр жолооч авна
  let released = 0;
  if (next === 'suspended' || (next === 'rejected' && p.status === 'approved')) {
    const r = await prisma.order.updateMany({
      where: { driverId: p.userId, status: { in: ['delivering', 'handed_to_driver'] } },
      data: { driverId: null, status: 'ready', statusHistory: { push: { status: 'ready', at: new Date().toISOString(), by: auth.id, note: 'Жолоочийн эрх зогссон — дахин хуваарилна' } } },
    });
    released = r.count;
  }

  await prisma.driverProfile.update({ where: { id: p.id }, data: { status: next, note: next === 'approved' ? null : note, reviewedBy: auth.id, reviewedAt: new Date() } });
  await prisma.adminLog.create({ data: { adminId: auth.id, action: `driver.${action}`, before: { status: p.status, userId: p.userId }, after: { status: next, released }, note: note || null } }).catch(() => null);
  await notifyUser(p.userId, next === 'approved'
    ? { type: 'system', title: 'Жолоочийн бүртгэл батлагдлаа', body: 'Одоо захиалга авч хүргэж болно', data: { url: '/become-driver' } }
    : { type: 'system', title: next === 'suspended' ? 'Жолоочийн эрх түр зогслоо' : 'Жолоочийн өргөдөл буцаагдлаа', body: note, data: { url: '/become-driver' } },
  ).catch(() => null);
  return json({ status: next, released });
}

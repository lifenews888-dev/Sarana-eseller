import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { notifyUser } from '@/lib/notify';

type Ctx = { params: Promise<{ shopId: string }> };

const STATUSES = new Set(['pending', 'verified', 'rejected']);

// PATCH /api/admin/shops/[shopId]/location — байршил засах, баталгаажуулах/татгалзах (итгэлийн шаардлагын нэг)
export async function PATCH(req: NextRequest, ctx: Ctx) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;

  const { shopId } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const { lat, lng, district, khoroo, locationNote, locationStatus } = body ?? {};
  const before = await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true, userId: true, name: true, locationStatus: true } }).catch(() => null);
  if (!before) return errorJson('Дэлгүүр олдсонгүй', 404);

  const data: Record<string, unknown> = {};
  if (lat !== undefined) data.lat = Number(lat);
  if (lng !== undefined) data.lng = Number(lng);
  if (district !== undefined) data.district = district;
  if (khoroo !== undefined) data.khoroo = khoroo;
  if (locationNote !== undefined) data.locationNote = typeof locationNote === 'string' ? locationNote.slice(0, 300) : null;
  if (locationStatus !== undefined) {
    if (!STATUSES.has(locationStatus)) return errorJson('Буруу төлөв');
    if (locationStatus === 'rejected' && !(typeof locationNote === 'string' && locationNote.trim())) return errorJson('Татгалзах шалтгаанаа бичнэ үү');
    data.locationStatus = locationStatus;
    if (locationStatus === 'verified') data.locationVerifiedAt = new Date();
  }

  const shop = await prisma.shop.update({ where: { id: shopId }, data });
  await prisma.adminLog.create({ data: { adminId: auth.id, action: 'shop.location', before: { shopId, status: before.locationStatus }, after: { status: shop.locationStatus }, note: typeof locationNote === 'string' ? locationNote : null } }).catch(() => null);
  if (locationStatus && locationStatus !== before.locationStatus && before.userId) {
    await notifyUser(before.userId, locationStatus === 'verified'
      ? { type: 'system', title: 'Дэлгүүрийн байршил баталгаажлаа', body: before.name, data: { url: '/dashboard/store/trust' } }
      : { type: 'system', title: 'Дэлгүүрийн байршил татгалзагдлаа', body: String(locationNote || ''), data: { url: '/dashboard/store/settings' } },
    ).catch(() => null);
  }
  return json(shop);
}

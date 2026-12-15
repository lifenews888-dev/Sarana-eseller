import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, getShopForUser, getPreferredShopId } from '@/lib/api-auth';
import { notifyUser } from '@/lib/notify';

// Дэлгүүр техникийн юм тохируулахгүй — зөвхөн "хаанаас оруулах вэ" гэдгээ хэлнэ, админ холбоно.
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const shopId = await getShopForUser(auth.id, getPreferredShopId(req));
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);
  const [requests, integ] = await Promise.all([
    prisma.importRequest.findMany({ where: { shopId }, orderBy: { createdAt: 'desc' }, take: 20 }),
    prisma.storeIntegration.findUnique({ where: { shopId }, select: { feedUrl: true, lastSyncAt: true, syncStatus: true, syncError: true, totalSynced: true } }),
  ]);
  return json({
    requests,
    connected: integ?.feedUrl ? { source: integ.feedUrl, lastSyncAt: integ.lastSyncAt, status: integ.syncStatus, error: integ.syncError ? 'Сүүлийн татахад алдаа гарсан — админд мэдэгдсэн' : null, total: integ.totalSynced } : null,
  });
}

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const shopId = await getShopForUser(auth.id, getPreferredShopId(req));
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);
  const b = await req.json().catch(() => ({}));
  const sourceUrl = typeof b.sourceUrl === 'string' ? b.sourceUrl.trim().slice(0, 500) : '';
  if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(sourceUrl)) return errorJson('Вэбсайт эсвэл хуудасны холбоосоо бүтнээр нь оруулна уу (https://...)');
  const open = await prisma.importRequest.count({ where: { shopId, status: 'pending' } });
  if (open >= 3) return errorJson('Хүлээгдэж буй хүсэлт байна — админ холбохыг хүлээнэ үү', 429);
  const r = await prisma.importRequest.create({ data: { shopId, sourceUrl, note: typeof b.note === 'string' ? b.note.trim().slice(0, 500) || null : null } });
  const admins = await prisma.user.findMany({ where: { role: { in: ['admin', 'superadmin', 'super_admin'] } }, select: { id: true }, take: 10 });
  for (const a of admins) await notifyUser(a.id, { type: 'admin', title: 'Бараа оруулах шинэ хүсэлт', body: sourceUrl, data: { url: '/dashboard/admin/integrations' } }).catch(() => null);
  return json({ request: r });
}

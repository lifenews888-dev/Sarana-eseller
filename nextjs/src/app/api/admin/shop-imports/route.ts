import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { syncShopFeed } from '@/lib/feed-sync';
import { notifyUser } from '@/lib/notify';
import { assertPublicHttpUrl } from '@/lib/safe-url';

// GET — дэлгүүрүүдийн бараа оруулах хүсэлт + холбогдсон feed-үүд
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const [requests, feeds] = await Promise.all([
    prisma.importRequest.findMany({ orderBy: { createdAt: 'desc' }, take: 100 }),
    prisma.storeIntegration.findMany({ where: { feedUrl: { not: null } }, select: { shopId: true, feedUrl: true, feedType: true, feedInterval: true, lastSyncAt: true, syncStatus: true, syncError: true, totalSynced: true, apiKey: true } }),
  ]);
  const shops = await prisma.shop.findMany({ where: { id: { in: [...new Set([...requests.map((r) => r.shopId), ...feeds.map((f) => f.shopId)])] } }, select: { id: true, name: true, phone: true } });
  const sm = new Map(shops.map((s) => [s.id, s]));
  return json({
    requests: requests.map((r) => ({ ...r, shop: sm.get(r.shopId) ?? null })),
    feeds: feeds.map((f) => ({ ...f, shop: sm.get(f.shopId) ?? null })),
  });
}

// POST { action: 'connect', requestId?, shopId, feedUrl, feedType, feedInterval } | { action: 'sync', shopId } | { action: 'disconnect', shopId } | { action: 'reject', requestId, note }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const b = await req.json().catch(() => ({}));
  const shopIdOf = async () => {
    if (typeof b.requestId === 'string') return (await prisma.importRequest.findUnique({ where: { id: b.requestId } }))?.shopId ?? null;
    return typeof b.shopId === 'string' && /^[a-f0-9]{24}$/i.test(b.shopId) ? b.shopId : null;
  };

  if (b.action === 'reject') {
    const r = await prisma.importRequest.findUnique({ where: { id: String(b.requestId || '') } });
    if (!r) return errorJson('Хүсэлт олдсонгүй', 404);
    const note = typeof b.note === 'string' ? b.note.trim().slice(0, 300) : '';
    await prisma.importRequest.update({ where: { id: r.id }, data: { status: 'rejected', adminNote: note || null, handledById: auth.id, handledAt: new Date() } });
    const shop = await prisma.shop.findUnique({ where: { id: r.shopId }, select: { userId: true } });
    if (shop) await notifyUser(shop.userId, { type: 'import', title: 'Бараа оруулах хүсэлт', body: note || 'Энэ эх сурвалжаас автоматаар оруулах боломжгүй байна', data: { url: '/dashboard/store/integrations' } }).catch(() => null);
    return json({ ok: true });
  }

  const shopId = await shopIdOf();
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);

  if (b.action === 'connect') {
    const feedUrl = typeof b.feedUrl === 'string' ? b.feedUrl.trim() : '';
    try { await assertPublicHttpUrl(feedUrl); } catch { return errorJson('Feed хаяг буруу эсвэл хандах боломжгүй'); }
    const feedType = ['xml', 'json', 'csv'].includes(b.feedType) ? b.feedType : 'xml';
    const feedInterval = Math.min(1440, Math.max(30, Math.round(Number(b.feedInterval) || 360)));
    await prisma.storeIntegration.upsert({ where: { shopId }, create: { shopId, feedUrl, feedType, feedInterval }, update: { feedUrl, feedType, feedInterval } });
    let result;
    try { result = await syncShopFeed(shopId); } catch (e) { return errorJson(`Холбосон боловч татахад алдаа: ${e instanceof Error ? e.message : e}`, 502); }
    if (typeof b.requestId === 'string') await prisma.importRequest.update({ where: { id: b.requestId }, data: { status: 'connected', handledById: auth.id, handledAt: new Date(), adminNote: null } }).catch(() => null);
    const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { userId: true } });
    if (shop) await notifyUser(shop.userId, { type: 'import', title: 'Бараа тань автоматаар орж эхэллээ', body: `${result.created} шинэ, ${result.updated} шинэчлэгдсэн. Цаашид тогтмол шинэчлэгдэнэ.`, data: { url: '/dashboard/store/products' } }).catch(() => null);
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'shop.feed.connect', shopId, after: { feedType, feedInterval, ...result } } }).catch(() => null);
    return json(result);
  }
  if (b.action === 'sync') {
    try { return json(await syncShopFeed(shopId)); } catch (e) { return errorJson(e instanceof Error ? e.message : 'Алдаа', 502); }
  }
  if (b.action === 'disconnect') {
    await prisma.storeIntegration.update({ where: { shopId }, data: { feedUrl: null, syncStatus: 'idle' } }).catch(() => null);
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'shop.feed.disconnect', shopId } }).catch(() => null);
    return json({ ok: true });
  }
  return errorJson('Үйлдэл буруу');
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, requireAdminDB } from '@/lib/api-auth';
import { envMeta, integrationConfig } from '@/lib/vercel-env';

// GET /api/admin/system-health — зөвхөн уншина: DB хурд, хэмжээ, гол коллекцийн тоо, индексүүд
const COLLECTIONS = ['users', 'shops', 'products', 'orders', 'feed_items', 'seller_profiles', 'cargo_parcels', 'reviews', 'user_notifications'];

export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;

  const t0 = Date.now();
  await prisma.$runCommandRaw({ ping: 1 });
  const pingMs = Date.now() - t0;

  const db = (await prisma.$runCommandRaw({ dbStats: 1, scale: 1024 * 1024 }).catch(() => null)) as Record<string, unknown> | null;
  const build = (await prisma.$runCommandRaw({ buildInfo: 1 }).catch(() => null)) as Record<string, unknown> | null;

  const collections: Record<string, unknown> = {};
  for (const name of COLLECTIONS) {
    try {
      const count = (await prisma.$runCommandRaw({ count: name })) as { n?: number };
      const idx = (await prisma.$runCommandRaw({ listIndexes: name })) as { cursor?: { firstBatch?: { name: string; key: Record<string, number> }[] } };
      collections[name] = { count: count.n ?? 0, indexes: (idx.cursor?.firstBatch || []).map((i) => Object.keys(i.key).join('+')) };
    } catch (e) {
      collections[name] = { error: e instanceof Error ? e.message.slice(0, 120) : 'error' };
    }
  }

  // Нийтийн барааны жагсаалтын бодит асуулгын хугацаа
  const t1 = Date.now();
  await prisma.product.findMany({ where: { isActive: true }, orderBy: { createdAt: 'desc' }, take: 100, select: { id: true } });
  const productQueryMs = Date.now() - t1;

  // DATABASE_URL хэрхэн үүссэн (Vercel-ийн MongoDB интеграц уу, гараар уу) — утгагүй
  const dbEnv = await envMeta('DATABASE_URL').catch(() => null);
  const integId = dbEnv?.find((e) => e.configurationId)?.configurationId;
  const dbIntegration = integId ? await integrationConfig(integId).catch(() => null) : null;

  return json({
    pingMs, dbEnv, dbIntegration, productQueryMs,
    db: db ? { dataMB: db.dataSize, storageMB: db.storageSize, indexMB: db.indexSize, objects: db.objects, collections: db.collections } : null,
    mongoVersion: build?.version ?? null,
    region: process.env.VERCEL_REGION ?? null,
    // Зөвхөн хост ба өгөгдлийн сангийн нэр — хэрэглэгч/нууц үг хэзээ ч гаргахгүй
    dbHost: (() => { try { const u = new URL((process.env.DATABASE_URL || '').replace(/^mongodb(\+srv)?:/, 'http:')); return { host: u.hostname, database: u.pathname.replace('/', '') || null }; } catch { return null; } })(),
    collections,
  });
}

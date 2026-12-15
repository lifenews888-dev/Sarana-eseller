import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, requireAdminDB } from '@/lib/api-auth';
import { SCHEMA_INDEXES, type DbIndexSpec } from '@/lib/db-indexes.generated';

export const maxDuration = 300;

// Схемд зарлагдаагүй ч хамгийн их ачаалалтай асуулгуудад хэрэгтэй индексүүд
const EXTRA: DbIndexSpec[] = [
  { coll: 'products', key: { isActive: 1, createdAt: -1 } },
  { coll: 'products', key: { shopId: 1, isActive: 1 } },
  { coll: 'products', key: { userId: 1 } },
  { coll: 'products', key: { category: 1, createdAt: -1 } },
  { coll: 'orders', key: { shopId: 1, createdAt: -1 } },
  { coll: 'orders', key: { userId: 1, createdAt: -1 } },
  { coll: 'orders', key: { driverId: 1, status: 1 } },
  { coll: 'orders', key: { status: 1, createdAt: 1 } },
  { coll: 'FeedItem', key: { status: 1, tier: 1, createdAt: -1 } },
  { coll: 'FeedItem', key: { entityId: 1, createdAt: -1 } },
  { coll: 'users', key: { phone: 1 } },
  { coll: 'users', key: { role: 1 } },
];

const sameKey = (a: Record<string, number>, b: Record<string, number>) => JSON.stringify(a) === JSON.stringify(b);
const nameOf = (key: Record<string, number>) => `esl_${Object.entries(key).map(([k, v]) => `${k}_${v}`).join('_')}`.slice(0, 120);

type Existing = { name: string; key: Record<string, number> };
async function existing(coll: string): Promise<Existing[] | null> {
  try {
    const r = (await prisma.$runCommandRaw({ listIndexes: coll })) as { cursor?: { firstBatch?: Existing[] } };
    return r.cursor?.firstBatch ?? [];
  } catch {
    return null; // коллекц үүсээгүй
  }
}

async function plan() {
  const specs = [...SCHEMA_INDEXES, ...EXTRA];
  const seen = new Set<string>();
  const unique = specs.filter((s) => { const k = `${s.coll}:${JSON.stringify(s.key)}`; if (seen.has(k)) return false; seen.add(k); return true; });
  const cache = new Map<string, Existing[] | null>();
  const rows = [];
  for (const s of unique) {
    if (!cache.has(s.coll)) cache.set(s.coll, await existing(s.coll));
    const ex = cache.get(s.coll);
    rows.push({ ...s, exists: !!ex?.some((e) => sameKey(e.key, s.key)), collectionMissing: ex === null });
  }
  return rows;
}

// GET — дутуу индексүүд (зөвхөн уншина)
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const rows = await plan();
  return json({ total: rows.length, missing: rows.filter((r) => !r.exists).length, rows });
}

/** Хадгалсан зарын давхардал: (userId, feedItemId) бүрээс хамгийн эртнийхийг үлдээж бусдыг устгана */
async function dedupeListingFavorites(adminId: string) {
  const all = await prisma.listingFavorite.findMany({ select: { id: true, userId: true, feedItemId: true, createdAt: true }, orderBy: { createdAt: 'asc' } });
  const seen = new Set<string>();
  const remove: string[] = [];
  for (const f of all) {
    const k = `${f.userId}:${f.feedItemId}`;
    if (seen.has(k)) remove.push(f.id); else seen.add(k);
  }
  if (remove.length) await prisma.listingFavorite.deleteMany({ where: { id: { in: remove } } });
  await prisma.adminLog.create({ data: { adminId, action: 'db.dedupe.listing_favorites', after: { removed: remove } } }).catch(() => null);
  return remove.length;
}

// POST — дутуу индексүүдийг үүсгэнэ (давтан ажиллуулахад аюулгүй; өгөгдөл өөрчлөхгүй)
//   ?dedupe=listing_favorites — эхлээд хадгалсан зарын давхар бичлэгийг арилгана
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const deduped = req.nextUrl.searchParams.get('dedupe') === 'listing_favorites' ? await dedupeListingFavorites(auth.id) : 0;
  const rows = (await plan()).filter((r) => !r.exists);
  const created: string[] = [];
  const failed: { coll: string; key: Record<string, number>; error: string }[] = [];
  for (const r of rows) {
    try {
      await prisma.$runCommandRaw({ createIndexes: r.coll, indexes: [{ key: r.key, name: nameOf(r.key), ...(r.unique ? { unique: true } : {}) }] });
      created.push(`${r.coll}.${nameOf(r.key)}`);
    } catch (e) {
      failed.push({ coll: r.coll, key: r.key, error: (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ').slice(-200) });
    }
  }
  await prisma.adminLog.create({ data: { adminId: auth.id, action: 'db.indexes.create', after: { created: created.length, failed: failed.length } } }).catch(() => null);
  return json({ deduped, created, failed });
}

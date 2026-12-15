import { NextRequest } from 'next/server';
import { MongoClient, type Document } from 'mongodb';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { redeployProduction, upsertEnv } from '@/lib/vercel-env';

export const maxDuration = 300;

// Одоогийн өгөгдлийн сангаас (DATABASE_URL) шинэ рүү (MIGRATE_TARGET_DATABASE_URL) бүгдийг хуулна.
// Эх сурвалжид юу ч бичихгүй; давтан ажиллуулахад аюулгүй (байгаа _id-г алгасна).
function dbName(url: string, fallback: string) {
  try { return new URL(url.replace(/^mongodb(\+srv)?:/, 'http:')).pathname.replace('/', '') || fallback; } catch { return fallback; }
}

async function clients() {
  const src = process.env.DATABASE_URL;
  const dst = process.env.MIGRATE_TARGET_DATABASE_URL;
  if (!src) throw new Error('DATABASE_URL алга');
  if (!dst) throw new Error('Шинэ өгөгдлийн сангийн холболт (MIGRATE_TARGET_DATABASE_URL) тохируулаагүй');
  const srcName = dbName(src, 'sarana_shop');
  const s = await MongoClient.connect(src, { serverSelectionTimeoutMS: 15000 });
  const d = await MongoClient.connect(dst, { serverSelectionTimeoutMS: 15000 }).catch(async (e) => { await s.close(); throw e; });
  const sHost = new URL(src.replace(/^mongodb(\+srv)?:/, 'http:')).hostname;
  const dHost = new URL(dst.replace(/^mongodb(\+srv)?:/, 'http:')).hostname;
  if (sHost === dHost) { await s.close(); await d.close(); throw new Error('Шинэ болон одоогийн өгөгдлийн сан ижил байна'); }
  return { s, d, sdb: s.db(srcName), ddb: d.db(dbName(dst, srcName)), srcName, dHost };
}

async function counts() {
  const c = await clients();
  try {
    const colls = (await c.sdb.listCollections({}, { nameOnly: true }).toArray()).map((x) => x.name).filter((n) => !n.startsWith('system.'));
    const rows = [];
    for (const name of colls.sort()) {
      rows.push({ name, source: await c.sdb.collection(name).estimatedDocumentCount(), target: await c.ddb.collection(name).countDocuments() });
    }
    return { targetHost: c.dHost, database: c.srcName, rows };
  } finally { await c.s.close(); await c.d.close(); }
}

// GET — эх ба шинэ сангийн бичлэгийн тоо (харьцуулалт)
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  try { return json(await counts()); } catch (e) { return errorJson(e instanceof Error ? e.message : String(e), 502); }
}

// POST — хуулах (индексүүдийг ч хуулна)
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  let c;
  try { c = await clients(); } catch (e) { return errorJson(e instanceof Error ? e.message : String(e), 502); }
  const report: Record<string, { copied: number; skipped: number; indexes: number; error?: string }> = {};
  try {
    const colls = (await c.sdb.listCollections({}, { nameOnly: true }).toArray()).map((x) => x.name).filter((n) => !n.startsWith('system.'));
    for (const name of colls) {
      const r = { copied: 0, skipped: 0, indexes: 0 } as { copied: number; skipped: number; indexes: number; error?: string };
      try {
        const src = c.sdb.collection(name);
        const dst = c.ddb.collection(name);
        let batch: Document[] = [];
        const flush = async () => {
          if (!batch.length) return;
          try {
            const res = await dst.insertMany(batch, { ordered: false });
            r.copied += res.insertedCount;
          } catch (e) {
            const err = e as { result?: { insertedCount?: number }; insertedCount?: number; writeErrors?: { code: number }[] };
            const inserted = err.insertedCount ?? err.result?.insertedCount ?? 0;
            const dups = (err.writeErrors || []).filter((w) => w.code === 11000).length;
            r.copied += inserted; r.skipped += dups;
            if ((err.writeErrors || []).some((w) => w.code !== 11000)) throw e;
          }
          batch = [];
        };
        for await (const doc of src.find({})) {
          batch.push(doc);
          if (batch.length >= 500) await flush();
        }
        await flush();
        const idx = (await src.indexes()).filter((i) => i.name !== '_id_');
        for (const i of idx) {
          const { key, name: iname, v: _v, ns: _ns, ...opts } = i as Document;
          try { await dst.createIndex(key, { name: iname, ...opts }); r.indexes++; } catch { /* ижил индекс байвал алгасна */ }
        }
      } catch (e) {
        r.error = (e instanceof Error ? e.message : String(e)).slice(0, 200);
      }
      report[name] = r;
    }
  } finally { await c.s.close(); await c.d.close(); }
  await prisma.adminLog.create({ data: { adminId: auth.id, action: 'db.migrate.copy', after: { collections: Object.keys(report).length, copied: Object.values(report).reduce((a, r) => a + r.copied, 0) } } }).catch(() => null);
  return json({ report });
}

// PATCH { action: 'promote' } — хуулалт бүрэн болсны дараа шинэ санг идэвхтэй болгоно.
// Нууц утгыг хэн ч харахгүй: серверт байгаа MIGRATE_TARGET_DATABASE_URL-ийг DATABASE_URL руу хуулж,
// хуучныг DATABASE_URL_PREVIOUS-д (буцаах боломжтой) хадгалаад дахин байршуулна.
// { action: 'rollback' } — DATABASE_URL_PREVIOUS руу буцаана.
export async function PATCH(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const b = await req.json().catch(() => ({}));
  const current = process.env.DATABASE_URL || '';
  if (b.action === 'promote') {
    const target = process.env.MIGRATE_TARGET_DATABASE_URL || '';
    if (!target) return errorJson('Шинэ сан тохируулаагүй');
    let c;
    try { c = await counts(); } catch (e) { return errorJson(e instanceof Error ? e.message : String(e), 502); }
    const missing = c.rows.filter((r) => r.target < r.source).map((r) => `${r.name} (${r.target}/${r.source})`);
    if (missing.length && b.force !== true) return errorJson(`Дутуу хуулагдсан: ${missing.slice(0, 8).join(', ')}`, 409);
    const prev = await upsertEnv('DATABASE_URL_PREVIOUS', current, true);
    if (!prev.ok) return errorJson(prev.error || 'Vercel алдаа', 502);
    const r = await upsertEnv('DATABASE_URL', target, true);
    if (!r.ok) return errorJson(r.error || 'Vercel алдаа', 502);
    const d = await redeployProduction();
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'db.migrate.promote', after: { targetHost: c.targetHost, redeploy: d.ok } } }).catch(() => null);
    return json({ promoted: true, redeploy: d });
  }
  if (b.action === 'rollback') {
    const prevUrl = process.env.DATABASE_URL_PREVIOUS || '';
    if (!prevUrl) return errorJson('Буцаах өмнөх сан алга');
    const r = await upsertEnv('DATABASE_URL', prevUrl, true);
    if (!r.ok) return errorJson(r.error || 'Vercel алдаа', 502);
    const d = await redeployProduction();
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'db.migrate.rollback', after: { redeploy: d.ok } } }).catch(() => null);
    return json({ rolledBack: true, redeploy: d });
  }
  return errorJson('Үйлдэл буруу');
}

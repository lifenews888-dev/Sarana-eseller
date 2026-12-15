// Дэлгүүрийн барааг гадны feed-ээс (XML/RSS, Google Merchant, JSON, CSV) татах.
// Админ холбоно; давтан татахад давхардуулахгүй (нэрээр таниад үнэ, зураг, нөөцийг шинэчилнэ).
import { prisma } from '@/lib/prisma';
import { sanitizeImageUrls } from '@/lib/image-url';
import { assertPublicHttpUrl } from '@/lib/safe-url';

type Row = { name: string; description: string; price: number; images: string[]; stock: number | null };

const num = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) ? n : 0;
};
const stockOf = (qty: unknown, availability: unknown): number | null => {
  const q = String(qty ?? '').trim();
  if (q && /^\d+$/.test(q)) return parseInt(q, 10);
  const a = String(availability ?? '').toLowerCase();
  if (/out[\s_-]*of[\s_-]*stock|дууссан/.test(a)) return 0;
  return null; // мэдэгдэхгүй — таамаглахгүй
};

function parse(content: string, type: string | null): Row[] {
  const t = (type || '').toLowerCase();
  const trimmed = content.trim();
  if (t === 'json' || (!t && (trimmed.startsWith('[') || trimmed.startsWith('{')))) {
    const data = JSON.parse(trimmed);
    const list = (Array.isArray(data) ? data : data.products || data.items || []) as Record<string, unknown>[];
    return list.map((p) => ({
      name: String(p.name || p.title || '').trim(),
      description: String(p.description || ''),
      price: Math.round(num(p.price)),
      images: sanitizeImageUrls(p.images ?? (p.image ? [p.image] : [])),
      stock: stockOf(p.stock ?? p.quantity ?? p.inventory, p.availability),
    }));
  }
  if (t === 'csv') {
    const lines = trimmed.split(/\r?\n/).filter(Boolean);
    const head = lines[0].split(',').map((h) => h.trim().replace(/"/g, '').toLowerCase());
    return lines.slice(1).map((line) => {
      const vals = line.split(',').map((v) => v.trim().replace(/"/g, ''));
      const r = Object.fromEntries(head.map((h, i) => [h, vals[i]])) as Record<string, string>;
      return {
        name: (r.name || r.title || '').trim(), description: r.description || '', price: Math.round(num(r.price)),
        images: sanitizeImageUrls([r.image || r.image_link].filter(Boolean)), stock: stockOf(r.stock ?? r.quantity, r.availability),
      };
    });
  }
  const rows: Row[] = [];
  for (const m of trimmed.matchAll(/<(item|entry)[^>]*>([\s\S]*?)<\/\1>/gi)) {
    const item = m[2];
    const get = (tag: string) =>
      item.match(new RegExp(`<${tag}[^>]*><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></${tag}>`))?.[1] ||
      item.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`))?.[1] || '';
    rows.push({
      name: (get('g:title') || get('title') || get('name')).trim(),
      description: get('g:description') || get('description'),
      price: Math.round(num(get('g:sale_price') || get('g:price') || get('price'))),
      images: sanitizeImageUrls([get('g:image_link') || get('image_link') || get('image')].filter(Boolean)),
      stock: stockOf(get('g:quantity') || get('quantity') || get('stock'), get('g:availability') || get('availability')),
    });
  }
  return rows;
}

const key = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim();

export async function syncShopFeed(shopId: string): Promise<{ created: number; updated: number; skipped: number; total: number }> {
  const integ = await prisma.storeIntegration.findUnique({ where: { shopId } });
  if (!integ?.feedUrl) throw new Error('Feed холбогдоогүй');
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { id: true, userId: true } });
  if (!shop) throw new Error('Дэлгүүр олдсонгүй');

  await prisma.storeIntegration.update({ where: { id: integ.id }, data: { syncStatus: 'syncing' } });
  try {
    await assertPublicHttpUrl(integ.feedUrl);
    const res = await fetch(integ.feedUrl, { signal: AbortSignal.timeout(30000), headers: { 'User-Agent': 'EsellerFeed/1.0' } });
    if (!res.ok) throw new Error(`Feed ${res.status}`);
    const rows = parse(await res.text(), integ.feedType).filter((r) => r.name).slice(0, 2000);

    const existing = await prisma.product.findMany({ where: { shopId }, select: { id: true, name: true, adminBlocked: true } });
    const byName = new Map(existing.map((p) => [key(p.name), p]));
    let created = 0, updated = 0, skipped = 0;
    for (const r of rows) {
      if (r.price <= 0) { skipped++; continue; }
      const found = byName.get(key(r.name));
      if (found) {
        if (found.adminBlocked) { skipped++; continue; } // админ хориглосныг feed сэргээхгүй
        await prisma.product.update({
          where: { id: found.id },
          data: { price: r.price, ...(r.images.length ? { images: r.images } : {}), ...(r.stock !== null ? { stock: r.stock } : {}), ...(r.description ? { description: r.description } : {}) },
        });
        updated++;
      } else {
        const p = await prisma.product.create({
          data: {
            name: r.name.slice(0, 200), description: r.description, price: r.price, images: r.images,
            stock: r.stock, entityType: 'STORE', shopId, userId: shop.userId, isActive: true, category: 'feed',
          },
        });
        byName.set(key(r.name), { id: p.id, name: p.name, adminBlocked: false });
        created++;
      }
    }
    await prisma.storeIntegration.update({
      where: { id: integ.id },
      data: { syncStatus: 'success', lastSyncAt: new Date(), syncError: null, totalSynced: { increment: created + updated } },
    });
    return { created, updated, skipped, total: rows.length };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await prisma.storeIntegration.update({ where: { id: integ.id }, data: { syncStatus: 'error', syncError: msg.slice(0, 300) } });
    throw e;
  }
}

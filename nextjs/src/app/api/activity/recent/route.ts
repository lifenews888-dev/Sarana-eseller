import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { publicProductWhere, isPublicLaunchProduct, isPublicShopName } from '@/lib/product-visibility';

export const dynamic = 'force-dynamic';

export type ActivityItem = {
  id: string;
  kind: 'product' | 'shop' | 'listing';
  text: string;
  href: string;
  at: string;
};

const WINDOW_DAYS = 30;
const PER_KIND = 8;
const MAX_ITEMS = 12;

function clip(value: string, max = 48): string {
  const v = value.trim().replace(/\s+/g, ' ');
  return v.length > max ? `${v.slice(0, max - 1)}…` : v;
}

/**
 * GET /api/activity/recent — урсдаг мөрөнд харуулах сүүлийн үйл явдал (нийтийн):
 * шинэ бараа, шинээр нээгдсэн дэлгүүр, шинэ зар. Тест/демо/блоклогдсон өгөгдлийг хасна.
 */
export async function GET() {
  const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);
  try {
    const [products, shops, listings] = await Promise.all([
      prisma.product.findMany({
        where: publicProductWhere({ createdAt: { gte: since } }),
        orderBy: { createdAt: 'desc' },
        take: PER_KIND * 3,
        select: {
          id: true, name: true, description: true, price: true, salePrice: true, images: true,
          isActive: true, isDemo: true, createdAt: true,
          shop: { select: { name: true, isBlocked: true, isDemo: true } },
        },
      }),
      prisma.shop.findMany({
        where: { isBlocked: false, isDemo: false, createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: PER_KIND * 2,
        select: { id: true, name: true, slug: true, createdAt: true },
      }),
      prisma.feedItem.findMany({
        where: { status: 'active', createdAt: { gte: since } },
        orderBy: { createdAt: 'desc' },
        take: PER_KIND * 2,
        select: { id: true, title: true, createdAt: true },
      }),
    ]);

    const items: ActivityItem[] = [];

    for (const p of products) {
      if (items.filter((i) => i.kind === 'product').length >= PER_KIND) break;
      if (!isPublicLaunchProduct(p)) continue;
      if (p.shop && (p.shop.isBlocked || p.shop.isDemo || !isPublicShopName(p.shop.name))) continue;
      const shopName = p.shop?.name ? ` — ${clip(p.shop.name, 28)}` : '';
      items.push({ id: `p-${p.id}`, kind: 'product', text: `Шинэ бараа: ${clip(p.name)}${shopName}`, href: `/product/${p.id}`, at: p.createdAt.toISOString() });
    }
    for (const s of shops) {
      if (items.filter((i) => i.kind === 'shop').length >= PER_KIND) break;
      if (!isPublicShopName(s.name)) continue;
      items.push({ id: `s-${s.id}`, kind: 'shop', text: `Шинэ дэлгүүр нээгдлээ: ${clip(s.name, 36)}`, href: `/s/${s.slug}`, at: s.createdAt.toISOString() });
    }
    for (const f of listings) {
      if (items.filter((i) => i.kind === 'listing').length >= PER_KIND) break;
      if (!isPublicShopName(f.title)) continue;
      items.push({ id: `f-${f.id}`, kind: 'listing', text: `Шинэ зар: ${clip(f.title)}`, href: `/feed/${f.id}`, at: f.createdAt.toISOString() });
    }

    items.sort((a, b) => b.at.localeCompare(a.at));
    return NextResponse.json(
      { items: items.slice(0, MAX_ITEMS) },
      { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=120' } },
    );
  } catch {
    return NextResponse.json({ items: [] }, { status: 200, headers: { 'Cache-Control': 'no-store' } });
  }
}

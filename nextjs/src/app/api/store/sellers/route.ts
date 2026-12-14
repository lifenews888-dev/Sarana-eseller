import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest, json } from '@/lib/api-auth';

/**
 * GET /api/store/sellers — ЭНЭ дэлгүүрийн бараагаар борлуулж буй борлуулагчид.
 * Өмнө нь зөвхөн "Дэлгүүрт нэмэх" хүсэлтийг (SellerProduct) харуулдаг байсан тул холбоос/QR-ээр
 * зарж комисс авсан борлуулагч огт харагддаггүй, мөн борлуулагчийн БҮХ дэлгүүрээс олсон нийт орлого,
 * имэйл ил гардаг байв. Одоо: холбоос, товшилт, захиалга, комисс — зөвхөн энэ дэлгүүрийнх.
 */
export async function GET(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const { shopId } = ctx;

  const products = await prisma.product.findMany({
    where: { OR: [{ shopId }, { userId: ctx.user.id, shopId: { isSet: false } }, { userId: ctx.user.id, shopId: null }] },
    select: { id: true, name: true },
  });
  const productIds = products.map((p) => p.id);
  const productName = new Map(products.map((p) => [p.id, p.name]));

  const [links, commissions, requests] = await Promise.all([
    productIds.length
      ? prisma.affiliateLink.findMany({ where: { productId: { in: productIds } }, select: { affiliateId: true, productId: true, clicks: true } })
      : Promise.resolve([]),
    prisma.sellerCommission.findMany({
      where: { shopId },
      select: { sellerProfileId: true, commissionAmount: true, status: true, orderAmount: true },
    }),
    productIds.length
      ? prisma.sellerProduct.findMany({
          where: { productId: { in: productIds } },
          select: { id: true, sellerProfileId: true, productId: true, isApproved: true, clicks: true, conversions: true, createdAt: true },
          orderBy: { createdAt: 'desc' },
        })
      : Promise.resolve([]),
  ]);

  // Холбоос нь хэрэглэгчийн ID-гаар, комисс/хүсэлт нь SellerProfile ID-гаар хадгалагдана
  const linkUserIds = [...new Set(links.map((l) => l.affiliateId))];
  const profileIds = [...new Set([...commissions.map((c) => c.sellerProfileId), ...requests.map((r) => r.sellerProfileId)])];
  const profiles = await prisma.sellerProfile.findMany({
    where: { OR: [{ id: { in: profileIds } }, { userId: { in: linkUserIds } }] },
    select: { id: true, userId: true, displayName: true, username: true, avatar: true, isVerified: true },
  });
  const byUser = new Map(profiles.map((p) => [p.userId, p]));

  type Row = {
    id: string; name: string; username: string; avatar: string | null; isVerified: boolean;
    links: number; clicks: number; orders: number; sales: number;
    owed: number; paid: number; pending: number;
    requests: { id: string; productName: string; isApproved: boolean; createdAt: Date }[];
  };
  const rows = new Map<string, Row>();
  const row = (profileId: string): Row | null => {
    const p = profiles.find((x) => x.id === profileId);
    if (!p) return null;
    if (!rows.has(p.id)) {
      rows.set(p.id, {
        id: p.id, name: p.displayName, username: p.username, avatar: p.avatar, isVerified: p.isVerified,
        links: 0, clicks: 0, orders: 0, sales: 0, owed: 0, paid: 0, pending: 0, requests: [],
      });
    }
    return rows.get(p.id)!;
  };

  for (const l of links) {
    const p = byUser.get(l.affiliateId);
    const r = p && row(p.id);
    if (!r) continue;
    r.links += 1;
    r.clicks += l.clicks || 0;
  }
  for (const c of commissions) {
    const r = row(c.sellerProfileId);
    if (!r || c.status === 'cancelled') continue;
    r.orders += 1;
    r.sales += c.orderAmount || 0;
    if (c.status === 'paid') r.paid += c.commissionAmount;
    else if (c.status === 'confirmed') r.owed += c.commissionAmount;
    else r.pending += c.commissionAmount;
  }
  for (const q of requests) {
    const r = row(q.sellerProfileId);
    if (!r) continue;
    r.requests.push({ id: q.id, productName: productName.get(q.productId) || 'Бараа', isApproved: q.isApproved, createdAt: q.createdAt });
  }

  const list = Array.from(rows.values()).sort((a, b) => (b.sales - a.sales) || (b.clicks - a.clicks));
  return json(list);
}

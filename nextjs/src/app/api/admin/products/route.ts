import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { brandRiskReason } from '@/lib/dropship';
import { notifyUser } from '@/lib/notify';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

// GET /api/admin/products?q=&filter=all|dropship|blocked|brand_risk|inactive&shopId=&page=
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const sp = req.nextUrl.searchParams;
  const q = (sp.get('q') || '').trim().slice(0, 100);
  const filter = sp.get('filter') || 'all';
  const shopId = sp.get('shopId') || '';
  const page = Math.max(1, parseInt(sp.get('page') || '1') || 1);
  const take = 50;

  const where: Prisma.ProductWhereInput = { isDemo: { not: true } };
  if (q) where.OR = [{ name: { contains: q, mode: 'insensitive' } }, ...(OBJECT_ID.test(q) ? [{ id: q }] : [])];
  if (OBJECT_ID.test(shopId)) where.shopId = shopId;
  if (filter === 'blocked') where.adminBlocked = true;
  if (filter === 'inactive') where.isActive = false;
  if (filter === 'dropship' || filter === 'brand_risk') where.dropship = { isNot: null };

  let rows = await prisma.product.findMany({
    where, orderBy: { createdAt: 'desc' },
    skip: filter === 'brand_risk' ? 0 : (page - 1) * take, take: filter === 'brand_risk' ? 1000 : take,
    select: {
      id: true, name: true, price: true, images: true, isActive: true, stock: true, entityType: true, createdAt: true,
      shopId: true, adminBlocked: true, adminBlockReason: true, adminBlockedAt: true,
      dropship: { select: { supplierName: true, supplierUrl: true } },
    },
  });
  if (filter === 'brand_risk') rows = rows.filter((r) => brandRiskReason(r.name)).slice((page - 1) * take, page * take);
  const total = filter === 'brand_risk' ? rows.length : await prisma.product.count({ where });

  const shops = await prisma.shop.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.shopId).filter((s): s is string => !!s))] } }, select: { id: true, name: true, slug: true } });
  const sm = new Map(shops.map((s) => [s.id, s]));
  return json({
    total, page, pages: Math.max(1, Math.ceil(total / take)),
    rows: rows.map((r) => ({ ...r, image: r.images?.[0] ?? null, images: undefined, shop: r.shopId ? sm.get(r.shopId) ?? null : null, brandRisk: brandRiskReason(r.name) })),
  });
}

// POST /api/admin/products { action: 'block' | 'unblock', productIds: string[], reason }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const b = await req.json().catch(() => ({}));
  const ids: string[] = (Array.isArray(b.productIds) ? b.productIds : []).filter((x: unknown): x is string => typeof x === 'string' && OBJECT_ID.test(x)).slice(0, 200);
  const reason = typeof b.reason === 'string' ? b.reason.trim().slice(0, 300) : '';
  if (ids.length === 0) return errorJson('Бараа сонгоно уу');

  if (b.action === 'block') {
    if (!reason) return errorJson('Хориглох шалтгаан бичнэ үү');
    const products = await prisma.product.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, userId: true, isActive: true } });
    await prisma.product.updateMany({
      where: { id: { in: ids } },
      data: { adminBlocked: true, adminBlockReason: reason, adminBlockedAt: new Date(), adminBlockedById: auth.id, isActive: false, allowAffiliate: false },
    });
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'product.block', after: { ids, reason } as Prisma.InputJsonValue, note: reason } });
    for (const p of products) {
      await notifyUser(p.userId, { type: 'moderation', title: 'Таны барааг админ хориглолоо', body: `"${p.name.slice(0, 60)}": ${reason}`, data: { productId: p.id } }).catch(() => null);
    }
    return json({ done: products.length });
  }
  if (b.action === 'unblock') {
    // Хоригийг цуцлахад бараа автоматаар нийтлэгдэхгүй — дэлгүүр өөрөө идэвхжүүлнэ
    const r = await prisma.product.updateMany({
      where: { id: { in: ids }, adminBlocked: true },
      data: { adminBlocked: false, adminBlockReason: null, adminBlockedAt: null, adminBlockedById: null },
    });
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'product.unblock', after: { ids } as Prisma.InputJsonValue, note: reason || null } });
    return json({ done: r.count });
  }
  return errorJson('Үйлдэл буруу');
}

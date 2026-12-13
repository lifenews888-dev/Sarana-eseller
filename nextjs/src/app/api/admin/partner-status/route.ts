import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminDB } from '@/lib/api-auth';

// GET /api/admin/partner-status — борлуулагч, дэлгүүр эзэн бүр аль шатандаа
// гацаж байгааг харуулна. Бүртгүүлээд л орхисон хүнийг цаг алдалгүй олж
// холбогдохын тулд.
//
// Борлуулагч: Бүртгүүлсэн → Бараа сонгосон → Бараа зөвшөөрөгдсөн → Линкээр хандалт авсан → Борлуулалт хийсэн
// Дэлгүүр:    Бүртгүүлсэн → Дэлгүүр нээсэн → Бараа оруулсан → Захиалга авсан

type AffiliateStage = 'joined' | 'requested' | 'approved' | 'clicked' | 'sold';
type StoreStage = 'joined' | 'shop' | 'products' | 'orders';

const PAID_ORDER_EXCLUDE = ['cancelled'];

export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;

  const [affiliateUsers, sellerUsers, liveProducts] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'affiliate' },
      select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.findMany({
      where: { role: 'seller' },
      select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.product.count({ where: { isActive: true } }),
  ]);

  // ─── Борлуулагчид ───
  const profiles = affiliateUsers.length
    ? await prisma.sellerProfile.findMany({
        where: { userId: { in: affiliateUsers.map((u) => u.id) } },
        select: { id: true, userId: true, username: true, commissionRate: true, totalEarned: true, isActive: true },
      })
    : [];
  const profileIds = profiles.map((p) => p.id);
  const [sellerProducts, affiliateOrders] = profileIds.length
    ? await Promise.all([
        prisma.sellerProduct.findMany({
          where: { sellerProfileId: { in: profileIds } },
          select: { sellerProfileId: true, isApproved: true, clicks: true },
        }),
        prisma.order.groupBy({
          by: ['sellerProfileId'],
          where: { sellerProfileId: { in: profileIds }, status: { notIn: PAID_ORDER_EXCLUDE } },
          _count: { _all: true },
        }),
      ])
    : [[], []];

  const profileByUser = new Map(profiles.map((p) => [p.userId, p]));
  const ordersByProfile = new Map(affiliateOrders.map((o) => [o.sellerProfileId as string, o._count._all]));

  const affiliates = affiliateUsers.map((u) => {
    const profile = profileByUser.get(u.id);
    const items = profile ? sellerProducts.filter((sp) => sp.sellerProfileId === profile.id) : [];
    const requested = items.length;
    const approved = items.filter((sp) => sp.isApproved).length;
    const clicks = items.reduce((sum, sp) => sum + (sp.clicks || 0), 0);
    const orders = profile ? ordersByProfile.get(profile.id) || 0 : 0;
    const stage: AffiliateStage = orders > 0 ? 'sold' : clicks > 0 ? 'clicked' : approved > 0 ? 'approved' : requested > 0 ? 'requested' : 'joined';
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      createdAt: u.createdAt,
      username: profile?.username ?? null,
      commissionRate: profile?.commissionRate ?? null,
      totalEarned: profile?.totalEarned ?? 0,
      requested,
      approved,
      pending: requested - approved,
      clicks,
      orders,
      stage,
    };
  });

  // ─── Дэлгүүр эзэд ───
  const sellerIds = sellerUsers.map((u) => u.id);
  const shops = sellerIds.length
    ? await prisma.shop.findMany({
        where: { userId: { in: sellerIds }, isDemo: false },
        select: { id: true, userId: true, name: true, slug: true, isBlocked: true },
      })
    : [];
  const shopIds = shops.map((s) => s.id);
  const [productsByShop, productsByUser, ordersByShop, pendingRequests] = await Promise.all([
    shopIds.length
      ? prisma.product.groupBy({ by: ['shopId'], where: { shopId: { in: shopIds }, isActive: true }, _count: { _all: true } })
      : [],
    sellerIds.length
      ? prisma.product.groupBy({ by: ['userId'], where: { userId: { in: sellerIds }, isActive: true }, _count: { _all: true } })
      : [],
    shopIds.length
      ? prisma.order.groupBy({ by: ['shopId'], where: { shopId: { in: shopIds }, status: { notIn: PAID_ORDER_EXCLUDE } }, _count: { _all: true } })
      : [],
    sellerIds.length
      ? prisma.sellerProduct.findMany({
          where: { isApproved: false, product: { userId: { in: sellerIds } } },
          select: { product: { select: { userId: true } } },
        })
      : [],
  ]);
  const productCountShop = new Map(productsByShop.map((p) => [p.shopId as string, p._count._all]));
  const productCountUser = new Map(productsByUser.map((p) => [p.userId as string, p._count._all]));
  const orderCountShop = new Map(ordersByShop.map((o) => [o.shopId as string, o._count._all]));

  const stores = sellerUsers.map((u) => {
    const own = shops.filter((s) => s.userId === u.id);
    const shopProducts = own.reduce((sum, s) => sum + (productCountShop.get(s.id) || 0), 0);
    const products = Math.max(shopProducts, productCountUser.get(u.id) || 0);
    const orders = own.reduce((sum, s) => sum + (orderCountShop.get(s.id) || 0), 0);
    const pendingAffiliateRequests = pendingRequests.filter((r) => r.product.userId === u.id).length;
    const stage: StoreStage = orders > 0 ? 'orders' : products > 0 ? 'products' : own.length > 0 ? 'shop' : 'joined';
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      phone: u.phone,
      isActive: u.isActive,
      createdAt: u.createdAt,
      shop: own[0] ? { name: own[0].name, slug: own[0].slug, isBlocked: own[0].isBlocked } : null,
      shopCount: own.length,
      products,
      orders,
      pendingAffiliateRequests,
      stage,
    };
  });

  const countStage = <T extends string>(rows: { stage: T }[], stage: T) => rows.filter((r) => r.stage === stage).length;

  return NextResponse.json({
    liveProducts,
    affiliates,
    stores,
    summary: {
      affiliates: {
        total: affiliates.length,
        joined: countStage(affiliates, 'joined'),
        requested: countStage(affiliates, 'requested'),
        approved: countStage(affiliates, 'approved'),
        clicked: countStage(affiliates, 'clicked'),
        sold: countStage(affiliates, 'sold'),
        noPhone: affiliates.filter((a) => !a.phone).length,
        pendingRequests: affiliates.reduce((sum, a) => sum + a.pending, 0),
      },
      stores: {
        total: stores.length,
        joined: countStage(stores, 'joined'),
        shop: countStage(stores, 'shop'),
        products: countStage(stores, 'products'),
        orders: countStage(stores, 'orders'),
        noPhone: stores.filter((s) => !s.phone).length,
      },
    },
  });
}

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/api-auth';

// GET /api/affiliate/commissions — list commissions for a seller
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof NextResponse) return auth;

  try {
    const seller = await prisma.sellerProfile.findUnique({ where: { userId: auth.id } });
    if (!seller) return NextResponse.json({ commissions: [] });

    const commissions = await prisma.sellerCommission.findMany({
      where: { sellerProfileId: seller.id },
      orderBy: { createdAt: 'desc' },
    });

    const totalEarned = commissions.filter(c => c.status !== 'cancelled').reduce((s, c) => s + c.commissionAmount, 0);
    const pendingAmount = commissions.filter(c => c.status === 'pending').reduce((s, c) => s + c.commissionAmount, 0);

    const shopIds = [...new Set(commissions.map((c) => c.shopId))];
    const shops = shopIds.length ? await prisma.shop.findMany({ where: { id: { in: shopIds } }, select: { id: true, name: true, phone: true } }) : [];
    const shopById = new Map(shops.map((s) => [s.id, s]));

    return NextResponse.json({
      commissions: commissions.map((c) => ({ ...c, shopName: shopById.get(c.shopId)?.name || null, shopPhone: shopById.get(c.shopId)?.phone || null })),
      totalEarned,
      pendingAmount,
    });
  } catch {
    return NextResponse.json({ error: 'Failed' }, { status: 500 });
  }
}

// POST /api/affiliate/commissions — өмнөх хуурамч "мөнгө татах" хүсэлт.
// Төлбөр дэлгүүрт шууд ордог тул комиссыг дэлгүүр борлуулагчид шууд шилжүүлнэ; платформ мөнгө барихгүй.
export async function POST() {
  return NextResponse.json(
    { error: 'Комиссыг дэлгүүр таны дансанд шууд шилжүүлнэ. "Шимтгэл авах" хэсэгт дансаа оруулна уу.' },
    { status: 410 },
  );
}

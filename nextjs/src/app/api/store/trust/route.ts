import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAuth, getPreferredShopId, getShopForUser } from '@/lib/api-auth';
import { isValidPublicImageUrl } from '@/lib/image-url';
import { inStockCounts, shopTrustChecklist, shopReliability } from '@/lib/shop-trust';

async function loadShop(req: NextRequest, userId: string) {
  const shopId = await getShopForUser(userId, getPreferredShopId(req));
  return shopId ? prisma.shop.findUnique({ where: { id: shopId } }) : null;
}

// GET /api/store/trust — итгэлийн шаардлага (4), хүргэлтийн амлалт, бодит үнэлгээ
export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const shop = await loadShop(req, auth.id);
  if (!shop) return errorJson('Дэлгүүр олдсонгүй', 404);
  const [checklist, reliability, openProducts] = await Promise.all([
    inStockCounts([shop.id]).then((m) => shopTrustChecklist(shop, m.get(shop.id) || 0)),
    shopReliability(shop.id),
    prisma.product.count({ where: { shopId: shop.id, isActive: true, allowAffiliate: true, affiliateCommission: { gt: 0 } } }).catch(() => 0),
  ]);
  return json({
    ...checklist,
    deliveryDaysUB: shop.deliveryDaysUB ?? null,
    deliveryDaysAimag: shop.deliveryDaysAimag ?? null,
    registrationNumber: shop.registrationNumber || shop.paymentInfo?.taxId || '',
    registrationDocUrl: shop.registrationDocUrl || '',
    locationStatus: shop.locationStatus,
    reliability,
    openProducts,
  });
}

// PUT /api/store/trust { deliveryDaysUB, deliveryDaysAimag, registrationNumber, registrationDocUrl }
export async function PUT(req: NextRequest) {
  const auth = requireAuth(req);
  if (auth instanceof Response) return auth;
  const shop = await loadShop(req, auth.id);
  if (!shop) return errorJson('Дэлгүүр олдсонгүй', 404);
  const b = await req.json().catch(() => ({}));
  const days = (v: unknown, max: number) => {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n >= 1 && n <= max ? n : null;
  };
  const ub = days(b.deliveryDaysUB, 30);
  const aimag = days(b.deliveryDaysAimag, 60);
  if (b.deliveryDaysUB !== undefined && b.deliveryDaysUB !== '' && ub === null) return errorJson('Улаанбаатарын хүргэлт 1–30 хоног байна');
  if (b.deliveryDaysAimag !== undefined && b.deliveryDaysAimag !== '' && aimag === null) return errorJson('Орон нутгийн хүргэлт 1–60 хоног байна');
  if (ub && aimag && aimag < ub) return errorJson('Орон нутгийн хугацаа Улаанбаатарынхаас богино байж болохгүй');
  const regNo = typeof b.registrationNumber === 'string' ? b.registrationNumber.replace(/\s+/g, '').toUpperCase().slice(0, 20) : '';
  if (regNo && !/^([А-ЯӨҮЁ]{2}\d{8}|\d{7})$/.test(regNo)) return errorJson('Регистр буруу: иргэн УБ99112233, компани 7 оронтой');
  const doc = typeof b.registrationDocUrl === 'string' ? b.registrationDocUrl.trim() : '';
  if (doc && !isValidPublicImageUrl(doc)) return errorJson('Гэрчилгээний зураг буруу');

  const updated = await prisma.shop.update({
    where: { id: shop.id },
    data: {
      deliveryDaysUB: ub,
      deliveryDaysAimag: aimag,
      registrationNumber: regNo || null,
      registrationDocUrl: doc || null,
    },
  });
  const counts = await inStockCounts([updated.id]);
  return json(shopTrustChecklist(updated, counts.get(updated.id) || 0));
}

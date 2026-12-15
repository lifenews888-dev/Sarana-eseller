// Хүргэлтийн бүс: Улаанбаатарын дүүрэг ба 21 аймаг.
// Үнэ, хугацааг клиент биш, сервер энд тооцоолно (checkout, захиалга, хүргэлтийн амлалт нэг дүрмээр).
import { prisma } from '@/lib/prisma';
import { productKindOf, readPreorder } from '@/lib/product-kind';
import { FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from '@/lib/order-pricing-constants';

import { UB_DISTRICTS, AIMAGS } from '@/lib/delivery-zones-data';
export { UB_DISTRICTS, AIMAGS };

const AIMAG_BY_NAME = new Map<string, (typeof AIMAGS)[number]>(AIMAGS.map((a) => [a.name, a]));

export function isAimag(district: string | null | undefined): boolean {
  return !!district && AIMAG_BY_NAME.has(district);
}

export function isKnownDistrict(district: string | null | undefined): boolean {
  return !!district && ((UB_DISTRICTS as readonly string[]).includes(district) || AIMAG_BY_NAME.has(district));
}

/** Аймгийн тариф: DB-ийн `provinces` мөр (code-оор) байвал түүнийг, үгүй бол суурь тарифыг */
export async function aimagTariff(district: string): Promise<{ fee: number; days: number; isFree: boolean; active: boolean } | null> {
  const base = AIMAG_BY_NAME.get(district);
  if (!base) return null;
  const row = await prisma.province.findUnique({ where: { code: base.code } }).catch(() => null);
  return {
    fee: Math.max(0, Math.round(row?.fee ?? base.fee)),
    days: row?.deliveryDays ?? base.deliveryDays,
    isFree: !!row?.isFree,
    active: row ? row.isActive : true,
  };
}

type KindProduct = { entityType?: string | null; metadata?: unknown };
type ShopDays = { deliveryDaysUB?: number | null; deliveryDaysAimag?: number | null } | null;

export type DeliveryQuote = {
  zone: 'UB' | 'AIMAG' | 'DIGITAL';
  fee: number;
  /** Хүргэх хүртэлх хоног (захиалгаар ирэх хугацаа орсон). null = амлалтгүй */
  days: number | null;
  /** Хүргэх боломжгүй бол шалтгаан */
  error?: string;
};

/**
 * Хүргэлтийн үнэ, хугацаа.
 * - Зөвхөн дижитал бараа: хүргэлтгүй.
 * - Улаанбаатар: 50,000₮-өөс дээш үнэгүй, бусад 3,000₮; дэлгүүрийн УБ-ын хоног (тохируулаагүй бол 2).
 * - Аймаг: аймгийн тариф; дэлгүүр орон нутгийн хүргэлтийн хоногоо тохируулаагүй бол хүргэхгүй.
 */
export async function deliveryQuote(input: {
  district?: string | null;
  subtotal: number;
  products: KindProduct[];
  shop: ShopDays;
}): Promise<DeliveryQuote> {
  const physical = input.products.filter((p) => productKindOf(p) !== 'DIGITAL');
  if (input.products.length > 0 && physical.length === 0) return { zone: 'DIGITAL', fee: 0, days: null };

  const preorderDays = Math.max(0, ...physical.map((p) => (productKindOf(p) === 'PRE_ORDER' ? readPreorder(p.metadata)?.days || 0 : 0)));
  const district = input.district || null;

  if (district && isAimag(district)) {
    const t = await aimagTariff(district);
    if (!t || !t.active) return { zone: 'AIMAG', fee: 0, days: null, error: `${district} руу хүргэлт одоогоор хаалттай байна` };
    const shopDays = input.shop?.deliveryDaysAimag && input.shop.deliveryDaysAimag > 0 ? input.shop.deliveryDaysAimag : null;
    if (input.shop && !shopDays) return { zone: 'AIMAG', fee: 0, days: null, error: 'Энэ дэлгүүр орон нутаг руу хүргэдэггүй байна' };
    return { zone: 'AIMAG', fee: t.isFree ? 0 : t.fee, days: preorderDays + (shopDays ?? t.days) };
  }

  const ubDays = input.shop?.deliveryDaysUB && input.shop.deliveryDaysUB > 0 ? input.shop.deliveryDaysUB : null;
  const days = preorderDays ? preorderDays + (ubDays || 2) : ubDays;
  return { zone: 'UB', fee: input.subtotal >= FREE_DELIVERY_THRESHOLD ? 0 : DELIVERY_FEE, days };
}

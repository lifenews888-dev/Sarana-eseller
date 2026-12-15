/**
 * Барааны төрөл — нэг дэлгүүр гурвыг зэрэг зарж болно.
 *  STORE     — бэлэн бараа, нөөцөөс хүргэнэ (үлдэгдэл заавал)
 *  PRE_ORDER — захиалгаар ирнэ (ирэх хоног), төлбөр бараа хүргэгдэх хүртэл дундын дансанд
 *  DIGITAL   — файл; төлбөр баталгаажмагц худалдан авагч татаж авна
 */
export type ProductKind = 'STORE' | 'PRE_ORDER' | 'DIGITAL';
export const PRODUCT_KINDS: ProductKind[] = ['STORE', 'PRE_ORDER', 'DIGITAL'];

export function productKindOf(p: { entityType?: string | null }): ProductKind {
  return p.entityType === 'PRE_ORDER' || p.entityType === 'DIGITAL' ? p.entityType : 'STORE';
}

export type PreorderInfo = { days: number; from: string | null };

/** metadata.preorder → { ирэх хоног, хаанаас } */
export function readPreorder(metadata: unknown): PreorderInfo | null {
  const m = metadata && typeof metadata === 'object' ? (metadata as { preorder?: unknown }).preorder : null;
  if (!m || typeof m !== 'object') return null;
  const days = Math.floor(Number((m as { days?: unknown }).days));
  if (!Number.isFinite(days) || days < 1 || days > 180) return null;
  const from = (m as { from?: unknown }).from;
  return { days, from: typeof from === 'string' && from.trim() ? from.trim().slice(0, 40) : null };
}

/** Бараа нэмэх/засах API-д ирсэн утгыг цэвэрлэнэ */
export function sanitizeKindInput(body: { entityType?: unknown; metadata?: unknown }): { entityType?: ProductKind; preorder?: PreorderInfo | null } {
  const out: { entityType?: ProductKind; preorder?: PreorderInfo | null } = {};
  if (typeof body.entityType === 'string' && (PRODUCT_KINDS as string[]).includes(body.entityType)) {
    out.entityType = body.entityType as ProductKind;
    if (out.entityType === 'PRE_ORDER') out.preorder = readPreorder(body.metadata);
  }
  return out;
}

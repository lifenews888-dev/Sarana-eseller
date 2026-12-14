import { publicImageOrNull } from '@/lib/image-url';

export const POST_LIMITS = { title: 120, excerpt: 300, content: 20000, products: 6 } as const;

const OBJECT_ID = /^[a-f\d]{24}$/i;

/** Нийтлэлийн оролтыг цэвэрлэнэ (дэлгүүрийн эзний маягтаас) */
export function cleanPostInput(body: Record<string, unknown>) {
  const s = (v: unknown, n: number) => (typeof v === 'string' ? v.trim().slice(0, n) : '');
  const title = s(body.title, POST_LIMITS.title);
  const content = s(body.content, POST_LIMITS.content);
  const excerpt = s(body.excerpt, POST_LIMITS.excerpt) || null;
  const coverImage = publicImageOrNull(body.coverImage);
  const productIds = Array.isArray(body.productIds)
    ? [...new Set(body.productIds.filter((x): x is string => typeof x === 'string' && OBJECT_ID.test(x)))].slice(0, POST_LIMITS.products)
    : [];
  const published = body.published === true;
  return { title, content, excerpt, coverImage, productIds, published };
}

/** Жагсаалтад харуулах товч хэсэг: өгсөн excerpt эсвэл агуулгын эхний мөрүүд */
export function postExcerpt(p: { excerpt?: string | null; content: string }, n = 160): string {
  const t = (p.excerpt || p.content || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n).trimEnd()}…` : t;
}

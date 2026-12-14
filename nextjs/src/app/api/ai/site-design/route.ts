import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { aiErrorReason } from '@/lib/ai/error-reason';
import { storefrontPaymentFacts } from '@/lib/storefront-public';
import { shopProductWhere } from '@/lib/shop-products';
import { categoryLabel } from '@/lib/marketplaceCategories';
import { FREE_DELIVERY_THRESHOLD, DELIVERY_FEE } from '@/lib/order-pricing-constants';

const client = new Anthropic();

function clip(v: unknown, n: number): string {
  return typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').trim().slice(0, n) : '';
}

/**
 * AI сайтын дизайн: эзний товч тайлбар + дэлгүүрийн бодит бараа, бодит нөхцөлөөс
 * гарчиг, танилцуулга, "Бидний тухай", зарлал, товчны бичиг, брэндийн өнгө, түгээмэл асуулт санал болгоно.
 * Юу ч хадгалахгүй — эзэн тохиргооны хуудсанд шалгаж байгаад хэрэгжүүлнэ.
 */
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return NextResponse.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ success: false, error: 'AI тохируулагдаагүй байна' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const brief = clip(body.brief, 500);

  const shop = await prisma.shop.findUnique({ where: { id: ctx.shopId } });
  if (!shop) return NextResponse.json({ success: false, error: 'Дэлгүүр олдсонгүй' }, { status: 404 });
  const products = await prisma.product.findMany({
    where: await shopProductWhere(shop),
    take: 25,
    orderBy: { createdAt: 'desc' },
    select: { name: true, category: true, price: true, salePrice: true },
  });
  if (!brief && products.length === 0) {
    return NextResponse.json({ success: false, error: 'Дэлгүүрээ товч тайлбарлах эсвэл эхлээд бараа нэмнэ үү' }, { status: 400 });
  }

  const pay = storefrontPaymentFacts(shop);
  const payMethods = [pay.escrow && 'QPay (дундын данс)', pay.bank && 'дансаар шилжүүлэг', pay.qpayQr && 'дэлгүүрийн QPay QR'].filter(Boolean).join(', ');
  const hasSale = products.some((p) => p.salePrice && p.salePrice < p.price);
  const productLines = products.map((p) => `- ${p.name} · ${categoryLabel(p.category || '')} · ${(p.salePrice && p.salePrice < p.price ? p.salePrice : p.price).toLocaleString('en-US')}₮`).join('\n');

  const prompt = `Чи Монголын онлайн дэлгүүрүүдийн вэбсайтыг зохион бүтээдэг брэнд копирайтер, дизайнер.
"${shop.name}" дэлгүүрийн вэбсайтын нүүрний текст, өнгийг санал болго.

Эзний тайлбар: ${brief || '(өгөөгүй — бараан дээр тулгуурла)'}
${productLines ? `Дэлгүүрийн бараа:\n${productLines}` : 'Бараа хараахан алга.'}

Бодит баримт (зөвхөн эдгээрийг түгээмэл асуултын хариултад ашигла):
- Хүргэлт: ${FREE_DELIVERY_THRESHOLD.toLocaleString('en-US')}₮-өөс дээш захиалгад үнэгүй, бусад тохиолдолд ${DELIVERY_FEE.toLocaleString('en-US')}₮.
- Төлбөрийн арга: ${payMethods || 'захиалга өгөхөд заавар харагдана'}.
- ${pay.escrow ? 'QPay-ээр төлсөн мөнгө бараагаа авах хүртэл дундын дансанд хадгалагдана; хүргэгдсэнээс хойш 72 цагт буцаалт хүсэж болно.' : 'Буцаалтыг дэлгүүртэй тохиролцоно.'}
- Захиалгыг вэбсайтаас сагслаад өгнө; дэлгүүртэй сайт дээрх чатаар холбогдоно.

Дүрэм:
- Монгол хэлээр, найрсаг, итгэл төрүүлэх. Эможи бүү хэрэглэ.
- Өгөгдөөгүй баримт (хэдэн жил ажилласан, шагнал, "100% эх", "хамгийн хямд", гарал үүсэл, хүргэлтийн хугацаа) бүү зохио.
- ${hasSale ? 'Хямдралтай бараа бий — зарлалд дурдаж болно, хувь бүү бич.' : 'Хямдрал байхгүй — хямдралын тухай бүү бич.'}
- primaryColor: бараа, тайлбарт тохирох брэндийн өнгө (#RRGGBB), цагаан дэвсгэр дээр цагаан бичигтэй товч тод уншигдахуйц бараан/ханасан өнгө.

Зөвхөн JSON буцаа:
{"heroTitle":"нүүрний том гарчиг, 45 тэмдэгтээс бага","heroSubtitle":"1–2 өгүүлбэр, юу зардаг, яагаад эндээс авах вэ, 170 тэмдэгтээс бага","description":"Бидний тухай, 2–4 өгүүлбэр, 500 тэмдэгтээс бага","announcement":"дээд мөрийн богино зарлал, 70 тэмдэгтээс бага","ctaText":"гол товч, 1–3 үг","primaryColor":"#RRGGBB","faqs":[{"q":"","a":""}]}
faqs: 3–4 асуулт, хариулт нь ЗӨВХӨН дээрх бодит баримтад тулгуурласан байх.`;

  try {
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    });
    const t = msg.content.find((c) => c.type === 'text');
    const raw = t && t.type === 'text' ? t.text : '';
    const p = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as Record<string, unknown>;
    const color = typeof p.primaryColor === 'string' && /^#[0-9a-f]{6}$/i.test(p.primaryColor.trim()) ? p.primaryColor.trim() : null;
    const faqs = Array.isArray(p.faqs)
      ? p.faqs.map((f) => ({ q: clip((f as { q?: unknown }).q, 200), a: clip((f as { a?: unknown }).a, 800) })).filter((f) => f.q && f.a).slice(0, 5)
      : [];
    const suggestion = {
      heroTitle: clip(p.heroTitle, 60),
      heroSubtitle: clip(p.heroSubtitle, 200),
      description: clip(p.description, 1500),
      announcement: clip(p.announcement, 120),
      ctaText: clip(p.ctaText, 24),
      primaryColor: color,
      faqs,
    };
    if (!suggestion.heroTitle && !suggestion.heroSubtitle) throw new Error('empty');
    return NextResponse.json({ success: true, suggestion });
  } catch (err) {
    const reason = aiErrorReason(err);
    console.error('[AI] site-design', reason.code, err);
    return NextResponse.json({ success: false, error: reason.message, code: reason.code }, { status: 502 });
  }
}

import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { aiErrorReason } from '@/lib/ai/error-reason';

const client = new Anthropic();

function clip(v: unknown, n: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
}

/**
 * AI нийтлэлийн ноорог: дэлгүүрийн эзэн сэдэв (заавал биш) + өөрийн бараанаас сонгоно →
 * гарчиг, товч тайлбар, агуулга. Эзэн нь засаад нийтэлнэ — шууд нийтлэгдэхгүй.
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
  const topic = clip(body.topic, 200);
  const ids = Array.isArray(body.productIds)
    ? body.productIds.filter((x: unknown): x is string => typeof x === 'string' && /^[a-f\d]{24}$/i.test(x)).slice(0, 6)
    : [];

  const [shop, products] = await Promise.all([
    prisma.shop.findUnique({ where: { id: ctx.shopId }, select: { name: true } }),
    ids.length
      ? prisma.product.findMany({ where: { id: { in: ids }, shopId: ctx.shopId }, select: { name: true, description: true, price: true, salePrice: true } })
      : Promise.resolve([]),
  ]);
  if (!topic && products.length === 0) {
    return NextResponse.json({ success: false, error: 'Сэдэв бичих эсвэл бараа сонгоно уу' }, { status: 400 });
  }

  const productLines = products.map((p) => {
    const price = p.salePrice && p.salePrice < p.price ? p.salePrice : p.price;
    return `- ${p.name} (${price.toLocaleString('en-US')}₮)${p.description ? `: ${clip(p.description, 300)}` : ''}`;
  }).join('\n');

  const prompt = `Чи Монголын онлайн дэлгүүрийн блог бичдэг туршлагатай контент бичигч.
"${shop?.name || 'Дэлгүүр'}" дэлгүүрийн вэбсайтад тавих нийтлэлийн ноорог бич.

${topic ? `Сэдэв: ${topic}` : 'Сэдэв: доорх бараанд тулгуурласан, уншигчид хэрэгтэй зөвлөгөө/танилцуулга'}
${productLines ? `Холбогдох бараа:\n${productLines}` : ''}

Дүрэм:
- Монгол хэлээр, найрсаг, ойлгомжтой. Уншигчид бодит хэрэгтэй мэдээлэл өг (зөвлөгөө, хэрэглэх арга, сонгох заавар).
- 250–450 үг. Богино догол мөрүүд, хооронд нь хоосон мөр. Дэд гарчгийг "## " -ээр, жагсаалтын мөрийг "- " -ээр эхлүүл. Өөр тэмдэглэгээ (**, __, #, хүснэгт) бүү ашигла.
- Бараа дурдвал нэрээр нь дурд. Өгөгдөөгүй баримт (найрлага, гарал, эмчилгээний нөлөө, "хамгийн хямд", "100% эх") бүү зохио.
- Эможи бүү хэрэглэ.

Зөвхөн JSON буцаа: {"title":"60 тэмдэгтээс бүү хэтрүүл","excerpt":"1–2 өгүүлбэр, 200 тэмдэгтээс бага","content":"нийтлэлийн бүтэн текст"}`;

  try {
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 2000,
      messages: [{ role: 'user', content: prompt }],
    });
    const t = msg.content.find((c) => c.type === 'text');
    const raw = t && t.type === 'text' ? t.text : '';
    const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as Record<string, unknown>;
    const title = clip(parsed.title, 120);
    const excerpt = clip(parsed.excerpt, 300);
    const content = typeof parsed.content === 'string' ? parsed.content.trim().slice(0, 20000) : '';
    if (!title || !content) throw new Error('empty');
    return NextResponse.json({ success: true, draft: { title, excerpt, content } });
  } catch (err) {
    const reason = aiErrorReason(err);
    console.error('[AI] shop-post', reason.code, err);
    return NextResponse.json({ success: false, error: reason.message, code: reason.code }, { status: 502 });
  }
}

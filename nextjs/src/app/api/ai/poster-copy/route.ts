import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getAuthUser } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { aiErrorReason } from '@/lib/ai/error-reason';

const client = new Anthropic();
const SELLER_ROLES = ['affiliate', 'seller', 'agent', 'company', 'auto_dealer', 'service', 'admin', 'superadmin'];

type CopyOption = { headline: string; sub: string; cta: string };

function clip(v: unknown, n: number): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, n) : '';
}

/** AI постерын текст: гарчиг, дэд мөр, уриалга — 3 хувилбар. Зураг нь хөтөч дээр загвараар зурагдана. */
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return NextResponse.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const user = getAuthUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
  if (!SELLER_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: 'Зөвхөн дэлгүүр эзэмшигч, борлуулагч ашиглана' }, { status: 403 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ success: false, error: 'AI тохируулагдаагүй байна' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const name = clip(body.name, 160);
  if (!name) return NextResponse.json({ success: false, error: 'Бараа сонгоно уу' }, { status: 400 });
  const description = clip(body.description, 600);
  const shopName = clip(body.shopName, 80);
  const goal = clip(body.goal, 60);
  const price = Number(body.price) || 0;
  const salePrice = Number(body.salePrice) || 0;
  const discount = salePrice > 0 && salePrice < price ? Math.round((1 - salePrice / price) * 100) : 0;

  const prompt = `Чи Монголын жижиглэн худалдааны туршлагатай копирайтер.
Facebook/Instagram постерт тавих богино монгол текстийн 3 өөр хувилбар бич.

Бараа: ${name}
${description ? `Тайлбар: ${description}` : ''}
${price ? `Үнэ: ${(salePrice && discount ? salePrice : price).toLocaleString('en-US')}₮` : ''}
${discount ? `Хямдрал: -${discount}% (үндсэн үнэ ${price.toLocaleString('en-US')}₮)` : 'Хямдрал байхгүй — хямдралын тухай бүү бич.'}
${shopName ? `Дэлгүүр: ${shopName}` : ''}
${goal ? `Зорилго: ${goal}` : ''}

Дүрэм:
- headline: 2–5 үг, хүчтэй, 28 тэмдэгтээс бүү хэтрүүл.
- sub: 1 өгүүлбэр, 60 тэмдэгтээс бүү хэтрүүл, худалдан авагчийн ашиг тусыг хэл.
- cta: 1–3 үг (жишээ нь "Одоо захиалах").
- Үнэ, хувийг дахин бүү бич (постер дээр тусад нь харагдана).
- Нотлогдоогүй амлалт ("хамгийн хямд", "100% эх", "үнэгүй хүргэлт") бүү бич. Эможи бүү хэрэглэ.

Зөвхөн JSON буцаа: {"options":[{"headline":"","sub":"","cta":""}, ...3]}`;

  try {
    const msg = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 600,
      messages: [{ role: 'user', content: prompt }],
    });
    const t = msg.content.find((c) => c.type === 'text');
    const raw = t && t.type === 'text' ? t.text : '';
    const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { options?: unknown };
    const options: CopyOption[] = (Array.isArray(parsed.options) ? parsed.options : [])
      .map((o) => {
        const r = o as Record<string, unknown>;
        return { headline: clip(r.headline, 40), sub: clip(r.sub, 90), cta: clip(r.cta, 24) };
      })
      .filter((o) => o.headline)
      .slice(0, 3);
    if (!options.length) throw new Error('empty');
    return NextResponse.json({ success: true, options });
  } catch (err) {
    const reason = aiErrorReason(err);
    console.error('[AI] poster-copy', reason.code, err);
    return NextResponse.json({ success: false, error: reason.message, code: reason.code }, { status: 502 });
  }
}

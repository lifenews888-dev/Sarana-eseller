import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { getAuthUser } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { aiErrorReason } from '@/lib/ai/error-reason';

const client = new Anthropic();

const SELLER_ROLES = ['seller', 'agent', 'company', 'auto_dealer', 'service', 'admin', 'superadmin'];

/**
 * Барааны тайлбар + үзүүлэлтийг Claude-аар бичнэ (барааны маягтын "AI-аар бичих" товч).
 * Худалдагчийн оруулсан мэдээллээс илүү баримт зохиохгүй — үнэ, хэмжээ, материалыг мэдэхгүй бол бичихгүй.
 */
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return NextResponse.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const user = getAuthUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
  if (!SELLER_ROLES.includes(user.role)) {
    return NextResponse.json({ success: false, error: 'Зөвхөн дэлгүүр эзэмшигч ашиглана' }, { status: 403 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ success: false, error: 'AI тохируулагдаагүй байна' }, { status: 503 });
  }

  const body = await req.json().catch(() => ({}));
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 200) : '';
  const category = typeof body.category === 'string' ? body.category.slice(0, 80) : '';
  const notes = typeof body.notes === 'string' ? body.notes.slice(0, 1500) : '';
  const price = Number(body.price) || 0;
  const imageUrl = typeof body.imageUrl === 'string' && /^https:\/\//.test(body.imageUrl) ? body.imageUrl : '';
  if (!name) return NextResponse.json({ success: false, error: 'Эхлээд барааны нэрээ бичнэ үү' }, { status: 400 });

  const content: Anthropic.MessageCreateParams['messages'][0]['content'] = [];
  if (imageUrl) content.push({ type: 'image', source: { type: 'url', url: imageUrl } });
  content.push({
    type: 'text',
    text: `Чи Монголын онлайн дэлгүүрийн мэргэжлийн контент бичигч.
Доорх барааны борлуулалтын тайлбарыг монгол хэлээр бич.

Бараа: ${name}
${category ? `Ангилал: ${category}` : ''}
${price ? `Үнэ: ${price.toLocaleString('en-US')}₮` : ''}
${notes ? `Худалдагчийн тэмдэглэл: ${notes}` : ''}
${imageUrl ? 'Барааны зураг хавсаргасан.' : ''}

Дүрэм:
- Зөвхөн өгөгдсөн мэдээлэл болон зурагт харагдаж буй зүйл дээр тулгуурла. Хэмжээ, материал, баталгаа, гарал үүслийг мэдэхгүй бол бүү зохио.
- "Хамгийн шилдэг", "100% эх" гэх мэт нотлогдоогүй амлалт бүү бич.
- Тайлбар: 3–5 өгүүлбэр, худалдан авагчид ямар ашиг тустайг онцол. Эможи бүү хэрэглэ.
- Үзүүлэлт: зурагнаас эсвэл тэмдэглэлээс тодорхой харагдах 0–6 мөр (жишээ нь Өнгө, Төрөл). Мэдэхгүй бол хоосон үлдээ.

Зөвхөн JSON буцаа: {"description":"...","specs":[{"key":"...","value":"..."}]}`,
  });

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 700,
      messages: [{ role: 'user', content }],
    });
    const text = message.content.find((c) => c.type === 'text');
    const raw = text && text.type === 'text' ? text.text : '';
    const json = raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1);
    let description = '';
    let specs: { key: string; value: string }[] = [];
    try {
      const parsed = JSON.parse(json) as { description?: unknown; specs?: unknown };
      description = typeof parsed.description === 'string' ? parsed.description.trim() : '';
      specs = Array.isArray(parsed.specs)
        ? parsed.specs
            .filter((s): s is { key: string; value: string } =>
              !!s && typeof (s as { key?: unknown }).key === 'string' && typeof (s as { value?: unknown }).value === 'string')
            .slice(0, 6)
        : [];
    } catch {
      description = raw.trim();
    }
    if (!description) throw new Error('empty');
    return NextResponse.json({ success: true, description, specs });
  } catch (err) {
    const reason = aiErrorReason(err);
    console.error('[AI] product-description', reason.code, err);
    return NextResponse.json({ success: false, error: reason.message, code: reason.code }, { status: 502 });
  }
}

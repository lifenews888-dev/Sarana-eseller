import { NextRequest, NextResponse } from 'next/server';
import Anthropic from '@anthropic-ai/sdk';
import { prisma } from '@/lib/prisma';
import { getAuthUser } from '@/lib/api-auth';
import { checkRateLimit } from '@/lib/rate-limit';
import { aiErrorReason } from '@/lib/ai/error-reason';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { isValidObjectId } from '@/lib/product-detail';
import { isApprovedAffiliate } from '@/lib/affiliate-kyc';
import { affiliateReadyShopIds } from '@/lib/shop-trust';

const client = new Anthropic();

function clip(v: unknown, n: number): string {
  return typeof v === 'string' ? v.replace(/[ \t]+/g, ' ').trim().slice(0, n) : '';
}

/**
 * POST /api/ai/affiliate-post { productId, tone? }
 * Борлуулагчийн Facebook/Instagram-д тавих бэлэн пост — 2 хувилбар.
 * Барааны мэдээллийг өгөгдлийн сангаас уншина; байхгүй баримт (хямдрал, бэлэг, хугацаа) зохиохгүй.
 * Холбоосыг клиент постын төгсгөлд өөрөө нэмнэ.
 */
export async function POST(req: NextRequest) {
  if (checkRateLimit(req).limited) {
    return NextResponse.json({ success: false, error: 'Хэт олон хүсэлт. Түр хүлээгээд дахин оролдоно уу.' }, { status: 429 });
  }
  const user = getAuthUser(req);
  if (!user) return NextResponse.json({ success: false, error: 'Нэвтрэх шаардлагатай' }, { status: 401 });
  if (!canSeeAffiliateSalesTools(user.role)) {
    return NextResponse.json({ success: false, error: 'Зөвхөн борлуулагч ашиглана' }, { status: 403 });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    return NextResponse.json({ success: false, error: 'AI тохируулагдаагүй байна' }, { status: 503 });
  }

  const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(user.role);
  const prof = isAdmin ? null : await prisma.sellerProfile.findUnique({ where: { userId: user.id }, select: { isActive: true, kycStatus: true } });
  if (!isAdmin && !isApprovedAffiliate(prof)) {
    return NextResponse.json({ success: false, error: 'Борлуулагчийн эрх баталгаажсаны дараа ашиглана' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const productId = typeof body.productId === 'string' ? body.productId : '';
  if (!isValidObjectId(productId)) return NextResponse.json({ success: false, error: 'Бараа буруу' }, { status: 400 });
  const tone = ['friendly', 'short', 'detailed'].includes(body.tone) ? body.tone : 'friendly';

  const product = await prisma.product.findFirst({
    where: { id: productId, isActive: true },
    select: { name: true, description: true, price: true, salePrice: true, stock: true, category: true, metadata: true, shopId: true, allowAffiliate: true },
  }).catch(() => null);
  if (!product) return NextResponse.json({ success: false, error: 'Бараа олдсонгүй' }, { status: 404 });
  if (!product.shopId || !(await affiliateReadyShopIds([product.shopId])).has(product.shopId)) {
    return NextResponse.json({ success: false, error: 'Энэ дэлгүүр борлуулагчдад нээгдээгүй байна' }, { status: 403 });
  }
  if (!product.allowAffiliate) return NextResponse.json({ success: false, error: 'Энэ бараа борлуулагчдад нээгдээгүй' }, { status: 403 });
  const shop = product.shopId ? await prisma.shop.findUnique({ where: { id: product.shopId }, select: { name: true } }).catch(() => null) : null;

  const price = product.salePrice && product.salePrice > 0 && product.salePrice < product.price ? product.salePrice : product.price;
  const meta = (product.metadata && typeof product.metadata === 'object' ? product.metadata : {}) as { specs?: unknown; sections?: unknown };
  const specs = Array.isArray(meta.specs)
    ? (meta.specs as { key?: unknown; value?: unknown }[]).map((s) => `${clip(s?.key, 40)}: ${clip(s?.value, 80)}`).filter((l) => l.length > 3).slice(0, 8).join('\n')
    : '';
  const sections = Array.isArray(meta.sections)
    ? (meta.sections as { title?: unknown; body?: unknown }[]).map((s) => `${clip(s?.title, 40)} — ${clip(s?.body, 300)}`).slice(0, 4).join('\n')
    : '';

  const facts = [
    `Бараа: ${clip(product.name, 160)}`,
    `Үнэ: ${Math.round(price).toLocaleString('en-US')}₮${price < product.price ? ` (хуучин үнэ ${Math.round(product.price).toLocaleString('en-US')}₮)` : ''}`,
    typeof product.stock === 'number' ? `Үлдэгдэл: ${product.stock > 0 ? `${product.stock} ширхэг` : 'дууссан'}` : '',
    shop?.name ? `Дэлгүүр: ${clip(shop.name, 80)}` : '',
    product.description ? `Тайлбар: ${clip(product.description, 900)}` : '',
    specs ? `Үзүүлэлт:\n${specs}` : '',
    sections ? `Нэмэлт мэдээлэл:\n${sections}` : '',
    'Захиалга: eseller.mn-ээр онлайн захиална, хүргэлттэй.',
  ].filter(Boolean).join('\n');

  const style = tone === 'short'
    ? 'Богино: 2–4 мөр.'
    : tone === 'detailed'
      ? 'Дэлгэрэнгүй: 6–10 мөр, гол давуу талыг жагсаалтаар.'
      : 'Найрсаг, ярианы хэлээр: 4–7 мөр.';

  try {
    const message = await client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 1200,
      messages: [{
        role: 'user',
        content: `Чи Монголын онлайн борлуулагчдад Facebook, Instagram пост бичиж өгдөг туслах.
Доорх барааны мэдээлэлд ТУЛГУУРЛАН кирилл монгол хэлээр 2 өөр хувилбар пост бич.

${facts}

Дүрэм:
- ${style}
- Эхний мөр анхаарал татсан байна. 2–4 эможи хэрэглэж болно, хэтрүүлэхгүй.
- Зөвхөн дээрх мэдээлэлд байгаа баримтыг ашигла. Хямдрал, бэлэг, хугацаат урамшуулал, баталгаа, эмчилгээний нөлөө зэргийг ЗОХИОХГҮЙ.
- Үнийг заавал дурд.
- Холбоос, утасны дугаар бичихгүй — холбоосыг борлуулагч өөрөө төгсгөлд нэмнэ. Сүүлийн мөр нь "Захиалах бол доорх холбоосоор 👇" маягийн уриалга байна.
- Markdown (**, #) хэрэглэхгүй. 3–5 hashtag төгсгөлд.

Зөвхөн JSON буцаа: {"posts":["...","..."]}`,
      }],
    });
    const text = message.content.map((c) => (c.type === 'text' ? c.text : '')).join('');
    const m = text.match(/\{[\s\S]*\}/);
    const parsed = m ? JSON.parse(m[0]) as { posts?: unknown } : {};
    const posts = Array.isArray(parsed.posts)
      ? parsed.posts.filter((p): p is string => typeof p === 'string' && p.trim().length > 10).map((p) => p.replace(/\*\*/g, '').trim().slice(0, 1500)).slice(0, 2)
      : [];
    if (posts.length === 0) return NextResponse.json({ success: false, error: 'AI пост бичиж чадсангүй. Дахин оролдоно уу.' }, { status: 502 });
    return NextResponse.json({ success: true, data: { posts } });
  } catch (err) {
    console.error('[ai/affiliate-post]', err);
    const reason = aiErrorReason(err);
    return NextResponse.json({ success: false, error: reason.message, code: reason.code }, { status: 502 });
  }
}

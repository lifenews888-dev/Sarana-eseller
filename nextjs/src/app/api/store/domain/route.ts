import { NextRequest, NextResponse } from 'next/server';
import { promises as dns } from 'dns';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest, json, errorJson } from '@/lib/api-auth';
import { checkShopLimit } from '@/lib/subscription-server';
import { addProjectDomain, ensureShopSubdomain, projectDomainReady, removeProjectDomain, vercelDomainsEnabled } from '@/lib/vercel-domains';

const DOMAIN_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,}$/;
const VERCEL_A = '76.76.21.21';

function normalize(raw: unknown): string {
  return String(raw || '').trim().toLowerCase()
    .replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '').replace(/^www\./, '');
}

/** DNS нь Vercel рүү заасан эсэх (apex: A 76.76.21.21, эсвэл CNAME cname.vercel-dns.com) */
async function dnsPointsToUs(domain: string): Promise<boolean> {
  const cname = await dns.resolveCname(domain).catch(() => [] as string[]);
  if (cname.some((c) => c.toLowerCase().endsWith('vercel-dns.com'))) return true;
  const a = await dns.resolve4(domain).catch(() => [] as string[]);
  return a.includes(VERCEL_A);
}

async function state(shopId: string) {
  const shop = await prisma.shop.findUnique({ where: { id: shopId }, select: { slug: true, storefrontSlug: true } });
  const rec = await prisma.shopDomain.findUnique({ where: { shopId } });
  const limit = await checkShopLimit(shopId, 'custom_domain');
  const slug = shop?.storefrontSlug || shop?.slug || '';
  // slug.eseller.mn-ийг Vercel-д нэмж, ажиллаж байгаа эсэхийг шалгана (null = боломжгүй)
  const subdomainLive = slug ? await ensureShopSubdomain(slug) : null;
  return {
    shopLink: slug ? `https://eseller.mn/s/${slug}` : null,
    subdomain: slug && subdomainLive !== null ? `${slug}.eseller.mn` : null,
    subdomainLive,
    domain: rec?.domain || null,
    verified: rec?.verified || false,
    planAllowed: limit.allowed,
    planReason: limit.allowed ? null : limit.reason,
    autoConnect: vercelDomainsEnabled(),
    dns: { aRecord: VERCEL_A, cname: 'cname.vercel-dns.com' },
  };
}

// GET /api/store/domain — дэлгүүрийн холбоос, дэд домайн, өөрийн домайны төлөв
export async function GET(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  return json(await state(ctx.shopId));
}

// POST /api/store/domain { domain } — өөрийн домайн бүртгэх
export async function POST(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const limit = await checkShopLimit(ctx.shopId, 'custom_domain');
  if (!limit.allowed) return errorJson(limit.reason || 'Багцаа сайжруулна уу', 403);

  const body = await req.json().catch(() => ({}));
  const domain = normalize(body.domain);
  if (!DOMAIN_RE.test(domain) || domain.endsWith('eseller.mn')) return errorJson('Домайн буруу байна (жишээ: mystore.mn)');

  const taken = await prisma.shopDomain.findUnique({ where: { domain } });
  if (taken && taken.shopId !== ctx.shopId) return errorJson('Энэ домайн өөр дэлгүүрт бүртгэлтэй байна', 409);

  const prev = await prisma.shopDomain.findUnique({ where: { shopId: ctx.shopId } });
  if (prev && prev.domain !== domain) {
    await removeProjectDomain(prev.domain);
    await removeProjectDomain(`www.${prev.domain}`);
  }

  await prisma.shopDomain.upsert({
    where: { shopId: ctx.shopId },
    update: { domain, verified: false },
    create: { shopId: ctx.shopId, domain, verified: false },
  });
  if (vercelDomainsEnabled()) {
    for (const d of [domain, `www.${domain}`]) {
      const r = await addProjectDomain(d);
      if (!r.ok) console.error('[domain] vercel add', d, r.error);
    }
  }
  return json(await state(ctx.shopId));
}

// PUT /api/store/domain — DNS шалгаж баталгаажуулах
export async function PUT(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const rec = await prisma.shopDomain.findUnique({ where: { shopId: ctx.shopId } });
  if (!rec) return errorJson('Эхлээд домайнаа оруулна уу', 400);

  const pointed = await dnsPointsToUs(rec.domain);
  const vercelReady = pointed ? await projectDomainReady(rec.domain) : false;
  // Vercel API тохируулаагүй бол DNS зөв ч сайт ажиллахгүй (Vercel төсөлд нэмэгдээгүй) — баталгаажуулахгүй
  const verified = pointed && vercelReady === true;
  if (verified !== rec.verified) {
    await prisma.shopDomain.update({ where: { shopId: ctx.shopId }, data: { verified } });
  }
  return json({ ...(await state(ctx.shopId)), check: { dns: pointed, vercel: vercelReady } });
}

// DELETE /api/store/domain — өөрийн домайныг салгах
export async function DELETE(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const rec = await prisma.shopDomain.findUnique({ where: { shopId: ctx.shopId } });
  if (rec) {
    await removeProjectDomain(rec.domain);
    await removeProjectDomain(`www.${rec.domain}`);
    await prisma.shopDomain.delete({ where: { shopId: ctx.shopId } });
  }
  return json(await state(ctx.shopId));
}

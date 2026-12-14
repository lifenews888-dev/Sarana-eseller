import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isCronAuthorized } from '@/lib/cron-auth';
import { requireAdminDB } from '@/lib/api-auth';
import { addProjectDomain, isSubdomainSlug, listProjectDomains } from '@/lib/vercel-domains';

export const maxDuration = 300;

/**
 * Бүх идэвхтэй дэлгүүрийн slug.eseller.mn дэд хаягийг Vercel төсөлд нэмнэ (нэмэгдээгүйг нь л).
 * Цагт нэг удаа cron-оор ажиллана; админ гараар ч ажиллуулж болно.
 */
export async function GET(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    const admin = await requireAdminDB(req);
    if (admin instanceof NextResponse) return admin;
  }

  const existing = await listProjectDomains();
  if (!existing) return NextResponse.json({ error: 'Vercel API тохируулаагүй эсвэл хандах эрхгүй' }, { status: 503 });

  const shops = await prisma.shop.findMany({
    where: { isBlocked: { not: true } },
    select: { slug: true, storefrontSlug: true },
  });
  const wanted = [...new Set(shops.map((s) => (s.storefrontSlug || s.slug || '').toLowerCase()).filter(isSubdomainSlug))]
    .map((s) => `${s}.eseller.mn`)
    .filter((h) => !existing.has(h));

  // Нэг ажиллалтад 60 хүртэл (Vercel API-ийн хязгаар) — үлдсэнийг дараагийн цагт
  const batch = wanted.slice(0, 60);
  let added = 0;
  const failed: string[] = [];
  for (const host of batch) {
    const r = await addProjectDomain(host);
    if (r.ok) added++; else failed.push(`${host}: ${r.error}`);
  }
  return NextResponse.json({ shops: shops.length, alreadyAdded: existing.size, added, remaining: wanted.length - batch.length, failed: failed.slice(0, 10) });
}

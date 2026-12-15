import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';

// GET /api/admin/fraud?resolved=0|1 — шударга байдлын дохио
export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof Response) return admin;
  const resolved = req.nextUrl.searchParams.get('resolved') === '1';
  const [rows, open] = await Promise.all([
    prisma.fraudFlag.findMany({ where: { resolved }, orderBy: { createdAt: 'desc' }, take: 300 }),
    prisma.fraudFlag.count({ where: { resolved: false } }),
  ]);
  const profileIds = [...new Set(rows.map((r) => r.sellerProfileId).filter((v): v is string => Boolean(v)))];
  const profiles = profileIds.length
    ? await prisma.sellerProfile.findMany({ where: { id: { in: profileIds } }, select: { id: true, username: true, legalName: true } })
    : [];
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return json({
    open,
    rows: rows.map((r) => ({ ...r, seller: r.sellerProfileId ? byId.get(r.sellerProfileId) || null : null })),
  });
}

// POST /api/admin/fraud { id } — хянаж шийдвэрлэсэн гэж тэмдэглэх
export async function POST(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof Response) return admin;
  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === 'string' && /^[a-f0-9]{24}$/i.test(body.id) ? body.id : '';
  if (!id) return errorJson('id буруу');
  await prisma.fraudFlag.update({ where: { id }, data: { resolved: true, resolvedAt: new Date(), resolvedById: admin.id } });
  return json({ ok: true });
}

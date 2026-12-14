import { NextRequest, after } from 'next/server';
import { ensureShopSubdomain } from '@/lib/vercel-domains';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { kycStatusOf } from '@/lib/affiliate-kyc';
import { notifyUser } from '@/lib/notify';

// GET /api/admin/affiliates?status=pending|approved|rejected|none|all — борлуулагчийн өргөдлүүд
export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof Response) return admin;
  const want = req.nextUrl.searchParams.get('status') || 'pending';

  const profiles = await prisma.sellerProfile.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 500,
    select: {
      id: true, userId: true, username: true, displayName: true, legalName: true, registerNumber: true,
      kycStatus: true, kycSubmittedAt: true, kycReviewedAt: true, kycNote: true, payoutInfo: true, isActive: true,
      totalSales: true, totalEarned: true, createdAt: true,
      user: { select: { name: true, email: true, phone: true, phoneVerifiedAt: true, role: true } },
    },
  });
  const counts = { pending: 0, approved: 0, rejected: 0, none: 0 };
  for (const p of profiles) counts[kycStatusOf(p)]++;
  const rows = profiles
    .filter((p) => want === 'all' || kycStatusOf(p) === want)
    .map((p) => ({
      id: p.id,
      username: p.username,
      name: p.user?.name || p.displayName,
      legalName: p.legalName,
      registerNumber: p.registerNumber,
      phone: p.user?.phone || null,
      phoneVerified: Boolean(p.user?.phoneVerifiedAt),
      email: p.user?.email || null,
      bank: p.payoutInfo ? { bankName: p.payoutInfo.bankName, accountNumber: p.payoutInfo.accountNumber, accountHolder: p.payoutInfo.accountHolder } : null,
      status: kycStatusOf(p),
      note: p.kycNote,
      submittedAt: p.kycSubmittedAt,
      reviewedAt: p.kycReviewedAt,
      createdAt: p.createdAt,
    }));
  return json({ rows, counts });
}

// POST /api/admin/affiliates { id, action: 'approve' | 'reject', note? }
export async function POST(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof Response) return admin;
  const body = await req.json().catch(() => ({}));
  const id = typeof body?.id === 'string' && /^[a-f0-9]{24}$/i.test(body.id) ? body.id : '';
  const action = body?.action;
  const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 300) : '';
  if (!id || (action !== 'approve' && action !== 'reject')) return errorJson('id, action шаардлагатай');
  if (action === 'reject' && !note) return errorJson('Татгалзсан шалтгаанаа бичнэ үү');

  const profile = await prisma.sellerProfile.findUnique({
    where: { id },
    select: { id: true, userId: true, username: true, legalName: true, registerNumber: true, payoutInfo: true, user: { select: { role: true, phoneVerifiedAt: true } } },
  });
  if (!profile) return errorJson('Олдсонгүй', 404);

  if (action === 'approve') {
    if (!profile.legalName || !profile.registerNumber || !profile.payoutInfo?.accountNumber) {
      return errorJson('Өргөдөл бүрэн биш (нэр, регистр, данс) — батлах боломжгүй', 409);
    }
    await prisma.sellerProfile.update({
      where: { id },
      data: { kycStatus: 'approved', kycReviewedAt: new Date(), kycReviewedById: admin.id, kycNote: null, isActive: true },
    });
    // Борлуулагчийн дэлгүүрийн хаяг: нэр.eseller.mn (ижил нэртэй дэлгүүр байхгүй бол)
    const clash = await prisma.shop.findFirst({ where: { OR: [{ slug: profile.username }, { storefrontSlug: profile.username }] }, select: { id: true } });
    if (!clash) after(() => ensureShopSubdomain(profile.username).then(() => undefined));
    if (!canSeeAffiliateSalesTools(profile.user?.role)) {
      await prisma.user.update({ where: { id: profile.userId }, data: { role: 'affiliate' } });
    }
    await notifyUser(profile.userId, {
      type: 'affiliate',
      title: '✅ Борлуулагчийн эрх нээгдлээ',
      body: 'Та одоо бараа бүрээс өөрийн холбоосоо авч зарж, шимтгэл олох боломжтой.',
      data: { screen: 'affiliate' },
    }).catch(() => null);
  } else {
    await prisma.sellerProfile.update({
      where: { id },
      data: { kycStatus: 'rejected', kycReviewedAt: new Date(), kycReviewedById: admin.id, kycNote: note },
    });
    await notifyUser(profile.userId, {
      type: 'affiliate',
      title: 'Борлуулагчийн өргөдөл буцаагдлаа',
      body: `Шалтгаан: ${note}. Мэдээллээ засаад дахин илгээнэ үү.`,
      data: { screen: 'affiliate' },
    }).catch(() => null);
  }
  return json({ ok: true });
}

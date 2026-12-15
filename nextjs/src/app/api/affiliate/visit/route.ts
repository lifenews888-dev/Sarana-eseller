import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { isApprovedAffiliate } from '@/lib/affiliate-kyc';

// POST /api/affiliate/visit { code } — борлуулагчийн дэлгүүрт орсон зочинд referral cookie (30 хоног).
// Зөвхөн батлагдсан борлуулагчийн нэрээр; шимтгэлийг захиалга үүсэх үед серверт дахин шалгана.
export async function POST(req: NextRequest) {
  // Зөвхөн eseller.mn ба түүний дэлгүүрийн сайтуудаас (гадны сайт cookie "чихэх"-ээс хамгаална)
  const origin = req.headers.get('origin') || req.headers.get('referer') || '';
  let host = '';
  try { host = new URL(origin).hostname; } catch { host = ''; }
  if (!(host === 'eseller.mn' || host.endsWith('.eseller.mn') || host === req.nextUrl.hostname)) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const code = typeof body?.code === 'string' ? body.code.trim().toLowerCase() : '';
  if (!/^[a-z0-9_.-]{3,40}$/.test(code)) return NextResponse.json({ ok: false }, { status: 400 });
  const profile = await prisma.sellerProfile.findUnique({ where: { username: code }, select: { isActive: true, kycStatus: true } }).catch(() => null);
  if (!profile || !isApprovedAffiliate(profile)) return NextResponse.json({ ok: false }, { status: 404 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set('eseller_ref', code, {
    path: '/',
    maxAge: 30 * 24 * 60 * 60,
    sameSite: 'lax',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
  });
  return res;
}

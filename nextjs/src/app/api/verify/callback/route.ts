import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { checkVerifySignature, isAllowedCallbackIp, refreshVerification } from '@/lib/verifyMn';

// GET /api/verify/callback?ref=... — Verify.MN баталгаажмагц дуудна.
// 1) IP (тохируулсан бол) 2) x-verify-signature HMAC 3) төлвийг API-аас дахин шалгана.
// 3 секундэд 2xx буцаах ёстой.
export async function GET(req: NextRequest) {
  if (!isAllowedCallbackIp(req)) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const url = new URL(req.url);
  if (!checkVerifySignature(`${url.pathname}${url.search}`, req.headers.get('x-verify-signature'))) {
    return NextResponse.json({ error: 'invalid signature' }, { status: 401 });
  }

  const ref = url.searchParams.get('ref') || '';
  if (!/^[0-9a-f]{32}$/.test(ref)) return NextResponse.json({ ok: true });
  const rec = await prisma.phoneVerification.findUnique({ where: { ref }, select: { id: true } });
  if (rec) await refreshVerification(rec.id);
  return NextResponse.json({ ok: true });
}

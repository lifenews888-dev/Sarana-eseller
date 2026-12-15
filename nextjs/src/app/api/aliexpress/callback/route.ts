import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { aeExchangeCode, aeVerifyState } from '@/lib/aliexpress-ds'

// AliExpress OAuth-ийн буцах хаяг: админ AliExpress бүртгэлээрээ зөвшөөрсний дараа энд ирнэ.
// state-ийг апп нууцаар баталгаажуулдаг тул гаднаас хуурамч код суулгах боломжгүй.
export async function GET(req: NextRequest) {
  const back = (q: string) => NextResponse.redirect(new URL(`/dashboard/admin/integrations?aliexpress=${q}`, req.nextUrl.origin))
  const code = req.nextUrl.searchParams.get('code') || ''
  const adminId = aeVerifyState(req.nextUrl.searchParams.get('state') || '')
  if (!adminId) return back('error&reason=state')
  if (!code) return back('error&reason=denied')
  try {
    const a = await aeExchangeCode(code)
    await prisma.adminLog.create({ data: { adminId, action: 'aliexpress.connect', note: a.account || undefined } }).catch(() => null)
    return back('connected')
  } catch (e) {
    console.error('[AliExpress] token create failed:', e instanceof Error ? e.message : e)
    return back(`error&reason=${encodeURIComponent((e instanceof Error ? e.message : 'token').slice(0, 120))}`)
  }
}

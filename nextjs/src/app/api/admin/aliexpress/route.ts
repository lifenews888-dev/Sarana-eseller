import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { json, errorJson, requireAdminDB } from '@/lib/api-auth'
import { aeAuthStatus, aeAuthorizeUrl, aeConfigured, aeDisconnect } from '@/lib/aliexpress-ds'

function siteOrigin(req: NextRequest) {
  return (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/+$/, '')
}

// GET /api/admin/aliexpress — албан ёсны AliExpress холболтын төлөв (токен хэзээ ч буцаахгүй)
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req)
  if (auth instanceof Response) return auth
  return json({ ...(await aeAuthStatus()), callbackUrl: `${siteOrigin(req)}/api/aliexpress/callback` })
}

// POST { action: 'connect' } → AliExpress-ийн нэвтрэх хуудасны хаяг | { action: 'disconnect' }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req)
  if (auth instanceof Response) return auth
  const b = await req.json().catch(() => ({}))
  if (b.action === 'connect') {
    if (!aeConfigured()) return errorJson('Эхлээд App Key, App Secret-ээ хадгалаад «Шинэчлэх» дарна уу')
    return json({ url: aeAuthorizeUrl(`${siteOrigin(req)}/api/aliexpress/callback`, auth.id) })
  }
  if (b.action === 'disconnect') {
    await aeDisconnect()
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'aliexpress.disconnect' } }).catch(() => null)
    return json({ disconnected: true })
  }
  return errorJson('Үйлдэл буруу')
}

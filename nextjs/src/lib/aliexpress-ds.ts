// AliExpress-ийн албан ёсны Open Platform — Dropshipping API (гуравдагч зуучгүй, AliExpress-ээс шууд).
// Апп түлхүүр (ALIEXPRESS_APP_KEY/SECRET) зөвхөн Vercel env-д байна. AliExpress бүртгэлийн OAuth токен
// тогтмол шинэчлэгддэг тул өгөгдлийн санд ЗӨВХӨН шифрлэгдсэн хэлбэрээр (апп нууцаас гаргасан түлхүүрээр) хадгалагдана.
import crypto from 'crypto'
import { prisma } from '@/lib/prisma'

const SYNC_URL = 'https://api-sg.aliexpress.com/sync'
const REST_URL = 'https://api-sg.aliexpress.com/rest'
const AUTHORIZE_URL = 'https://api-sg.aliexpress.com/oauth/authorize'
export const AE_AUTH_CONFIG_KEY = 'aliexpress_ds_auth'

const appKey = () => process.env.ALIEXPRESS_APP_KEY || ''
const appSecret = () => process.env.ALIEXPRESS_APP_SECRET || ''
/** Хүргэлтийн улс (үнэ, хүргэх хоног үүгээр тооцогдоно) */
export const aeShipTo = () => (process.env.ALIEXPRESS_SHIP_TO || 'MN').toUpperCase().slice(0, 2)

export function aeConfigured(): boolean {
  return !!(appKey() && appSecret())
}

export class AeError extends Error {
  constructor(message: string, public code?: string) { super(message) }
}

// ── Гарын үсэг: параметрүүдийг нэрээр (ASCII) эрэмбэлж нэр+утга залгаад HMAC-SHA256, том үсгийн hex.
//    Системийн (/auth/...) дуудлагад API замыг урд нь залгана.
export function aeSign(params: Record<string, string>, secret: string, apiPath = ''): string {
  const base = apiPath + Object.keys(params)
    .filter((k) => k !== 'sign' && params[k] !== '' && params[k] != null)
    .sort()
    .map((k) => k + params[k])
    .join('')
  return crypto.createHmac('sha256', secret).update(base, 'utf8').digest('hex').toUpperCase()
}

function toStr(v: unknown): string {
  if (v == null) return ''
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

async function post(url: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams(params).toString()
  const res = await fetch(`${url}?${qs}`, { method: 'POST', signal: AbortSignal.timeout(15000) })
  const body = (await res.json().catch(() => null)) as Record<string, unknown> | null
  if (!body) throw new AeError(`AliExpress ${res.status} — хариу уншигдсангүй`)
  const er = body.error_response as Record<string, unknown> | undefined
  if (er) throw new AeError(`AliExpress: ${toStr(er.msg || er.sub_msg || er.code)}`, toStr(er.code))
  // Системийн (токен) дуудлага алдааг шууд талбараар буцаадаг
  if (body.code && body.code !== '0' && body.message) throw new AeError(`AliExpress: ${toStr(body.message)}`, toStr(body.code))
  if (!res.ok) throw new AeError(`AliExpress ${res.status}`)
  return body
}

/** Бизнес API (method=...) — /sync гарцаар */
export async function aeCall(method: string, biz: Record<string, unknown>, session?: string | null) {
  if (!aeConfigured()) throw new AeError('NOT_CONFIGURED')
  const params: Record<string, string> = {
    method,
    app_key: appKey(),
    sign_method: 'sha256',
    timestamp: String(Date.now()),
    format: 'json',
    v: '2.0',
  }
  if (session) params.session = session
  for (const [k, v] of Object.entries(biz)) if (v != null && v !== '') params[k] = toStr(v)
  params.sign = aeSign(params, appSecret())
  return post(SYNC_URL, params)
}

/** Системийн API (/auth/token/...) — /rest гарцаар, замыг гарын үсэгт оруулна */
async function aeSystem(path: string, biz: Record<string, string>) {
  if (!aeConfigured()) throw new AeError('NOT_CONFIGURED')
  const params: Record<string, string> = { app_key: appKey(), sign_method: 'sha256', timestamp: String(Date.now()), ...biz }
  params.sign = aeSign(params, appSecret(), path)
  return post(`${REST_URL}${path}`, params)
}

// ── Токен хадгалалт (шифрлэгдсэн) ─────────────────────────────────────────

type AeAuth = { accessToken: string; refreshToken: string; expiresAt: number; refreshExpiresAt: number; account?: string; connectedAt: string }

function cipherKey() {
  return crypto.createHash('sha256').update(`eseller-ae-token:${appSecret()}`).digest()
}
function encrypt(data: AeAuth): string {
  const iv = crypto.randomBytes(12)
  const c = crypto.createCipheriv('aes-256-gcm', cipherKey(), iv)
  const ct = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join(':')
}
function decrypt(raw: string): AeAuth | null {
  try {
    const [v, iv, tag, ct] = raw.split(':')
    if (v !== 'v1') return null
    const d = crypto.createDecipheriv('aes-256-gcm', cipherKey(), Buffer.from(iv, 'base64'))
    d.setAuthTag(Buffer.from(tag, 'base64'))
    return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8'))
  } catch {
    return null
  }
}

let cache: { auth: AeAuth | null; at: number } | null = null

async function loadAuth(): Promise<AeAuth | null> {
  if (cache && Date.now() - cache.at < 60_000) return cache.auth
  const row = await prisma.platformConfig.findUnique({ where: { key: AE_AUTH_CONFIG_KEY } }).catch(() => null)
  const auth = row ? decrypt(row.value) : null
  cache = { auth, at: Date.now() }
  return auth
}
async function saveAuth(auth: AeAuth) {
  const value = encrypt(auth)
  await prisma.platformConfig.upsert({
    where: { key: AE_AUTH_CONFIG_KEY },
    update: { value },
    create: { key: AE_AUTH_CONFIG_KEY, value, updatedAt: new Date() },
  })
  cache = { auth, at: Date.now() }
}
export async function aeDisconnect() {
  await prisma.platformConfig.deleteMany({ where: { key: AE_AUTH_CONFIG_KEY } })
  cache = { auth: null, at: Date.now() }
}

function authFromToken(t: Record<string, unknown>, prev?: AeAuth | null): AeAuth {
  const now = Date.now()
  const num = (v: unknown) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0)
  const accessToken = toStr(t.access_token)
  if (!accessToken) throw new AeError('AliExpress токен өгсөнгүй')
  return {
    accessToken,
    refreshToken: toStr(t.refresh_token) || prev?.refreshToken || '',
    expiresAt: num(t.expire_time) || (num(t.expires_in) ? now + num(t.expires_in) * 1000 : now + 24 * 3600_000),
    refreshExpiresAt: num(t.refresh_token_valid_time) || (num(t.refresh_expires_in) ? now + num(t.refresh_expires_in) * 1000 : prev?.refreshExpiresAt || 0),
    account: toStr(t.account || t.user_nick) || prev?.account,
    connectedAt: prev?.connectedAt || new Date().toISOString(),
  }
}

/** OAuth код → токен (админ AliExpress бүртгэлээ холбосны дараа) */
export async function aeExchangeCode(code: string) {
  const t = await aeSystem('/auth/token/create', { code })
  const auth = authFromToken(t)
  await saveAuth(auth)
  return auth
}

/** Хүчинтэй access token; дуусах дөхсөн бол автоматаар шинэчилнэ. Холбогдоогүй бол null. */
export async function aeSession(): Promise<string | null> {
  if (!aeConfigured()) return null
  const auth = await loadAuth()
  if (!auth) return null
  if (auth.expiresAt - Date.now() > 60 * 60_000) return auth.accessToken
  if (auth.refreshToken && (!auth.refreshExpiresAt || auth.refreshExpiresAt > Date.now())) {
    try {
      const next = authFromToken(await aeSystem('/auth/token/refresh', { refresh_token: auth.refreshToken }), auth)
      await saveAuth(next)
      return next.accessToken
    } catch (e) {
      console.error('[AliExpress] token refresh failed:', e instanceof Error ? e.message : e)
    }
  }
  return auth.expiresAt > Date.now() ? auth.accessToken : null
}

/** Админд харуулах төлөв — токен өөрөө хэзээ ч гарахгүй */
export async function aeAuthStatus() {
  const auth = aeConfigured() ? await loadAuth() : null
  return {
    appConfigured: aeConfigured(),
    connected: !!auth && (auth.expiresAt > Date.now() || (!!auth.refreshToken && (!auth.refreshExpiresAt || auth.refreshExpiresAt > Date.now()))),
    account: auth?.account || null,
    expiresAt: auth ? new Date(auth.expiresAt).toISOString() : null,
    refreshExpiresAt: auth?.refreshExpiresAt ? new Date(auth.refreshExpiresAt).toISOString() : null,
    shipTo: aeShipTo(),
  }
}

// ── OAuth state (CSRF хамгаалалт) ──────────────────────────────────────────

export function aeAuthorizeUrl(redirectUri: string, adminId: string) {
  const ts = String(Date.now())
  const sig = crypto.createHmac('sha256', appSecret()).update(`${adminId}.${ts}`).digest('hex').slice(0, 32)
  const state = `${adminId}.${ts}.${sig}`
  const q = new URLSearchParams({ response_type: 'code', force_auth: 'true', redirect_uri: redirectUri, client_id: appKey(), state })
  return `${AUTHORIZE_URL}?${q}`
}
export function aeVerifyState(state: string): string | null {
  const [adminId, ts, sig] = String(state || '').split('.')
  if (!adminId || !ts || !sig) return null
  if (!(Date.now() - Number(ts) < 30 * 60_000)) return null
  const want = crypto.createHmac('sha256', appSecret()).update(`${adminId}.${ts}`).digest('hex').slice(0, 32)
  if (want.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig))) return null
  return adminId
}

// ── Хариуны бүтэц: simplify=false үед массив нь { item_name: [...] } дотор ирдэг ──

function list(v: unknown): Record<string, unknown>[] {
  if (Array.isArray(v)) return v as Record<string, unknown>[]
  if (v && typeof v === 'object') {
    const vals = Object.values(v as Record<string, unknown>)
    if (vals.length === 1 && Array.isArray(vals[0])) return vals[0] as Record<string, unknown>[]
  }
  return []
}
const https = (u: unknown) => { const s = toStr(u).trim(); return !s ? '' : s.startsWith('//') ? `https:${s}` : s }
const money = (v: unknown) => { const n = parseFloat(toStr(v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0 }

export type AeSearchItem = {
  supplierId: string; name: string; supplierPrice: number; supplierCurrency: string; images: string[];
  supplierUrl: string; rating: number; orders: number
}

/** Түлхүүр үгээр хайх (aliexpress.ds.text.search) */
export async function aeSearch(keyword: string, page = 1): Promise<AeSearchItem[]> {
  const session = await aeSession()
  if (!session) throw new AeError('NOT_CONNECTED')
  const r = await aeCall('aliexpress.ds.text.search', {
    keyWord: keyword,
    local: 'en_US',
    countryCode: aeShipTo(),
    currency: 'USD',
    pageSize: 20,
    pageIndex: page,
  }, session)
  const resp = (r.aliexpress_ds_text_search_response || r) as Record<string, unknown>
  const data = (resp.data || {}) as Record<string, unknown>
  if (!resp.data && (resp.msg || resp.code)) throw new AeError(`AliExpress: ${toStr(resp.msg || resp.code)}`)
  const products = data.products
  const items = list(products && typeof products === 'object' && !Array.isArray(products)
    ? (products as Record<string, unknown>).selection_search_product ?? products
    : products)
  return items.map((it) => {
    const currency = toStr((it.originMinPrice as Record<string, unknown> | undefined)?.currencyCode) || 'USD'
    return {
      supplierId: toStr(it.itemId),
      name: toStr(it.title),
      supplierPrice: money(it.targetSalePrice || it.salePrice || it.targetOriginalPrice || it.originalPrice),
      supplierCurrency: it.targetSalePrice ? 'USD' : currency,
      images: it.itemMainPic ? [https(it.itemMainPic)] : [],
      supplierUrl: https(it.itemUrl) || `https://www.aliexpress.com/item/${toStr(it.itemId)}.html`,
      rating: money(it.score) || (money(it.evaluateRate) ? Math.round(money(it.evaluateRate) / 20 * 10) / 10 : 0),
      orders: Math.round(money(it.orders)),
    }
  }).filter((p) => p.supplierId && p.name && p.supplierPrice > 0)
}

export type AeProduct = {
  id: string; title: string; images: string[]; currency: string; minPrice: number;
  stock: number | null; deliveryDays: number | null; available: boolean; status: string; url: string
}

/** Барааны бодит мэдээлэл (aliexpress.ds.product.get) — үнэ, нөөц, хүргэх хоног */
export async function aeProduct(productId: string): Promise<AeProduct> {
  const session = await aeSession()
  if (!session) throw new AeError('NOT_CONNECTED')
  const r = await aeCall('aliexpress.ds.product.get', {
    product_id: productId,
    ship_to_country: aeShipTo(),
    target_currency: 'USD',
    target_language: 'EN',
  }, session)
  const resp = (r.aliexpress_ds_product_get_response || {}) as Record<string, unknown>
  const res = (resp.result || null) as Record<string, unknown> | null
  if (!res) throw new AeError(`AliExpress: ${toStr(resp.rsp_msg || 'бараа олдсонгүй')}`)
  const base = (res.ae_item_base_info_dto || {}) as Record<string, unknown>
  const media = (res.ae_multimedia_info_dto || {}) as Record<string, unknown>
  const logistics = (res.logistics_info_dto || {}) as Record<string, unknown>
  const skus = list(res.ae_item_sku_info_dtos)
  const prices = skus.map((s) => money(s.offer_sale_price) || money(s.sku_price)).filter((n) => n > 0)
  const stocks = skus.map((s) => Number(s.sku_available_stock ?? s.s_k_u_available_stock ?? s.ipm_sku_stock)).filter((n) => Number.isFinite(n))
  const stock = stocks.length ? stocks.reduce((a, b) => a + b, 0) : null
  const status = toStr(base.product_status_type)
  const days = Number(logistics.delivery_time)
  return {
    id: toStr(base.product_id) || productId,
    title: toStr(base.subject),
    images: toStr(media.image_urls).split(';').map(https).filter(Boolean).slice(0, 10),
    currency: toStr(skus[0]?.currency_code) || 'USD',
    minPrice: prices.length ? Math.min(...prices) : 0,
    stock,
    deliveryDays: Number.isFinite(days) && days > 0 ? Math.round(days) : null,
    available: (!status || status === 'onSelling') && prices.length > 0 && stock !== 0,
    status: status || 'unknown',
    url: `https://www.aliexpress.com/item/${productId}.html`,
  }
}

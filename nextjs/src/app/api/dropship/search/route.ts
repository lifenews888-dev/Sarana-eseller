import { NextRequest, NextResponse } from 'next/server'
import { requireSeller } from '@/lib/api-auth'
import { shippingDaysFrom } from '@/lib/dropship'
import { aeConfigured, aeSearch, aeSession } from '@/lib/aliexpress-ds'

/** Хуучин, төлбөртэй гуравдагч үйлчилгээ — албан ёсны AliExpress холбогдоогүй үед л ашиглагдана */
async function searchAliExpressRapid(keyword: string, page = 1) {
  if (!process.env.RAPIDAPI_KEY) throw new Error('NOT_CONFIGURED')
  const res = await fetch(
    `https://aliexpress-datahub.p.rapidapi.com/item_search_3?q=${encodeURIComponent(keyword)}&page=${page}`,
    {
      headers: {
        'x-rapidapi-host': 'aliexpress-datahub.p.rapidapi.com',
        'x-rapidapi-key': process.env.RAPIDAPI_KEY || '',
      },
      signal: AbortSignal.timeout(10000),
    },
  )
  if (!res.ok) throw new Error('AliExpress API алдаа')
  return res.json()
}

async function searchCJDropshipping(keyword: string) {
  if (!process.env.CJ_EMAIL || !process.env.CJ_PASSWORD) throw new Error('NOT_CONFIGURED')
  const authRes = await fetch(
    'https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: process.env.CJ_EMAIL || '',
        password: process.env.CJ_PASSWORD || '',
      }),
    },
  )
  const auth = await authRes.json()
  const token = auth.data?.accessToken
  if (!token) throw new Error('CJ auth алдаа')

  const res = await fetch(
    `https://developers.cjdropshipping.com/api2.0/v1/product/list?productName=${encodeURIComponent(keyword)}&pageNum=1&pageSize=20`,
    { headers: { 'CJ-Access-Token': token } },
  )
  return res.json()
}

type AliItem = {
  itemId?: string | number; title?: string; subject?: string; price?: string | number;
  sku?: { def?: { promotionPrice?: string | number; price?: string | number } };
  image?: string; itemUrl?: string; quantity?: number; averageStarRate?: number; averageStar?: number;
  sales?: number; totalOrders?: number;
}
type AliEntry = AliItem & { item?: AliItem; delivery?: { deliveryDays?: string } }
type CjItem = { pid?: string; productName?: string; sellPrice?: string | number; productImage?: string; inventory?: number; logisticsTime?: string }
type DropshipSearchItem = Record<string, unknown>

export async function GET(req: NextRequest) {
  // Төлбөртэй API — зөвхөн нэвтэрсэн дэлгүүр эзэн хайна
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth

  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim().slice(0, 100)
  const source = searchParams.get('source') || 'aliexpress'
  const page = Math.min(20, Math.max(1, parseInt(searchParams.get('page') || '1') || 1))

  if (!q) return NextResponse.json({ error: 'Хайлтын үг оруулна уу' }, { status: 400 })
  if (source !== 'aliexpress' && source !== 'cj') {
    return NextResponse.json({ error: 'Энэ нийлүүлэгч одоогоор холбогдоогүй' }, { status: 400 })
  }

  try {
    let products: DropshipSearchItem[] = []

    if (source === 'aliexpress' && aeConfigured() && await aeSession()) {
      // Албан ёсны AliExpress Dropshipping API — үнэгүй, AliExpress-ээс шууд
      products = (await aeSearch(q, page)).map((p) => ({
        ...p,
        supplierName: 'aliexpress',
        // Хайлтын хариунд нөөц, хүргэлт ирдэггүй — импортлох үед барааны дэлгэрэнгүйгээс бодитоор авна
        supplierStock: null,
        shipping: 'Импортлох үед тодорхойлогдоно',
        shippingDays: null,
        official: true,
      }))
    } else if (source === 'aliexpress') {
      if (aeConfigured() && !process.env.RAPIDAPI_KEY) throw new Error('NOT_CONNECTED')
      const data = await searchAliExpressRapid(q, page)
      const items =
        data.result?.resultList ||
        data.result?.items ||
        data.resultList ||
        data.items ||
        []

      products = (items as AliEntry[]).map((entry) => {
        const item = entry.item || entry
        const delivery = entry.delivery || {}
        const shipping = delivery.deliveryDays || null
        return {
          supplierId: String(item.itemId || ''),
          supplierName: 'aliexpress',
          name: item.title || item.subject || '',
          supplierPrice: parseFloat(String(
            item.sku?.def?.promotionPrice ||
            item.sku?.def?.price ||
            item.price || 0)
          ),
          supplierCurrency: 'USD',
          images: item.image
            ? [item.image.startsWith('http') ? item.image : `https:${item.image}`]
            : [],
          supplierUrl: item.itemUrl
            ? (item.itemUrl.startsWith('http') ? item.itemUrl : `https:${item.itemUrl}`)
            : `https://www.aliexpress.com/item/${item.itemId}.html`,
          // Нийлүүлэгч нөөцөө хэлээгүй бол таамаглахгүй
          supplierStock: typeof item.quantity === 'number' ? item.quantity : null,
          rating: item.averageStarRate || item.averageStar || 0,
          orders: item.sales || item.totalOrders || 0,
          shipping: shipping || 'Хугацаа тодорхойгүй',
          shippingDays: shippingDaysFrom(shipping),
        }
      }).filter((p) => p.supplierId && p.name && p.supplierPrice > 0)

    } else {
      const data = await searchCJDropshipping(q)
      products = ((data.data?.list || []) as CjItem[]).map((item) => ({
        supplierId: item.pid,
        supplierName: 'cj',
        name: item.productName,
        supplierPrice: parseFloat(String(item.sellPrice || 0)),
        supplierCurrency: 'USD',
        images: item.productImage ? [item.productImage] : [],
        supplierUrl: `https://cjdropshipping.com/product/${item.pid}.html`,
        supplierStock: typeof item.inventory === 'number' ? item.inventory : null,
        shipping: item.logisticsTime || 'Хугацаа тодорхойгүй',
        shippingDays: shippingDaysFrom(item.logisticsTime),
      }))
    }

    return NextResponse.json({ products, source, query: q })

  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err)
    console.error('Dropship search error:', message)
    // Хуурамч/жишээ бараа хэзээ ч буцаахгүй — бодит алдааг хэлнэ
    if (message === 'NOT_CONNECTED') {
      return NextResponse.json({ error: 'AliExpress-ийн албан ёсны холболт эцэслэгдээгүй байна (админ AliExpress бүртгэлээ холбоно)', products: [] }, { status: 503 })
    }
    if (message === 'NOT_CONFIGURED') {
      return NextResponse.json({ error: `${source === 'cj' ? 'CJ Dropship' : 'AliExpress'}-ийн холболт тохируулаагүй байна`, products: [] }, { status: 503 })
    }
    return NextResponse.json({ error: 'Нийлүүлэгчийн хайлт түр ажиллахгүй байна. Дараа дахин оролдоно уу.', products: [] }, { status: 502 })
  }
}

import { NextRequest, NextResponse } from 'next/server'
import { requireSeller } from '@/lib/api-auth'
import { prisma } from '@/lib/prisma'
import { getUsdRate } from '@/lib/fx'
import { getPlatformFeePct } from '@/lib/platform-fee'
import { landedCost, sanitizeLanded } from '@/lib/landed-cost'
import { productKindOf, readPreorder } from '@/lib/product-kind'
import { DROPSHIP_FROM } from '@/lib/dropship'
import { aeConfigured, aeProduct, aeSession } from '@/lib/aliexpress-ds'

// POST — dropship барааны үнэ/нөөц sync хийх
export async function POST(req: NextRequest) {
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth

  const shop = await prisma.shop.findFirst({ where: { userId: auth.id } })
  if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 })

  const dropships = await prisma.dropshipProduct.findMany({
    where: { product: { userId: auth.id }, autoSync: true },
    include: { product: true },
  })

  const usdRate = await getUsdRate()
  if (!usdRate) return NextResponse.json({ error: 'Ханш авч чадсангүй — үнэ шинэчлэгдсэнгүй' }, { status: 502 })
  let synced = 0
  let errors = 0
  let paused = 0
  // Албан ёсны AliExpress холбогдсон бол нийлүүлэгчийн одоогийн үнэ, төлөвийг шууд татна
  const aeLive = aeConfigured() && !!(await aeSession())
  const feePct = await getPlatformFeePct()

  for (const d of dropships) {
    try {
      await prisma.dropshipProduct.update({
        where: { id: d.id },
        data: { syncStatus: 'syncing' },
      })

      const meta = (d.product.metadata && typeof d.product.metadata === 'object' ? d.product.metadata : {}) as Record<string, unknown>
      if (aeLive && d.supplierName === 'aliexpress') {
        const live = await aeProduct(d.supplierId)
        if (!live.available) {
          // Нийлүүлэгч зогсоосон/дууссан бараа зарагдах ёсгүй — түр нууна, буцаж гарвал автоматаар сэргээнэ
          await prisma.product.update({ where: { id: d.productId }, data: { isActive: false, metadata: { ...meta, supplierPaused: true } } })
          await prisma.dropshipProduct.update({
            where: { id: d.id },
            data: { syncStatus: 'error', lastSyncAt: new Date(), syncError: 'AliExpress дээр зарагдахаа больсон — бараа түр нуугдлаа', supplierStock: 0 },
          })
          paused++
          continue
        }
        if (live.currency === 'USD' && live.minPrice > 0) {
          d.supplierPrice = live.minPrice
          await prisma.dropshipProduct.update({ where: { id: d.id }, data: { supplierPrice: live.minPrice, supplierStock: live.stock ?? 0 } })
        }
        if (meta.supplierPaused) {
          delete meta.supplierPaused
          await prisma.product.update({ where: { id: d.productId }, data: { isActive: !d.product.adminBlocked, metadata: meta as object } })
          d.product.metadata = meta as typeof d.product.metadata
        }
      }

      // Импортлох үеийн буух өртгийн тохиргоогоор шинэ ханшаар дахин тооцно; хуучин импорт — хуучин томьёогоор
      const sd = (d.supplierData && typeof d.supplierData === 'object' ? d.supplierData : {}) as Record<string, unknown>
      const saved = sd.landed && typeof sd.landed === 'object' ? sd.landed as Record<string, unknown> : null
      let costMnt: number
      let newPrice: number
      if (saved && d.supplierCurrency === 'USD') {
        const calc = landedCost({ ...sanitizeLanded(saved, { supplierPrice: d.supplierPrice, usdRate }), platformFeePct: feePct })
        costMnt = calc.landed
        newPrice = calc.sellPrice
      } else {
        costMnt = d.supplierCurrency === 'USD' ? Math.round(d.supplierPrice * usdRate) : Math.round(d.supplierPrice)
        newPrice = Math.round(costMnt * (1 + d.profitMargin / 100))
      }

      await prisma.product.update({
        where: { id: d.productId },
        // Нөөцийг нийлүүлэгчээс хуулахгүй: dropship бараа "Захиалгаар" төрлийнх (хуучин импортыг хөрвүүлнэ)
        data: {
          price: newPrice,
          ...(productKindOf(d.product) !== 'PRE_ORDER' || !readPreorder(d.product.metadata)
            ? {
                entityType: 'PRE_ORDER',
                stock: null,
                metadata: {
                  ...((d.product.metadata && typeof d.product.metadata === 'object' ? d.product.metadata : {}) as Record<string, unknown>),
                  preorder: { days: 30, from: DROPSHIP_FROM },
                  dropship: true,
                },
              }
            : {}),
        },
      })

      await prisma.dropshipProduct.update({
        where: { id: d.id },
        data: {
          syncStatus: 'success',
          lastSyncAt: new Date(),
          syncError: null,
          supplierData: {
            ...((d.supplierData as Record<string, unknown>) || {}),
            usdRate,
            costMnt,
            lastRateUpdate: new Date().toISOString(),
          },
        },
      })

      synced++
    } catch (e: unknown) {
      await prisma.dropshipProduct.update({
        where: { id: d.id },
        data: { syncStatus: 'error', syncError: (e instanceof Error ? e.message : String(e)) },
      })
      errors++
    }
  }

  return NextResponse.json({ synced, errors, paused, total: dropships.length, usdRate, liveSupplierPrices: aeLive })
}

// GET — dropship барааны жагсаалт
export async function GET(req: NextRequest) {
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth

  const products = await prisma.dropshipProduct.findMany({
    where: { product: { userId: auth.id } },
    include: { product: true },
    orderBy: { createdAt: 'desc' },
  })

  return NextResponse.json({ products })
}

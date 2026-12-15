import { NextRequest, NextResponse } from 'next/server'
import { requireSeller } from '@/lib/api-auth'
import { prisma } from '@/lib/prisma'
import { getUsdRate } from '@/lib/fx'
import { landedCost, sanitizeLanded } from '@/lib/landed-cost'
import { productKindOf, readPreorder } from '@/lib/product-kind'
import { DROPSHIP_FROM } from '@/lib/dropship'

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

  for (const d of dropships) {
    try {
      await prisma.dropshipProduct.update({
        where: { id: d.id },
        data: { syncStatus: 'syncing' },
      })

      // Импортлох үеийн буух өртгийн тохиргоогоор шинэ ханшаар дахин тооцно; хуучин импорт — хуучин томьёогоор
      const sd = (d.supplierData && typeof d.supplierData === 'object' ? d.supplierData : {}) as Record<string, unknown>
      const saved = sd.landed && typeof sd.landed === 'object' ? sd.landed as Record<string, unknown> : null
      let costMnt: number
      let newPrice: number
      if (saved && d.supplierCurrency === 'USD') {
        const calc = landedCost(sanitizeLanded(saved, { supplierPrice: d.supplierPrice, usdRate }))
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

  return NextResponse.json({ synced, errors, total: dropships.length, usdRate })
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

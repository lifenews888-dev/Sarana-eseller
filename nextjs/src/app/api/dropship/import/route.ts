import { NextRequest, NextResponse } from 'next/server'
import { requireSeller } from '@/lib/api-auth'
import { prisma } from '@/lib/prisma'
import { sanitizeImageUrls } from '@/lib/image-url'
import { getPublicProductQualityIssue } from '@/lib/product-visibility'
import { getUsdRate } from '@/lib/fx'
import { getPlatformFeePct } from '@/lib/platform-fee'
import { landedCost, sanitizeLanded } from '@/lib/landed-cost'
import { getCargoConfig } from '@/lib/cargo'
import { brandRiskReason, cleanDropshipTitle, shippingDaysFrom, DROPSHIP_FROM } from '@/lib/dropship'
import { aeConfigured, aeProduct, aeSession, type AeProduct } from '@/lib/aliexpress-ds'

export async function POST(req: NextRequest) {
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth

  const {
    supplierId,
    supplierName,
    supplierUrl,
    name,
    supplierPrice,
    supplierCurrency,
    images,
    supplierStock,
    profitMargin = 40,
    category,
    description,
    shipping,
    shippingDays,
    landed: landedRaw,
  } = await req.json()
  const productName = typeof name === 'string' ? cleanDropshipTitle(name) : ''
  const productDescription = typeof description === 'string' ? description : ''

  if (!supplierId || !supplierName || !productName) {
    return NextResponse.json({ error: 'Мэдээлэл дутуу' }, { status: 400 })
  }
  if (!['aliexpress', 'cj'].includes(String(supplierName)) || String(supplierId).startsWith('demo-')) {
    return NextResponse.json({ error: 'Энэ нийлүүлэгчийн барааг импортлох боломжгүй' }, { status: 400 })
  }
  const brandIssue = brandRiskReason(productName)
  if (brandIssue) return NextResponse.json({ error: brandIssue }, { status: 400 })

  // Албан ёсны AliExpress холбогдсон бол үнэ, нөөц, хүргэх хоногийг хөтчөөс биш AliExpress-ээс шууд авна
  let official: AeProduct | null = null
  if (supplierName === 'aliexpress' && aeConfigured() && await aeSession()) {
    try {
      official = await aeProduct(String(supplierId))
    } catch (e) {
      return NextResponse.json({ error: `AliExpress-ээс барааны мэдээлэл авч чадсангүй: ${e instanceof Error ? e.message : 'алдаа'}` }, { status: 502 })
    }
    if (!official.available) {
      return NextResponse.json({ error: 'Энэ бараа AliExpress дээр одоогоор зарагдахгүй байна (дууссан эсвэл зогссон)' }, { status: 400 })
    }
    if (official.currency !== 'USD') {
      return NextResponse.json({ error: 'AliExpress USD-ээр үнэ өгсөнгүй — дахин оролдоно уу' }, { status: 502 })
    }
  }

  const numericSupplierPrice = official ? official.minPrice : Number(supplierPrice)
  const numericProfitMargin = Number(profitMargin)
  const cleanImages = sanitizeImageUrls(official && official.images.length ? official.images : images)

  if (!Number.isFinite(numericSupplierPrice) || numericSupplierPrice <= 0) {
    return NextResponse.json({ error: 'Invalid supplier price' }, { status: 400 })
  }

  const shop = await prisma.shop.findFirst({ where: { userId: auth.id } })
  if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 })

  // Аль хэдийн импортлогдсон эсэх шалгах
  const existing = await prisma.dropshipProduct.findFirst({
    where: { supplierId, supplierName, product: { userId: auth.id } },
    include: { product: true },
  })
  if (existing) {
    return NextResponse.json({
      error: `"${existing.product.name}" нэртэйгээр аль хэдийн нэмэгдсэн`,
      existingProductId: existing.productId,
    }, { status: 409 })
  }

  // Үнэ: "Монголд буух өртөг" (бараа + тээвэр/карго + гааль + НӨАТ + ханшийн нөөц) дээр ашиг, шимтгэл
  if (supplierCurrency && supplierCurrency !== 'USD') {
    return NextResponse.json({ error: 'Одоогоор зөвхөн USD үнэтэй барааг импортлоно' }, { status: 400 })
  }
  const usdRate = await getUsdRate()
  if (!usdRate) return NextResponse.json({ error: 'Ханш авч чадсангүй — түр хүлээгээд дахин оролдоно уу' }, { status: 502 })
  const legacyMargin = Number.isFinite(numericProfitMargin) ? numericProfitMargin : 30
  const params = sanitizeLanded(
    landedRaw && typeof landedRaw === 'object' ? landedRaw : { marginPct: legacyMargin },
    { supplierPrice: numericSupplierPrice, usdRate },
  )
  const calc = landedCost({ ...params, platformFeePct: await getPlatformFeePct() })
  const margin = params.marginPct
  const costMnt = calc.landed
  const sellPrice = calc.sellPrice
  const qualityIssue = getPublicProductQualityIssue({
    name: productName,
    description: productDescription,
    price: sellPrice,
    images: cleanImages,
    isActive: true,
    isDemo: false,
  })

  if (qualityIssue) {
    return NextResponse.json({
      error: 'Product does not meet public marketplace quality requirements',
      qualityIssue,
    }, { status: 400 })
  }

  // Бараа үүсгэх
  // Гадаадаас захиалж ирүүлэх бараа — "Захиалгаар" төрөл, бодит ирэх хоногтой (хүргэлтийн амлалт үүгээр тооцогдоно)
  // Нийлүүлэгчээс Хятадын агуулах хүртэл + карго (Хятад → УБ)
  const transit = (await getCargoConfig().catch(() => null))?.transitDays ?? 7
  const supplierDays = official?.deliveryDays || Number(shippingDays) || shippingDaysFrom(shipping)
  const days = Math.min(180, Math.max(1, supplierDays + transit))
  const product = await prisma.product.create({
    data: {
      name: productName,
      description: productDescription,
      price: sellPrice,
      images: cleanImages,
      stock: null,
      entityType: 'PRE_ORDER',
      metadata: { preorder: { days, from: DROPSHIP_FROM }, dropship: true },
      userId: auth.id,
      shopId: shop.id,
      isActive: true,
      category: category || 'dropship',
      ...(params.affiliatePct > 0 ? { allowAffiliate: true, affiliateCommission: params.affiliatePct } : {}),
    },
  })

  // Dropship мэдээлэл холбох
  const dropship = await prisma.dropshipProduct.create({
    data: {
      productId: product.id,
      supplierName,
      supplierId,
      supplierUrl: official?.url || supplierUrl || '',
      supplierPrice: numericSupplierPrice,
      supplierCurrency: supplierCurrency || 'USD',
      supplierStock: official ? (official.stock ?? 0) : typeof supplierStock === 'number' ? supplierStock : 0,
      profitMargin: margin,
      syncStatus: 'success',
      lastSyncAt: new Date(),
      supplierShipping: params.supplierShippingUsd,
      supplierData: { costMnt, usdRate, source: official ? 'aliexpress-official' : 'client', landed: { ...params, supplierPrice: undefined, usdRate: undefined }, breakdown: calc, importedAt: new Date().toISOString() },
    },
  })

  return NextResponse.json({ success: true, product, dropship, costMnt, sellPrice, usdRate, days, breakdown: calc })
}

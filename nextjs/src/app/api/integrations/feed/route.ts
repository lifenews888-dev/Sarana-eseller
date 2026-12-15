import { NextRequest, NextResponse } from 'next/server'
import { requireSeller } from '@/lib/api-auth'
import { syncShopFeed } from '@/lib/feed-sync'
import { prisma } from '@/lib/prisma'

// PUT — Feed URL тохируулах

export async function PUT(req: NextRequest) {
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth

  const { feedUrl, feedType, feedInterval } = await req.json()

  const shop = await prisma.shop.findFirst({ where: { userId: auth.id } })
  if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 })

  const integration = await prisma.storeIntegration.upsert({
    where:  { shopId: shop.id },
    create: { shopId: shop.id, feedUrl, feedType, feedInterval: feedInterval || 60 },
    update: { feedUrl, feedType, feedInterval: feedInterval || 60 },
  })

  return NextResponse.json({ integration })
}

// POST — Feed-с бараа sync хийх
export async function POST(req: NextRequest) {
  const auth = requireSeller(req)
  if (auth instanceof NextResponse) return auth
  const shop = await prisma.shop.findFirst({ where: { userId: auth.id }, select: { id: true } })
  if (!shop) return NextResponse.json({ error: 'Дэлгүүр олдсонгүй' }, { status: 404 })
  try {
    const r = await syncShopFeed(shop.id)
    return NextResponse.json({ success: true, synced: r.created + r.updated, ...r })
  } catch (e: unknown) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400 })
  }
}

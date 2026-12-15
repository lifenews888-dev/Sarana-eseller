import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { requireAdminDB } from '@/lib/api-auth'
import { clampFeePct, DEFAULT_PLATFORM_FEE_PCT } from '@/lib/platform-fee'

export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req)
  if (admin instanceof NextResponse) return admin

  let settings = await prisma.systemSettings.findFirst({
    where: { key: 'main' },
  })

  if (!settings) {
    settings = await prisma.systemSettings.create({
      data: { key: 'main' },
    })
  }

  return NextResponse.json(settings)
}

export async function PUT(req: NextRequest) {
  const admin = await requireAdminDB(req)
  if (admin instanceof NextResponse) return admin

  const body = await req.json()

  const settings = await prisma.systemSettings.upsert({
    where: { key: 'main' },
    update: {
      // Шимтгэлийг «Шимтгэл» хуудас (/api/admin/commission) удирдана — энд өөрчлөхгүй
      storeMinCommission: body.storeMinCommission,
      storeMaxCommission: body.storeMaxCommission,
      listingMinCommission: body.listingMinCommission,
      listingMaxCommission: body.listingMaxCommission,
      partnerPlatformFee: body.partnerPlatformFee,
      partnerAgentMin: body.partnerAgentMin,
      partnerAgentMax: body.partnerAgentMax,
      vatThreshold: body.vatThreshold,
      vatWarningThreshold: body.vatWarningThreshold,
      vatRate: body.vatRate,
      cityTaxRate: body.cityTaxRate,
      incomeTaxRate: body.incomeTaxRate,
    },
    create: {
      key: 'main',
      ...body,
      platformFee: clampFeePct(body?.platformFee) ?? DEFAULT_PLATFORM_FEE_PCT,
    },
  })

  return NextResponse.json(settings)
}

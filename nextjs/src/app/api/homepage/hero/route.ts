import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// GET /api/homepage/hero — нүүр хуудасны идэвхтэй hero баннерууд (нийтийн).
// Нүүр хуудас ISR (60с) + Next-ийн router cache-ээс болж хуучин (зураггүй) слайд
// харагдахаас сэргийлж HeroVideoSlider үүнийг клиент талд дахин уншина.
export async function GET() {
  try {
    const banners = await prisma.heroBanner.findMany({
      where: { isActive: true },
      orderBy: { order: 'asc' },
      select: {
        id: true, title: true, subtitle: true, videoUrl: true, imageUrl: true,
        buttonText: true, buttonLink: true, badge: true, color: true, gradient: true,
      },
    });
    return NextResponse.json(banners, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Баннер уншиж чадсангүй' }, { status: 500, headers: { 'Cache-Control': 'no-store' } });
  }
}

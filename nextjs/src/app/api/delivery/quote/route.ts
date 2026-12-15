import { NextRequest, NextResponse } from 'next/server';
import { priceOrder, OrderPricingError } from '@/lib/order-pricing';

// POST /api/delivery/quote { items, district } — checkout дээр хүргэлтийн үнэ, хугацааг серверийн дүрмээр харуулна
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  try {
    const priced = await priceOrder({ items: body?.items, district: body?.district });
    return NextResponse.json({
      success: true,
      data: { fee: priced.deliveryFee, days: priced.deliveryDays, zone: priced.deliveryZone, subtotal: priced.subtotal },
    });
  } catch (e) {
    if (e instanceof OrderPricingError) return NextResponse.json({ success: false, error: e.message }, { status: e.status });
    throw e;
  }
}

export const runtime = 'nodejs';

import { NextResponse } from 'next/server';
import { getMarketplaceItems } from '@/lib/storefront-data';

export async function GET() {
  try {
    const items = await getMarketplaceItems(60);
    return NextResponse.json({
      success: true,
      data: { items, total: items.length, hasMore: false },
      // Also return as "products" for store page compatibility
      products: items,
    });
  } catch (e: unknown) {
    console.error('MARKETPLACE ERROR:', (e as Error).message);
    return NextResponse.json({
      success: true,
      data: { items: [], total: 0, hasMore: false },
      products: [],
    });
  }
}

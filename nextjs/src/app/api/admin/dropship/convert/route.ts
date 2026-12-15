import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, requireAdminDB } from '@/lib/api-auth';
import { productKindOf, readPreorder } from '@/lib/product-kind';
import { DROPSHIP_FROM } from '@/lib/dropship';

// POST /api/admin/dropship/convert — хуучин импортолсон dropship барааг "Захиалгаар" (30 хоног) болгож,
// нийлүүлэгчээс хуулсан / таамагласан нөөцийг арилгана. Давтан ажиллуулахад аюулгүй.
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof NextResponse) return auth;

  const rows = await prisma.dropshipProduct.findMany({ include: { product: true } });
  let converted = 0;
  for (const d of rows) {
    if (!d.product) continue;
    if (productKindOf(d.product) === 'PRE_ORDER' && readPreorder(d.product.metadata)) continue;
    const meta = (d.product.metadata && typeof d.product.metadata === 'object' ? d.product.metadata : {}) as Record<string, unknown>;
    await prisma.product.update({
      where: { id: d.productId },
      data: { entityType: 'PRE_ORDER', stock: null, metadata: { ...meta, preorder: { days: 30, from: DROPSHIP_FROM }, dropship: true } },
    });
    converted++;
  }
  return json({ total: rows.length, converted });
}

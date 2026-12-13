import { NextRequest } from 'next/server';
import type { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { calculateTax, EBARIMT_ISSUED_STATUS } from '@/lib/ebarimt';
import { ok, fail } from '@/lib/api-envelope';
import { getAuthUser } from '@/lib/api-auth';

type ReceiptLine = {
  name: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
};

type ReceiptOrderExtras = {
  buyerTIN?: string | null;
};

function jsonRecord(value: Prisma.JsonValue): Record<string, Prisma.JsonValue> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, Prisma.JsonValue>
    : null;
}

function jsonString(value: Prisma.JsonValue | undefined): string | undefined {
  return typeof value === 'string' && value.trim() ? value : undefined;
}

function jsonNumber(value: Prisma.JsonValue | undefined, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function receiptLineFromOrderItem(item: Prisma.JsonValue): ReceiptLine {
  const record = jsonRecord(item);
  const name = jsonString(record?.name) || jsonString(record?.title) || 'Бараа';
  const qty = jsonNumber(record?.qty ?? record?.quantity, 1);
  const unitPrice = jsonNumber(record?.price, 0);

  return {
    name,
    qty,
    unitPrice,
    totalPrice: unitPrice * qty,
  };
}

function receiptLinesToJson(items: ReceiptLine[]): Prisma.InputJsonArray {
  return items.map((item) => ({
    name: item.name,
    qty: item.qty,
    unitPrice: item.unitPrice,
    totalPrice: item.totalPrice,
  }));
}

// GET /api/orders/:id/receipt
// еБаримт: МТА-тай жинхэнэ холболт хийгдэх хүртэл баримт ОЛГОХГҮЙ — зөвхөн
// { issued: false } болон татварын задаргааг буцаана. Хуурамч баримтын дугаар,
// сугалаа үүсгэхгүй. Зөвхөн захиалгын эзэн эсвэл админ харна.
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = getAuthUser(request);
    if (!auth) return fail('Нэвтрэх шаардлагатай', 401);

    const { id: orderId } = await params;
    if (!/^[0-9a-f]{24}$/.test(orderId)) return fail('Захиалга олдсонгүй', 404);

    const isAdmin = ['admin', 'superadmin', 'super_admin'].includes(auth.role);
    const order = await prisma.order.findFirst({
      where: { id: orderId, ...(isAdmin ? {} : { userId: auth.id }) },
    });
    if (!order) return fail('Захиалга олдсонгүй', 404);

    // Жинхэнэ (МТА-аас олгогдсон) баримт л буцаана. Өмнөх хуурамч бичлэгүүд 'SUCCESS' төлөвтэй.
    const issued = await prisma.taxReceipt.findFirst({
      where: { orderId, status: EBARIMT_ISSUED_STATUS },
    });
    if (issued) return ok({ ...issued, issued: true });

    const orderData = order as typeof order & ReceiptOrderExtras;
    const items: ReceiptLine[] = order.items.map(receiptLineFromOrderItem);
    const totalAmount = items.reduce((sum, item) => sum + item.totalPrice, 0) || order.total || 0;
    if (items.length === 0) {
      items.push({ name: 'Захиалга', qty: 1, unitPrice: totalAmount, totalPrice: totalAmount });
    }
    const tax = calculateTax(totalAmount);

    return ok({
      issued: false,
      orderId,
      amount: totalAmount,
      vatAmount: tax.vat,
      cityTax: tax.cityTax,
      buyerTIN: orderData.buyerTIN || null,
      items: receiptLinesToJson(items),
      createdAt: order.createdAt,
      message: 'еБаримт хараахан олгогдоогүй байна. Татварын системтэй холболт хийгдмэгц энэ захиалгын баримт олгогдоно.',
    });
  } catch (error: unknown) {
    console.error('еБаримт алдаа:', error);
    return fail('Баримтын мэдээлэл авахад алдаа гарлаа', 500);
  }
}

/**
 * Шууд төлбөр — худалдан авагч мөнгөө ДЭЛГҮҮРИЙН өөрийн данс эсвэл QPay QR руу шилжүүлнэ.
 * eseller мөнгө хадгалахгүй, дамжуулахгүй (дундын данс нээгдэхгүй).
 *
 *   pending (төлбөр хүлээж буй)
 *     → худалдан авагч "Шилжүүлсэн"            : buyerPaidAt
 *     → дэлгүүр "Төлбөр хүлээн авлаа"          : status confirmed, paymentConfirmedAt
 *       (эсвэл "Төлбөр ирээгүй"               : buyerPaidAt цэвэрлэнэ)
 *
 * eseller-ийн шимтгэл, борлуулагчийн комиссыг дэлгүүрээс тусад нь тооцож авна.
 */
import { isValidPublicImageUrl } from '@/lib/image-url';

export const DIRECT_PAYMENT_METHOD = 'direct';

export const MN_BANKS = [
  'Хаан банк',
  'Голомт банк',
  'Худалдаа хөгжлийн банк',
  'Төрийн банк',
  'Хас банк',
  'Богд банк',
  'Капитрон банк',
  'Ариг банк',
  'Тээвэр хөгжлийн банк',
  'Үндэсний хөрөнгө оруулалтын банк',
  'Чингис хаан банк',
  'М банк',
] as const;

export interface ShopPaymentInfoInput {
  bankName?: string | null;
  accountNumber?: string | null;
  accountHolder?: string | null;
  qpayQrUrl?: string | null;
  note?: string | null;
  taxId?: string | null;
  vatPayer?: boolean | null;
}

export interface ShopPaymentInfoData {
  bankName: string | null;
  accountNumber: string | null;
  accountHolder: string | null;
  qpayQrUrl: string | null;
  note: string | null;
  taxId: string | null;
  vatPayer: boolean | null;
  updatedAt: Date;
}

const clean = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

/** Дэлгүүрийн оруулсан мэдээллийг шалгаж цэвэрлэнэ. Алдаатай бол { error }. */
export function parseShopPaymentInfo(body: unknown): { data: ShopPaymentInfoData } | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const bankName = clean(b.bankName, 60);
  const accountNumber = clean(b.accountNumber, 40).replace(/[\s-]/g, '');
  const accountHolder = clean(b.accountHolder, 120);
  const qpayQrUrl = clean(b.qpayQrUrl, 500);
  const note = clean(b.note, 300);
  const taxId = clean(b.taxId, 20).replace(/\s/g, '');

  if (accountNumber && !/^[0-9A-Za-z]{6,34}$/.test(accountNumber)) {
    return { error: 'Дансны дугаар буруу байна' };
  }
  if (accountNumber && (!bankName || !accountHolder)) {
    return { error: 'Банк болон данс эзэмшигчийн нэрийг бөглөнө үү' };
  }
  if (qpayQrUrl && !isValidPublicImageUrl(qpayQrUrl)) {
    return { error: 'QPay QR зургийн холбоос буруу байна' };
  }

  return {
    data: {
      bankName: bankName || null,
      accountNumber: accountNumber || null,
      accountHolder: accountHolder || null,
      qpayQrUrl: qpayQrUrl || null,
      note: note || null,
      taxId: taxId || null,
      vatPayer: typeof b.vatPayer === 'boolean' ? b.vatPayer : null,
      updatedAt: new Date(),
    },
  };
}

type InfoLike = { accountNumber?: string | null; bankName?: string | null; accountHolder?: string | null; qpayQrUrl?: string | null } | null | undefined;

/** Дэлгүүр шууд төлбөр хүлээн авах боломжтой эсэх (данс эсвэл QR). */
export function hasDirectPayment(info: InfoLike): boolean {
  if (!info) return false;
  return Boolean((info.accountNumber && info.bankName && info.accountHolder) || info.qpayQrUrl);
}

/** Худалдан авагчид харуулах хэсэг (ТТД, НӨАТ төлөгч эсэхийг харуулахгүй). */
export function publicPaymentInfo(info: (NonNullable<InfoLike> & { note?: string | null }) | null | undefined) {
  if (!info || !hasDirectPayment(info)) return null;
  return {
    bankName: info.bankName || null,
    accountNumber: info.accountNumber || null,
    accountHolder: info.accountHolder || null,
    qpayQrUrl: info.qpayQrUrl || null,
    note: info.note || null,
  };
}

/** Гүйлгээний утга — дэлгүүр орлогоо захиалгатай тулгахад. */
export function paymentReference(order: { id: string; orderNumber: string | null }): string {
  return order.orderNumber || order.id.slice(-6).toUpperCase();
}

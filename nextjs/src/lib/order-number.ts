import { randomBytes } from 'crypto';
import { prisma } from '@/lib/prisma';

// Төөрөгдүүлэх үсэг (0/O, 1/I/L) хассан цагаан толгой
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

function randomCode(len: number): string {
  const bytes = randomBytes(len);
  let out = '';
  for (let i = 0; i < len; i++) out += ALPHABET[bytes[i] % ALPHABET.length];
  return out;
}

/**
 * Захиалга бүрт давтагдашгүй trackingCode.
 * Order.trackingCode нь @unique — MongoDB-д хоосон (null) утгатай хоёр дахь захиалга үүсэхэд
 * unique индекс зөрчигдөж захиалга огт үүсэхгүй (500) байсан.
 */
export function newTrackingCode(): string {
  return `ES${randomCode(10)}`;
}

/**
 * Захиалгын дугаар: ORD-YYMMDD-XXXX. Өмнө нь `count + 1` байсан тул зэрэг захиалгад давхардаж,
 * худалдан авагч гүйлгээний утгад бичихэд аль захиалга болох нь тодорхойгүй болох эрсдэлтэй байв.
 */
export async function nextOrderNumber(): Promise<string> {
  const d = new Date(Date.now() + 8 * 3600 * 1000); // Улаанбаатарын цаг
  const ymd = `${String(d.getUTCFullYear()).slice(2)}${String(d.getUTCMonth() + 1).padStart(2, '0')}${String(d.getUTCDate()).padStart(2, '0')}`;
  for (let i = 0; i < 5; i++) {
    const candidate = `ORD-${ymd}-${randomCode(4)}`;
    const exists = await prisma.order.findFirst({ where: { orderNumber: candidate }, select: { id: true } });
    if (!exists) return candidate;
  }
  return `ORD-${ymd}-${randomCode(6)}`;
}

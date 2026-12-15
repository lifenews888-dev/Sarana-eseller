/** Жолоочийн баталгаажуулалт — төлөв, шалгалт, худалдан авагчийн мэдээллийг нуух */
import { prisma } from '@/lib/prisma';

export type DriverStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'suspended';

export const DRIVER_STATUS_LABEL: Record<DriverStatus, string> = {
  none: 'Өргөдөл өгөөгүй',
  pending: 'Хянагдаж байна',
  approved: 'Баталгаажсан',
  rejected: 'Татгалзсан',
  suspended: 'Түр зогсоосон',
};

export const VEHICLE_TYPES: Record<string, string> = {
  car: 'Суудлын машин',
  motorbike: 'Мотоцикл',
  bicycle: 'Унадаг дугуй',
  foot: 'Явганаар',
};

/** Тээврийн хэрэгсэлтэй бол жолооны үнэмлэх, улсын дугаар заавал */
export const NEEDS_LICENSE = new Set(['car', 'motorbike']);

export const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];

export function driverStatusOf(p: { status?: string | null } | null | undefined): DriverStatus {
  const s = p?.status;
  return s === 'pending' || s === 'approved' || s === 'rejected' || s === 'suspended' ? s : 'none';
}

export async function getDriverStatus(userId: string): Promise<DriverStatus> {
  const p = await prisma.driverProfile.findUnique({ where: { userId }, select: { status: true } }).catch(() => null);
  return driverStatusOf(p);
}

/** Улсын дугаар: 4 тоо + 3 кирилл үсэг (жишээ: 1234УБА) */
export function normalizePlate(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/[\s-]+/g, '').toUpperCase();
  return /^\d{4}[А-ЯӨҮЁ]{3}$/.test(s) ? s : null;
}

/** Жолооны үнэмлэхийн дугаар: үсэг, тоо 6–12 тэмдэгт */
export function normalizeLicense(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, '').toUpperCase();
  return /^[0-9A-ZА-ЯӨҮЁ]{6,12}$/.test(s) ? s : null;
}

/** Захиалга авахаас өмнө: нэрийн эхний үсэг, дүүрэг л харагдана — утас, гудамж, байр нуугдана */
export function maskName(name?: string | null): string {
  const n = (name || '').trim();
  return n ? `${n.charAt(0)}.` : 'Худалдан авагч';
}

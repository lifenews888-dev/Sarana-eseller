/** Борлуулагчийн баталгаажуулалтын төлөв ба шалгалтууд (сервер, клиент хоёуланд хэрэглэнэ) */
export type KycStatus = 'none' | 'pending' | 'approved' | 'rejected';

export function kycStatusOf(profile: { kycStatus?: string | null } | null | undefined): KycStatus {
  const s = profile?.kycStatus;
  return s === 'pending' || s === 'approved' || s === 'rejected' ? s : 'none';
}

export function isApprovedAffiliate(profile: { kycStatus?: string | null; isActive?: boolean | null } | null | undefined): boolean {
  return Boolean(profile?.isActive) && kycStatusOf(profile) === 'approved';
}

/** Монгол улсын иргэний регистр: 2 кирилл үсэг + 8 оронтой тоо (жишээ: УБ99112233) */
export function normalizeRegisterNumber(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, '').toUpperCase();
  return /^[А-ЯӨҮЁ]{2}\d{8}$/.test(s) ? s : null;
}

export function maskRegister(r?: string | null): string {
  if (!r) return '';
  return `${r.slice(0, 2)}••••${r.slice(-2)}`;
}

export const KYC_LABEL: Record<KycStatus, string> = {
  none: 'Өргөдөл өгөөгүй',
  pending: 'Хянагдаж байна',
  approved: 'Баталгаажсан',
  rejected: 'Татгалзсан',
};

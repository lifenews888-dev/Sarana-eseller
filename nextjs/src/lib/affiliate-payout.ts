import { prisma } from '@/lib/prisma';
import { flagFraud } from '@/lib/fraud-guard';

const acctKey = (v?: string | null) => (v || '').replace(/\s+/g, '');

/**
 * Энэ дансыг өөр борлуулагч (хүлээгдэж буй эсвэл батлагдсан, мөн солих хүсэлтээрээ) ашиглаж байна уу.
 * Нэг дансаар олон борлуулагчийн шимтгэлийг төвлөрүүлэх оролдлогыг хаана.
 */
export async function bankUsedByOther(userId: string, accountNumber: string): Promise<{ id: string } | null> {
  const acct = acctKey(accountNumber);
  if (!acct) return null;
  const others = await prisma.sellerProfile.findMany({
    where: { NOT: { userId }, kycStatus: { in: ['pending', 'approved'] } },
    select: { id: true, payoutInfo: true, pendingPayout: true },
    take: 5000,
  });
  return others.find((p) => acctKey(p.payoutInfo?.accountNumber) === acct || acctKey(p.pendingPayout?.accountNumber) === acct) || null;
}

export async function rejectDuplicateBank(userId: string, accountNumber: string): Promise<string | null> {
  const dup = await bankUsedByOther(userId, accountNumber);
  if (!dup) return null;
  await flagFraud({
    kind: 'duplicate_bank', severity: 'high', userId, sellerProfileId: dup.id,
    detail: `Өөр борлуулагчийн дансаар (${acctKey(accountNumber).slice(-4)}) бүртгүүлэх/солихыг оролдсон`,
  });
  return 'Энэ дансыг өөр борлуулагч ашиглаж байна. Өөрийн нэр дээрх дансаа оруулна уу.';
}

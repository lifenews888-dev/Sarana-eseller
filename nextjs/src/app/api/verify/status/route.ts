import { NextRequest } from 'next/server';
import { ok, fail } from '@/lib/api-envelope';
import { refreshVerification } from '@/lib/verifyMn';

// GET /api/verify/status?id= — клиент 3 секунд тутам асууна.
// PENDING үед Verify.MN-ээс шалгаж DB-г шинэчилнэ (callback ирээгүй ч ажиллана).
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') || '';
  if (!/^[0-9a-f]{24}$/.test(id)) return fail('id буруу', 400);
  const rec = await refreshVerification(id);
  if (!rec) return fail('Олдсонгүй', 404);
  return ok({ status: rec.status, expiresAt: rec.expiresAt.toISOString() });
}

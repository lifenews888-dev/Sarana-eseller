import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, requireAdminDB } from '@/lib/api-auth';
import { runSelfTest } from '@/lib/self-test';

export const maxDuration = 60;

// POST /api/admin/self-test — мөнгөний урсгалын бүрэн шалгалт (тест бичлэг үүсгээд устгана)
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const result = await runSelfTest();
  await prisma.adminLog.create({
    data: { adminId: auth.id, action: 'system.self_test', after: { ok: result.ok, failed: result.steps.filter((s) => !s.ok).map((s) => s.step) }, note: result.cleanup },
  }).catch(() => null);
  return json(result);
}

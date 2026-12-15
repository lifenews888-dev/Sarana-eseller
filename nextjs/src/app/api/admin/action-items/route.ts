import { NextRequest } from 'next/server';
import { json, requireAdminDB } from '@/lib/api-auth';
import { getAdminActionItems } from '@/lib/admin-action-items';

// GET /api/admin/action-items — админы хүлээгдэж буй ажил, дутуу тохиргоо
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  return json(await getAdminActionItems());
}

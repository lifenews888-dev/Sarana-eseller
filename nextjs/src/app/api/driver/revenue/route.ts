import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireDriver, json } from '@/lib/api-auth';

// GET /api/driver/revenue — жолоочийн хүргэлтийн тоо (бодит).
// Өмнө нь бүх хүргэгдсэн захиалгыг уншиж, байхгүй delivery.driverId талбараар шүүн,
// захиалгын дүнгийн 10%-ийг "орлого" гэж зохиож харуулдаг байв.
export async function GET(req: NextRequest) {
  const user = await requireDriver(req);
  if (user instanceof NextResponse) return user;

  const now = new Date(Date.now() + 8 * 3600 * 1000); // Улаанбаатарын цаг
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 8 * 3600 * 1000);
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 8 * 3600 * 1000);

  const [todayDelivered, monthDelivered, totalDelivered, active] = await Promise.all([
    prisma.order.count({ where: { driverId: user.id, status: 'delivered', updatedAt: { gte: today } } }),
    prisma.order.count({ where: { driverId: user.id, status: 'delivered', updatedAt: { gte: monthStart } } }),
    prisma.order.count({ where: { driverId: user.id, status: 'delivered' } }),
    prisma.order.count({ where: { driverId: user.id, status: { in: ['delivering', 'handed_to_driver'] } } }),
  ]);

  return json({ todayDelivered, monthDelivered, totalDelivered, active });
}

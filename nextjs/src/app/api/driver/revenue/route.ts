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

  // Бодит хөлс: хүргэлтийн төлбөр − платформын шимтгэл (захиалга бүрт бүртгэгдсэнээр)
  const [monthRows, wallet] = await Promise.all([
    prisma.order.findMany({ where: { driverId: user.id, status: 'delivered', updatedAt: { gte: monthStart }, driverFee: { gt: 0 } }, select: { driverFee: true, driverCommission: true } }),
    prisma.wallet.findUnique({ where: { userId: user.id }, select: { balance: true, pending: true } }),
  ]);
  const monthEarned = monthRows.reduce((s, o) => s + (o.driverFee || 0) - (o.driverCommission || 0), 0);

  return json({
    todayDelivered, monthDelivered, totalDelivered, active,
    monthEarned,
    balance: Math.round(wallet?.balance || 0),
    pending: Math.round(wallet?.pending || 0),
  });
}

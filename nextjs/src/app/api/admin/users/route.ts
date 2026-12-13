import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAdminDB } from '@/lib/api-auth';

const ADMIN_ROLES = ['admin', 'superadmin', 'super_admin'];
const SUPER_ROLES = ['superadmin', 'super_admin'];
// Админ самбараас оноож болох үүргүүд. superadmin-ийг энд оноохгүй.
const ASSIGNABLE_ROLES = ['buyer', 'seller', 'affiliate', 'delivery', 'admin'];

// GET /api/admin/users — list all users
export async function GET(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;

  const { searchParams } = new URL(req.url);
  const role = searchParams.get('role');
  const search = searchParams.get('q');
  const page = parseInt(searchParams.get('page') || '1');
  const limit = 20;

  const where: Record<string, unknown> = {};
  if (role === 'admin') where.role = { in: ADMIN_ROLES };
  else if (role && role !== 'all') where.role = role;
  if (search) {
    where.OR = [
      { name: { contains: search, mode: 'insensitive' } },
      { email: { contains: search, mode: 'insensitive' } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: { id: true, name: true, email: true, role: true, phone: true, avatar: true, isActive: true, createdAt: true },
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.user.count({ where }),
  ]);

  // Role breakdown
  const breakdown = {
    buyer: await prisma.user.count({ where: { role: 'buyer' } }),
    seller: await prisma.user.count({ where: { role: 'seller' } }),
    affiliate: await prisma.user.count({ where: { role: 'affiliate' } }),
    delivery: await prisma.user.count({ where: { role: 'delivery' } }),
    admin: await prisma.user.count({ where: { role: { in: ADMIN_ROLES } } }),
  };

  return NextResponse.json({ users, total, page, breakdown });
}

// PATCH /api/admin/users — update user role/block
export async function PATCH(req: NextRequest) {
  const admin = await requireAdminDB(req);
  if (admin instanceof NextResponse) return admin;

  const body = await req.json();
  const { userId, role, isActive } = body;

  if (!userId) return NextResponse.json({ error: 'userId шаардлагатай' }, { status: 400 });

  if (role !== undefined && !ASSIGNABLE_ROLES.includes(role)) {
    return NextResponse.json({ error: 'Буруу үүрэг' }, { status: 400 });
  }
  if (isActive !== undefined && typeof isActive !== 'boolean') {
    return NextResponse.json({ error: 'isActive буруу' }, { status: 400 });
  }
  if (userId === admin.id) {
    return NextResponse.json({ error: 'Өөрийн үүрэг, төлөвийг эндээс өөрчлөх боломжгүй' }, { status: 403 });
  }

  const target = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!target) return NextResponse.json({ error: 'Хэрэглэгч олдсонгүй' }, { status: 404 });

  // Админ эрхтэй хэрэглэгчийг (үүрэг солих, блоклох) болон шинээр админ
  // оноохыг зөвхөн супер админ хийнэ.
  const requesterIsSuper = SUPER_ROLES.includes(admin.role);
  if (!requesterIsSuper && (ADMIN_ROLES.includes(target.role) || role === 'admin')) {
    return NextResponse.json({ error: 'Админ эрхийг зөвхөн супер админ өөрчилнө' }, { status: 403 });
  }
  if (SUPER_ROLES.includes(target.role)) {
    return NextResponse.json({ error: 'Супер админы эрхийг эндээс өөрчлөх боломжгүй' }, { status: 403 });
  }

  const data: Record<string, unknown> = {};
  if (role) data.role = role;
  if (isActive !== undefined) data.isActive = isActive;
  if (Object.keys(data).length === 0) return NextResponse.json({ error: 'Өөрчлөх зүйл алга' }, { status: 400 });

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: { id: true, name: true, email: true, role: true, phone: true, isActive: true, createdAt: true },
  });

  await prisma.adminLog.create({
    data: { adminId: admin.id, action: 'user.update', after: { userId, ...data } },
  });

  return NextResponse.json(user);
}

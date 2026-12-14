import { prisma } from '@/lib/prisma';
import { ok } from '@/lib/api-envelope';
import { signToken } from '@/lib/api-auth';

/** Нэвтрэлтэд хэрэгтэй хэрэглэгчийн өгөгдөл — нууц үгээр болон утас (SMS)-аар нэвтрэхэд хамтдаа ашиглана. */
export const LOGIN_USER_INCLUDE = {
  shops: {
    select: { id: true, name: true, slug: true, logo: true, phone: true, address: true },
    orderBy: { createdAt: 'asc' as const },
    take: 20,
  },
  agent: { select: { name: true, slug: true, profilePhoto: true, phone: true, address: true } },
  company: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
  autoDealer: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
  serviceProvider: { select: { name: true, slug: true, logo: true, phone: true, address: true } },
};

export function findLoginUserByPhone(phone: string) {
  return prisma.user.findFirst({ where: { phone }, include: LOGIN_USER_INCLUDE });
}

export type LoginUser = NonNullable<Awaited<ReturnType<typeof findLoginUserByPhone>>>;

/** Токен үүсгэж хариу буцаана; middleware-д зориулж httpOnly cookie тавина. */
export function buildLoginResponse(user: LoginUser) {
  const token = signToken({ id: user.id, email: user.email, role: user.role, name: user.name, entityType: user.entityType });

  const primaryShop = user.shops[0]
    ? {
        id: user.shops[0].id,
        name: user.shops[0].name,
        slug: user.shops[0].slug,
        logo: user.shops[0].logo,
        phone: user.shops[0].phone,
        address: user.shops[0].address,
      }
    : null;

  const entityStore =
    primaryShop ||
    (user.agent
      ? { name: user.agent.name, slug: user.agent.slug, logo: user.agent.profilePhoto, phone: user.agent.phone, address: user.agent.address }
      : null) ||
    user.company ||
    user.autoDealer ||
    user.serviceProvider ||
    user.store;

  const res = ok({
    token,
    user: {
      _id: user.id,
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      username: user.username,
      avatar: user.avatar,
      entityType: user.entityType,
      store: entityStore,
      shops: user.shops,
    },
  });

  res.cookies.set('auth-token', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 30 * 24 * 60 * 60,
    path: '/',
  });
  return res;
}

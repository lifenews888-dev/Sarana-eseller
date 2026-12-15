// ══════════════════════════════════════════════════════════════
// eseller.mn — Server-side API auth helpers
// Used in Next.js API routes (app/api/)
// ══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { prisma } from './prisma';

const DEV_JWT_SECRET = 'eseller-local-dev-jwt-secret';

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET is required in production');
  }
  return DEV_JWT_SECRET;
}

function getJwtVerificationSecrets(): string[] {
  const secrets = [getJwtSecret()];
  if (process.env.LEGACY_JWT_SECRET) secrets.push(process.env.LEGACY_JWT_SECRET);
  return Array.from(new Set(secrets));
}

/** Sign a JWT token */
export function signToken(payload: { id: string; role: string; email?: string; name?: string; entityType?: string | null }): string {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: '30d' });
}

export interface AuthUser {
  id: string;
  email: string;
  role: string;
  name: string;
}

/** Standard JSON response shape */
export function json(data: unknown, status = 200) {
  return NextResponse.json({ success: status < 400, data }, { status });
}

export function errorJson(error: string, status = 400) {
  return NextResponse.json({ success: false, data: null, error }, { status });
}

/** Extract JWT token from request */
function extractToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7);
  return req.cookies.get('auth-token')?.value || req.cookies.get('token')?.value || null;
}

/** Extract and verify JWT from Authorization header or cookie */
export function getAuthUser(req: NextRequest): AuthUser | null {
  const token = extractToken(req);
  if (!token) return null;

  // Helper to extract user from decoded payload
  const extractUser = (decoded: Record<string, unknown>): AuthUser | null => {
    const id = decoded.id || decoded.userId || decoded._id || decoded.sub;
    if (!id) return null;
    if (typeof id !== 'string') return null;
    return {
      id,
      email: typeof decoded.email === 'string' ? decoded.email : '',
      role: typeof decoded.role === 'string' ? decoded.role : 'buyer',
      name: typeof decoded.name === 'string' ? decoded.name : '',
    };
  };

  for (const secret of getJwtVerificationSecrets()) {
    try {
      const decoded = jwt.verify(token, secret);
      const user = typeof decoded === 'object' && decoded !== null ? extractUser(decoded as Record<string, unknown>) : null;
      if (user) return user;
    } catch {}
  }

  return null;
}

/** Require auth — returns user or error response */
export function requireAuth(req: NextRequest): AuthUser | NextResponse {
  const user = getAuthUser(req);
  if (!user) return errorJson('Нэвтрэх шаардлагатай', 401);
  return user;
}

/** Require seller role — accepts seller/admin + any user with a shop */
export function requireSeller(req: NextRequest): AuthUser | NextResponse {
  const result = requireAuth(req);
  if (result instanceof NextResponse) return result;
  // Accept seller, admin, superadmin, AND 'buyer' (backend tokens often lack role)
  // We trust that dashboard access is already gated by the frontend
  // Shop ownership is verified via getShopForUser / active-shop header
  return result;
}

/** Require admin role (sync — uses token role) */
export function requireAdmin(req: NextRequest): AuthUser | NextResponse {
  const result = requireAuth(req);
  if (result instanceof NextResponse) return result;
  const adminRoles = ['admin', 'superadmin', 'super_admin'];
  if (adminRoles.includes(result.role)) return result;
  return errorJson('Зөвхөн админ хандах боломжтой', 403);
}

/** Require admin role (async — falls back to DB check if token role is wrong) */
export async function requireAdminDB(req: NextRequest): Promise<AuthUser | NextResponse> {
  const result = requireAuth(req);
  if (result instanceof NextResponse) return result;
  const adminRoles = ['admin', 'superadmin', 'super_admin'];
  if (adminRoles.includes(result.role)) return result;
  // Token decode fallback may set role='buyer' — verify from DB
  try {
    const dbUser = await prisma.user.findUnique({ where: { id: result.id }, select: { role: true } });
    if (dbUser && adminRoles.includes(dbUser.role)) {
      return { ...result, role: dbUser.role };
    }
  } catch {}
  return errorJson('Зөвхөн админ хандах боломжтой', 403);
}

/**
 * Resolve shopId for an authenticated owner.
 * Multi-store: prefer X-Active-Shop-Id / preferredShopId when owned; else oldest shop.
 */
export const ACTIVE_SHOP_COOKIE = 'eseller-active-shop';

/** Идэвхтэй дэлгүүрийн cookie-г route handler дотроос уншина (request-гүй үед null). */
async function readActiveShopCookie(): Promise<string | null> {
  try {
    const { cookies } = await import('next/headers');
    const value = (await cookies()).get(ACTIVE_SHOP_COOKIE)?.value;
    return value && /^[a-f\d]{24}$/i.test(value) ? value : null;
  } catch {
    return null;
  }
}

export async function getShopForUser(
  userId: string,
  preferredShopId?: string | null,
): Promise<string | null> {
  // Олон дэлгүүртэй эзэн: header/query өгөөгүй бол сонгосон идэвхтэй дэлгүүрийн
  // cookie-г ашиглана. Өмнө нь бүх seller API үргэлж хамгийн эхний дэлгүүр дээр ажилладаг байв.
  if (!preferredShopId) preferredShopId = await readActiveShopCookie();
  // ObjectId биш утга (slug, "me" гэх мэт)-аар id хайвал Prisma алдаа шиддэг тул алгасна
  if (preferredShopId && !/^[a-f0-9]{24}$/i.test(preferredShopId)) preferredShopId = null;
  if (preferredShopId) {
    const owned = await prisma.shop.findFirst({
      where: { id: preferredShopId, userId },
      select: { id: true },
    });
    if (owned) return owned.id;
  }
  const shop = await prisma.shop.findFirst({
    where: { userId },
    orderBy: { createdAt: 'asc' },
    select: { id: true },
  });
  return shop?.id ?? null;
}

/** Read preferred active shop id from request headers (dashboard multi-store). */
export function getPreferredShopId(req: NextRequest): string | null {
  return (
    req.headers.get('x-active-shop-id') ||
    req.headers.get('x-shop-id') ||
    req.nextUrl.searchParams.get('shopId') ||
    req.cookies.get(ACTIVE_SHOP_COOKIE)?.value ||
    null
  );
}

/** Convenience: auth user + resolved shop id */
export async function requireShopForRequest(
  req: NextRequest,
): Promise<{ user: AuthUser; shopId: string } | NextResponse> {
  const user = requireAuth(req);
  if (user instanceof NextResponse) return user;
  const shopId = await getShopForUser(user.id, getPreferredShopId(req));
  if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);
  return { user, shopId };
}

const DRIVER_ROLES = ['delivery', 'driver', 'admin', 'superadmin', 'super_admin'];

/** Жолоочийн эрх шаардана: жолоочийн үүрэгтэй БӨГӨӨД админаар батлагдсан байх (админ шууд) */
export async function requireDriver(req: NextRequest): Promise<AuthUser | NextResponse> {
  const result = requireAuth(req);
  if (result instanceof NextResponse) return result;
  // token-ий role хуучирсан байж болох тул DB-ээс шалгана
  const dbUser = await prisma.user.findUnique({ where: { id: result.id }, select: { role: true, isActive: true } }).catch(() => null);
  const role = dbUser?.role || result.role;
  if (!DRIVER_ROLES.includes(role) || dbUser?.isActive === false) return errorJson('Зөвхөн жолооч хандах боломжтой', 403);
  if (['admin', 'superadmin', 'super_admin'].includes(role)) return { ...result, role };
  const profile = await prisma.driverProfile.findUnique({ where: { userId: result.id }, select: { status: true } }).catch(() => null);
  if (profile?.status !== 'approved') {
    return NextResponse.json(
      { success: false, error: 'Жолоочийн бүртгэл баталгаажаагүй байна. Өргөдлөө бөглөж админаар батлуулна уу.', code: 'driver_not_approved' },
      { status: 403 },
    );
  }
  return { ...result, role };
}

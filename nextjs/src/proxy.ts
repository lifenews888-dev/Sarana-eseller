// ══════════════════════════════════════════════════════════════
// eseller.mn — Edge Middleware
// ДҮРЭМ: Зөвхөн routing шийдвэр. Prisma байхгүй. DB call байхгүй.
// ══════════════════════════════════════════════════════════════

import { NextRequest, NextResponse } from 'next/server';
import { jwtVerify } from 'jose';

const DEV_JWT_SECRET = 'eseller-local-dev-jwt-secret';

function jwtSecrets(): Uint8Array[] {
  const current = process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : DEV_JWT_SECRET);
  const secrets = [current, process.env.LEGACY_JWT_SECRET].filter((secret): secret is string => Boolean(secret));
  return Array.from(new Set(secrets)).map((secret) => new TextEncoder().encode(secret));
}

const AUTH_SESSION_COOKIES = [
  'auth-token',
  'token',
  'dan_user_id',
  'dan_oauth_state',
  'dan_oauth_redirect',
  'google_oauth_state',
  'google_oauth_redirect',
] as const;

// Role → allowed dashboard path prefix. Checked in order; first match wins.
// `/dashboard` and `/dashboard/orders|wishlist|addresses|settings|chat` are
// shared space for any authenticated user and don't appear here.
const ROLE_GUARDED_PREFIXES: Array<{ prefix: string; roles: readonly string[] }> = [
  { prefix: '/dashboard/admin', roles: ['admin', 'superadmin', 'super_admin'] },
  { prefix: '/dashboard/store', roles: ['seller', 'agent', 'company', 'auto_dealer', 'service'] },
  { prefix: '/dashboard/seller', roles: ['seller', 'agent', 'company', 'auto_dealer', 'service'] },
  { prefix: '/dashboard/affiliate', roles: ['affiliate', 'seller', 'agent', 'company', 'auto_dealer', 'service', 'admin', 'superadmin', 'delivery'] },
  { prefix: '/dashboard/delivery', roles: ['delivery'] },
];

function roleHome(role: string): string {
  switch (role) {
    case 'admin':
    case 'superadmin':
      return '/dashboard/admin';
    case 'seller':
    case 'agent':
    case 'company':
    case 'auto_dealer':
    case 'service':
      return '/dashboard/store';
    case 'affiliate':
      return '/dashboard/affiliate';
    case 'delivery':
      return '/dashboard/delivery';
    case 'buyer':
      return '/dashboard';
    default:
      return '/dashboard';
  }
}

const RESERVED_SUBDOMAINS = new Set([
  'www', 'api', 'admin', 'dashboard', 'cdn', 'mail',
  'dev', 'staging', 'app', 'help', 'support', 'blog',
]);

const PLATFORM_HOSTS = new Set([
  'eseller.mn',
  'www.eseller.mn',
  'localhost',
  'localhost:3000',
  '127.0.0.1',
  '127.0.0.1:3000',
]);

// Шинэ загварын хуудсууд (public/designs/*.html). Параметргүй үед л солигдоно —
// ?q=, ?category=, ?entityType= гэх мэт шүүлтүүртэй хуучин хуудсууд хэвээр ажиллана.
// 2026-11-27: Хуучин хуудсууд руу буцаасан — нэгдсэн дизайн хийгдэх хүртэл хоосон.
// Загварууд /designs/*.html дээр лавлагаа болж үлдэнэ.
const DESIGN_PAGES: Record<string, string> = {};
function designRewrite(req: NextRequest): NextResponse | null {
  const target = DESIGN_PAGES[req.nextUrl.pathname];
  if (!target) return null;
  // _rsc = Next.js-ийн дотоод (client) шилжилтийн параметр. Түүнийг тоохгүй байх ёстой —
  // эс бөгөөс цэс/лого дээр дарахад хуучин хуудас гарна. HTML хариу авсан router бүтэн
  // хуудсаар шилжинэ.
  const keys = [...req.nextUrl.searchParams.keys()].filter((k) => k !== 'ref' && k !== '_rsc');
  if (keys.length) return null;
  return NextResponse.rewrite(new URL(target, req.url));
}

// Борлуулагчийн холбоос (?ref=код) — 30 хоног cookie-д хадгална. Шалгалтыг захиалга үүсэх үед серверт хийнэ.
function withReferralCookie(req: NextRequest, res: NextResponse): NextResponse {
  const ref = req.nextUrl.searchParams.get('ref');
  if (ref && /^[a-z0-9_.-]{3,40}$/i.test(ref)) {
    res.cookies.set('eseller_ref', ref, {
      path: '/',
      maxAge: 30 * 24 * 60 * 60,
      sameSite: 'lax',
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
    });
  }
  return res;
}

export async function proxy(req: NextRequest) {
  const hostname = req.headers.get('host') || '';
  const { pathname } = req.nextUrl;

  // ═══ CORS for API routes (mobile app support) ═══
  if (pathname.startsWith('/api/')) {
    const origin = req.headers.get('origin') || '';
    const allowedPrefixes = ['https://eseller.mn', 'http://localhost', 'exp://'];
    const isAllowed = allowedPrefixes.some((p) => origin.startsWith(p)) || !origin;
    const corsOrigin = isAllowed ? origin || '*' : 'https://eseller.mn';

    if (req.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: 200,
        headers: {
          'Access-Control-Allow-Origin': corsOrigin,
          'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,PATCH,OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Requested-With',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    const response = NextResponse.next();
    response.headers.set('Access-Control-Allow-Origin', corsOrigin);
    response.headers.set('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,PATCH,OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    return response;
  }

  // ═══ Maintenance Mode (env-based, no DB call) ═══
  if (process.env.MAINTENANCE_MODE === 'true') {
    const skip = pathname.startsWith('/dashboard') ||
      pathname.startsWith('/api') ||
      pathname.startsWith('/maintenance') ||
      pathname.startsWith('/login') ||
      pathname.startsWith('/_next') ||
      pathname.startsWith('/favicon');
    if (!skip) {
      const url = req.nextUrl.clone();
      url.pathname = '/maintenance';
      return NextResponse.rewrite(url);
    }
  }

  // ═══ Dashboard role enforcement (platform hosts only) ═══
  // Shop subdomains get rewritten below; they never expose /dashboard/*.
  const bareHost = hostname.split(':')[0];
  const isPlatformHost =
    PLATFORM_HOSTS.has(hostname) ||
    PLATFORM_HOSTS.has(bareHost) ||
    hostname.includes('vercel.app') ||
    hostname.includes('vercel-');

  if (isPlatformHost && pathname.startsWith('/dashboard')) {
    const token = req.cookies.get('auth-token')?.value;
    const loginUrl = req.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('redirect', `${pathname}${req.nextUrl.search}`);

    if (!token) {
      return NextResponse.redirect(loginUrl);
    }

    let role = '';
    try {
      const secrets = jwtSecrets();
      if (secrets.length === 0) throw new Error('JWT_SECRET is required in production');

      let payload: Record<string, unknown> | null = null;
      for (const secret of secrets) {
        try {
          const verified = await jwtVerify(token, secret);
          payload = verified.payload;
          break;
        } catch {}
      }
      if (!payload) throw new Error('Invalid session');
      role = String(payload.role || '').toLowerCase();
    } catch {
      const res = NextResponse.redirect(loginUrl);
      AUTH_SESSION_COOKIES.forEach((cookieName) => res.cookies.delete(cookieName));
      return res;
    }

    const guard = ROLE_GUARDED_PREFIXES.find((g) => pathname.startsWith(g.prefix));
    if (guard && !guard.roles.includes(role)) {
      const home = req.nextUrl.clone();
      home.pathname = roleHome(role);
      home.search = '';
      return NextResponse.redirect(home);
    }
  }

  // ═══ Subdomain routing (Edge — no DB) ═══

  // Production: nomin.eseller.mn → /shop-sub/nomin/...
  const prodMatch = hostname.match(/^([a-z0-9][a-z0-9-]+)\.eseller\.mn$/i);
  if (prodMatch) {
    const slug = prodMatch[1].toLowerCase();
    if (!RESERVED_SUBDOMAINS.has(slug)) {
      // Дэлгүүрийн вэбсайт: нүүр, бараа (/p/:id), сагс, төлбөр → дэлгүүрийн брэндтэй хуудсууд
      return shopSitePath(pathname) !== null ? rewriteToStorefront(req, hostname) : NextResponse.next();
    }
  }

  // Dev: nomin.localhost:3000 handled by next.config.ts rewrites
  // (proxy runs AFTER rewrites for *.localhost)

  // Skip platform's own domains
  if (PLATFORM_HOSTS.has(hostname) || PLATFORM_HOSTS.has(hostname.split(':')[0])) {
    return withReferralCookie(req, designRewrite(req) ?? NextResponse.next());
  }

  // Skip Vercel preview URLs
  if (hostname.includes('vercel.app') || hostname.includes('vercel-') || hostname.includes('.local')) {
    return withReferralCookie(req, designRewrite(req) ?? NextResponse.next());
  }

  // Custom domain: shop.nomin.mn → /shop-sub/_custom/...
  if (!hostname.includes('eseller.mn') && !hostname.includes('localhost')) {
    // Өмнө нь /shop-sub/_custom руу явуулдаг байсан ч ийм хуудас байгаагүй тул өөрийн домайн ажилладаггүй байв
    return shopSitePath(pathname) !== null ? rewriteToStorefront(req, hostname) : NextResponse.next();
  }

  return NextResponse.next();
}

/** Дэлгүүрийн хост дээрх замыг /s/_domain доорх зам болгоно. Дэлгүүрийн сайтынх биш зам бол null (апп хэвээр үйлчилнэ). */
function shopSitePath(pathname: string): string | null {
  if (pathname === '/') return '/s/_domain';
  if (['/cart', '/checkout', '/login', '/chat'].includes(pathname)) return `/s/_domain${pathname}`;
  if (/^\/p\/[a-f0-9]{24}$/i.test(pathname)) return `/s/_domain${pathname}`;
  if (pathname === '/blog' || /^\/blog\/[a-f0-9]{24}$/i.test(pathname)) return `/s/_domain${pathname}`;
  return null;
}

/** Дэлгүүрийн хостын хуудсыг /s/_domain/… руу (хуудас нь хостоор дэлгүүрээ олно) */
function rewriteToStorefront(req: NextRequest, host: string) {
  const url = req.nextUrl.clone();
  url.pathname = shopSitePath(req.nextUrl.pathname) || '/s/_domain';
  const reqHeaders = new Headers(req.headers);
  reqHeaders.set('x-shop-host', host);
  return NextResponse.rewrite(url, { request: { headers: reqHeaders } });
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
};

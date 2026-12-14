/**
 * Verify.MN — "урвуу SMS" утас баталгаажуулалт (https://verify.mn/docs/).
 * Хэрэглэгч бидний үүсгэсэн богино текстийг 144773 руу өөрийн утаснаас илгээнэ.
 * Бид код илгээдэггүй тул SMS gateway шаардлагагүй.
 *
 * Vercel env (кодонд, репод хэзээ ч бичихгүй):
 *   VERIFY_API_KEY             — төслийн түлхүүр (vrf_...)
 *   VERIFY_CALLBACK_SECRET     — консолын "Холболт" хэсгийн callback нууц
 *   VERIFY_CALLBACK_SECRET_OLD — (заавал биш) нууц солих үеийн хуучин нууц
 *   VERIFY_CALLBACK_IPS        — (заавал биш) callback ирэх IP-үүд, таслалаар
 *   NEXT_PUBLIC_SITE_URL       — (заавал биш) callback URL-ийн домэйн, анхдагч нь хүсэлтийн origin
 */
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';

export { checkVerifySignature } from '@/lib/verifyMnSignature';

const API = 'https://api.verify.mn';
// Андуурагдах тэмдэгтгүй (0/O, 1/I/L, эгшиг — үг үүсэхгүй). 3 том үсэг + ':' нь Rule руу очдог тул ашиглахгүй.
const CHARS = 'BCDFGHJKMNPQRSTVWXZ23456789';
export const VERIFY_SHORTCODE = '144773';
export type VerifyPurpose = 'register' | 'link' | 'login';
/** Баталгаажсанаас хойш бүртгэл/холболтыг дуусгах хугацаа. */
const USE_WINDOW_MS = 10 * 60 * 1000;

export function isVerifyConfigured(): boolean {
  return Boolean(process.env.VERIFY_API_KEY);
}

function newText(): string {
  return Array.from({ length: 4 }, () => CHARS[crypto.randomInt(CHARS.length)]).join('');
}

function authHeaders() {
  return { Authorization: `Bearer ${process.env.VERIFY_API_KEY}`, 'Content-Type': 'application/json' };
}

export interface VerifySessionCreated {
  sessionId: string;
  phone: string;
  text: string;
  shortcode: string;
  smsUri: string;
  displayInstruction: string;
  expiresAt: string;
}

type Fail = { ok: false; status: number; error: string };

const API_ERRORS: Record<number, string> = {
  400: 'Утасны дугаар буруу байна',
  401: 'Баталгаажуулалтын үйлчилгээний тохиргоо буруу байна',
  403: 'Баталгаажуулалтын үйлчилгээ идэвхжээгүй байна',
};

/** POST /sessions. 409 (ижил утас+текст идэвхтэй) ирвэл шинэ текстээр 3 хүртэл дахин оролдоно. */
export async function createVerifySession(phone: string, callbackUrl?: string): Promise<{ ok: true; data: VerifySessionCreated } | Fail> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const text = newText();
    let res: Response;
    try {
      res = await fetch(`${API}/sessions`, {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify({
          phone,
          text,
          ...(callbackUrl ? { callback: callbackUrl } : {}),
          // Төслийн SMS нэр (ж: ESELLER) автоматаар урд нь залгагдана. Unitel-д тогтмол хариу очно.
          responseSms: 'Tany dugaar eseller.mn-d batalgaajlaa.',
        }),
        cache: 'no-store',
      });
    } catch (e) {
      console.error('[verify.mn] create failed', e);
      return { ok: false, status: 502, error: 'Баталгаажуулалтын үйлчилгээтэй холбогдож чадсангүй' };
    }
    if (res.status === 409) continue;
    const body = await res.json().catch(() => null);
    if (!res.ok || !body?.sessionId) {
      console.error('[verify.mn] create error', res.status, body?.code || body?.error);
      return { ok: false, status: res.status >= 500 ? 502 : res.status === 400 ? 400 : 503, error: API_ERRORS[res.status] || 'Баталгаажуулалт эхлүүлж чадсангүй' };
    }
    return {
      ok: true,
      data: {
        sessionId: body.sessionId,
        phone: body.phone || phone,
        text: body.text || text,
        shortcode: body.shortcode || VERIFY_SHORTCODE,
        smsUri: body.smsUri || `sms:${VERIFY_SHORTCODE}?body=${encodeURIComponent(text)}`,
        displayInstruction: body.displayInstruction || `${text} гэж ${VERIFY_SHORTCODE} дугаар руу илгээнэ үү`,
        expiresAt: body.expiresAt,
      },
    };
  }
  return { ok: false, status: 503, error: 'Баталгаажуулалт эхлүүлж чадсангүй. Дахин оролдоно уу.' };
}

/** GET /sessions/{id} — түлхүүр шаардлагагүй. */
export async function getVerifySessionStatus(sessionId: string): Promise<'PENDING' | 'VERIFIED' | 'EXPIRED' | null> {
  try {
    const res = await fetch(`${API}/sessions/${encodeURIComponent(sessionId)}`, { cache: 'no-store' });
    if (!res.ok) return null;
    const body = await res.json().catch(() => null);
    const s = body?.sessionStatus;
    return s === 'PENDING' || s === 'VERIFIED' || s === 'EXPIRED' ? s : null;
  } catch {
    return null;
  }
}

/** VERIFY_CALLBACK_IPS тохируулсан бол зөвхөн тэдгээр IP-ээс callback хүлээж авна. */
export function isAllowedCallbackIp(req: NextRequest | Request): boolean {
  const list = (process.env.VERIFY_CALLBACK_IPS || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (list.length === 0) return true;
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || '';
  return list.includes(ip);
}

export function newVerifyRef(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function callbackUrlFor(req: NextRequest, ref: string): string | undefined {
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin).replace(/\/+$/, '');
  // Verify.MN зөвхөн https callback хүлээн авна (локал хөгжүүлэлтэд polling хангалттай).
  if (!origin.startsWith('https://')) return undefined;
  return `${origin}/api/verify/callback?ref=${ref}`;
}

/** DB дэх баталгаажуулалтыг Verify.MN-ээс шинэчилнэ (PENDING бол). Шинэ төлвийг буцаана. */
export async function refreshVerification(id: string) {
  const rec = await prisma.phoneVerification.findUnique({ where: { id } });
  if (!rec || rec.status !== 'PENDING') return rec;
  const remote = await getVerifySessionStatus(rec.sessionId);
  if (remote === 'VERIFIED') {
    return prisma.phoneVerification.update({ where: { id }, data: { status: 'VERIFIED', verifiedAt: new Date() } });
  }
  if (remote === 'EXPIRED' || (remote === null && rec.expiresAt.getTime() < Date.now() - 60_000)) {
    return prisma.phoneVerification.update({ where: { id }, data: { status: 'EXPIRED' } });
  }
  return rec;
}

/**
 * Баталгаажсан утсыг нэг удаа ашиглана (USED болгоно). Зөвхөн нэг хүсэлт амжилттай болно.
 * Утас, зорилго, (link үед) хэрэглэгч таарах ёстой.
 */
export async function consumeVerification(
  id: unknown,
  purpose: VerifyPurpose,
  opts: { phone?: string; userId?: string } = {},
): Promise<{ ok: true; phone: string } | { ok: false; error: string }> {
  if (typeof id !== 'string' || !/^[0-9a-f]{24}$/.test(id)) return { ok: false, error: 'Утасны баталгаажуулалт олдсонгүй' };
  const rec = await refreshVerification(id);
  if (!rec || rec.purpose !== purpose) return { ok: false, error: 'Утасны баталгаажуулалт олдсонгүй' };
  if (opts.phone && rec.phone !== opts.phone) return { ok: false, error: 'Баталгаажсан дугаар таарахгүй байна' };
  if (purpose === 'link' && rec.userId !== opts.userId) return { ok: false, error: 'Утасны баталгаажуулалт олдсонгүй' };
  if (rec.status === 'USED') return { ok: false, error: 'Энэ баталгаажуулалт ашиглагдсан байна. Дахин баталгаажуулна уу.' };
  if (rec.status !== 'VERIFIED') return { ok: false, error: 'Утас хараахан баталгаажаагүй байна' };
  if (!rec.verifiedAt || Date.now() - rec.verifiedAt.getTime() > USE_WINDOW_MS) {
    return { ok: false, error: 'Баталгаажуулалтын хугацаа дууссан. Дахин баталгаажуулна уу.' };
  }
  const claimed = await prisma.phoneVerification.updateMany({
    where: { id: rec.id, status: 'VERIFIED' },
    data: { status: 'USED', usedAt: new Date() },
  });
  if (claimed.count !== 1) return { ok: false, error: 'Энэ баталгаажуулалт ашиглагдсан байна. Дахин баталгаажуулна уу.' };
  return { ok: true, phone: rec.phone };
}

import { NextRequest } from 'next/server';
import { prisma } from '@/lib/prisma';
import { json, errorJson, requireAdminDB } from '@/lib/api-auth';
import { ALLOWED_KEYS, INTEGRATIONS, integrationStatus } from '@/lib/platform-integrations';
import { aeAuthStatus, aeConfigured, aeSearch, aeSession } from '@/lib/aliexpress-ds';
import { redeployProduction, removeEnv, upsertEnv, vercelEnvEnabled, vercelProjectOk } from '@/lib/vercel-env';

// GET /api/admin/integrations — бүх холболтын төлөв (утга хэзээ ч буцаахгүй)
export async function GET(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const ae = await aeAuthStatus();
  return json({
    canEdit: vercelEnvEnabled(),
    integrations: INTEGRATIONS.map((i) => {
      const status = integrationStatus(i);
      // AliExpress: түлхүүрээс гадна AliExpress бүртгэл (OAuth) холбогдсон байх ёстой
      if (i.id === 'aliexpress' && status.configured && !ae.connected) return { ...i, status: { ...status, configured: false, partial: true } };
      return { ...i, status };
    }),
  });
}

async function test(id: string): Promise<{ ok: boolean; message: string }> {
  const env = process.env;
  const t = (ms: number) => AbortSignal.timeout(ms);
  try {
    switch (id) {
      case 'qpay': {
        if (!env.QPAY_USERNAME || !env.QPAY_PASSWORD) return { ok: false, message: 'Тохируулаагүй' };
        const r = await fetch(`${env.QPAY_URL || 'https://merchant.qpay.mn/v2'}/auth/token`, {
          method: 'POST', signal: t(10000),
          headers: { Authorization: `Basic ${Buffer.from(`${env.QPAY_USERNAME}:${env.QPAY_PASSWORD}`).toString('base64')}` },
        });
        return r.ok ? { ok: true, message: 'QPay токен авлаа' } : { ok: false, message: `QPay ${r.status} — нэвтрэх мэдээлэл буруу` };
      }
      case 'aliexpress': {
        if (!aeConfigured()) return { ok: false, message: 'App Key, App Secret тохируулаагүй' };
        if (!(await aeSession())) return { ok: false, message: 'AliExpress бүртгэл холбогдоогүй — «AliExpress бүртгэлээ холбох» дарна уу' };
        const found = await aeSearch('scarf', 1);
        return found.length ? { ok: true, message: `AliExpress ажиллаж байна (${found.length} бараа олдлоо)` } : { ok: false, message: 'Холбогдсон ч хайлт хоосон буцлаа' };
      }
      case 'aliexpress_rapid': {
        if (!env.RAPIDAPI_KEY) return { ok: false, message: 'Тохируулаагүй' };
        const r = await fetch('https://aliexpress-datahub.p.rapidapi.com/item_search_3?q=scarf&page=1', {
          signal: t(15000), headers: { 'x-rapidapi-host': 'aliexpress-datahub.p.rapidapi.com', 'x-rapidapi-key': env.RAPIDAPI_KEY },
        });
        return r.ok ? { ok: true, message: 'AliExpress хайлт ажиллаж байна' } : { ok: false, message: `RapidAPI ${r.status}${r.status === 429 ? ' — сарын хязгаар дууссан' : ''}` };
      }
      case 'cj': {
        if (!env.CJ_EMAIL || !env.CJ_PASSWORD) return { ok: false, message: 'Тохируулаагүй' };
        const r = await fetch('https://developers.cjdropshipping.com/api2.0/v1/authentication/getAccessToken', {
          method: 'POST', signal: t(15000), headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: env.CJ_EMAIL, password: env.CJ_PASSWORD }),
        });
        const b = await r.json().catch(() => ({}));
        return b?.data?.accessToken ? { ok: true, message: 'CJ нэвтэрлээ' } : { ok: false, message: `CJ: ${b?.message || r.status}` };
      }
      case 'resend': {
        if (!env.RESEND_API_KEY) return { ok: false, message: 'Тохируулаагүй' };
        const r = await fetch('https://api.resend.com/domains', { signal: t(10000), headers: { Authorization: `Bearer ${env.RESEND_API_KEY}` } });
        return r.ok ? { ok: true, message: 'Resend холбогдлоо' } : { ok: false, message: `Resend ${r.status}` };
      }
      case 'ai': {
        if (!env.ANTHROPIC_API_KEY) return { ok: false, message: 'Тохируулаагүй' };
        const r = await fetch('https://api.anthropic.com/v1/models', { signal: t(10000), headers: { 'x-api-key': env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' } });
        return r.ok ? { ok: true, message: 'Claude AI холбогдлоо' } : { ok: false, message: `Anthropic ${r.status}` };
      }
      case 'vercel':
        return (await vercelProjectOk()) ? { ok: true, message: 'Vercel төсөл олдлоо' } : { ok: false, message: 'Vercel токен / project ID буруу' };
      default:
        return { ok: false, message: 'Энэ холболтод шалгалт алга' };
    }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Алдаа' };
  }
}

// POST /api/admin/integrations
//  { action: 'save', id, values: { KEY: 'value' } }  — зөвхөн бөглөсөн талбар (хоосныг өөрчлөхгүй)
//  { action: 'remove', id, key } | { action: 'test', id } | { action: 'redeploy' }
export async function POST(req: NextRequest) {
  const auth = await requireAdminDB(req);
  if (auth instanceof Response) return auth;
  const b = await req.json().catch(() => ({}));
  const integ = INTEGRATIONS.find((i) => i.id === b.id);

  if (b.action === 'test') {
    if (!integ) return errorJson('Холболт олдсонгүй', 404);
    return json(await test(integ.id));
  }
  if (b.action === 'redeploy') {
    const r = await redeployProduction();
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'integrations.redeploy', note: r.ok ? 'ok' : r.error } }).catch(() => null);
    return r.ok ? json(r) : errorJson(r.error || 'Алдаа', 502);
  }
  if (!integ) return errorJson('Холболт олдсонгүй', 404);
  if (integ.locked) return errorJson('Энэ холболтыг зөвхөн Vercel дээр тохируулна (аюулгүй байдлын үүднээс)', 403);

  if (b.action === 'save') {
    const values = (b.values && typeof b.values === 'object' ? b.values : {}) as Record<string, unknown>;
    const saved: string[] = [];
    for (const field of integ.fields) {
      const v = values[field.key];
      if (typeof v !== 'string' || !v.trim()) continue;
      if (!ALLOWED_KEYS.has(field.key)) continue;
      let value = v.trim().slice(0, 2000);
      if (field.key === 'DATABASE_URL' || field.key === 'MIGRATE_TARGET_DATABASE_URL') {
        if (!/^mongodb(\+srv)?:\/\//.test(value)) return errorJson('MongoDB холболтын мөр mongodb+srv:// -ээр эхэлнэ');
        // Сангийн нэргүй бол одоогийн сангийн нэрийг (sarana_shop) нэмнэ — Prisma заавал шаардана
        value = value.replace(/^(mongodb(?:\+srv)?:\/\/[^/?]+)\/?(\?|$)/, '$1/sarana_shop$2');
      }
      const r = await upsertEnv(field.key, value, field.secret);
      if (!r.ok) return errorJson(`${field.label}: ${r.error}`, 502);
      saved.push(field.key);
    }
    if (saved.length === 0) return errorJson('Өөрчлөх утга оруулна уу');
    // Утгыг биш, зөвхөн түлхүүрийн нэрийг бүртгэнэ
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'integrations.save', after: { id: integ.id, keys: saved }, note: integ.name } }).catch(() => null);
    return json({ saved });
  }
  if (b.action === 'remove') {
    const key = String(b.key || '');
    if (!integ.fields.some((x) => x.key === key) || !ALLOWED_KEYS.has(key)) return errorJson('Талбар буруу');
    const r = await removeEnv(key);
    if (!r.ok) return errorJson(r.error || 'Алдаа', 502);
    await prisma.adminLog.create({ data: { adminId: auth.id, action: 'integrations.remove', after: { id: integ.id, key }, note: integ.name } }).catch(() => null);
    return json({ removed: key });
  }
  return errorJson('Үйлдэл буруу');
}

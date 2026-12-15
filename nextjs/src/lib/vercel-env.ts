// Vercel төслийн env хувьсагчийг админ самбараас тохируулах (утга зөвхөн Vercel-д хадгалагдана).
const API = 'https://api.vercel.com';

function cfg() {
  const token = process.env.VERCEL_API_TOKEN || '';
  const project = process.env.VERCEL_PROJECT_ID || '';
  const team = process.env.VERCEL_TEAM_ID || '';
  return token && project ? { token, project, team } : null;
}

export function vercelEnvEnabled(): boolean {
  return cfg() !== null;
}

async function call(path: string, init: RequestInit = {}) {
  const c = cfg();
  if (!c) throw new Error('vercel-not-configured');
  const sep = path.includes('?') ? '&' : '?';
  const res = await fetch(`${API}${path}${c.team ? `${sep}teamId=${encodeURIComponent(c.team)}` : ''}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    cache: 'no-store',
  });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, body };
}

/** Нууц (encrypted) env-г production + preview-д үүсгэх / шинэчлэх */
export async function upsertEnv(key: string, value: string, secret: boolean): Promise<{ ok: boolean; error?: string }> {
  const c = cfg();
  if (!c) return { ok: false, error: 'Vercel холболт (VERCEL_API_TOKEN, VERCEL_PROJECT_ID) тохируулаагүй' };
  const r = await call(`/v10/projects/${c.project}/env?upsert=true`, {
    method: 'POST',
    body: JSON.stringify({ key, value, type: secret ? 'encrypted' : 'plain', target: ['production', 'preview'] }),
  });
  if (r.ok) return { ok: true };
  return { ok: false, error: (r.body.error as { message?: string } | undefined)?.message || `Vercel ${r.status}` };
}

/** Env-г устгах (холболтыг салгах) */
export async function removeEnv(key: string): Promise<{ ok: boolean; error?: string }> {
  const c = cfg();
  if (!c) return { ok: false, error: 'Vercel холболт тохируулаагүй' };
  const list = await call(`/v9/projects/${c.project}/env`);
  const envs = (list.body.envs as { id: string; key: string }[] | undefined) || [];
  for (const e of envs.filter((x) => x.key === key)) {
    const r = await call(`/v9/projects/${c.project}/env/${e.id}`, { method: 'DELETE' });
    if (!r.ok) return { ok: false, error: `Vercel ${r.status}` };
  }
  return { ok: true };
}

/** Шинэ тохиргоо үйлчлэхийн тулд сүүлийн production-ийг дахин байршуулна */
export async function redeployProduction(): Promise<{ ok: boolean; url?: string; error?: string }> {
  const c = cfg();
  if (!c) return { ok: false, error: 'Vercel холболт тохируулаагүй' };
  const list = await call(`/v6/deployments?projectId=${c.project}&target=production&state=READY&limit=1`);
  const last = (list.body.deployments as { uid: string; name: string }[] | undefined)?.[0];
  if (!last) return { ok: false, error: 'Сүүлийн production deployment олдсонгүй' };
  const r = await call('/v13/deployments?forceNew=1', {
    method: 'POST',
    body: JSON.stringify({ name: last.name, deploymentId: last.uid, target: 'production' }),
  });
  if (!r.ok) return { ok: false, error: (r.body.error as { message?: string } | undefined)?.message || `Vercel ${r.status}` };
  return { ok: true, url: typeof r.body.url === 'string' ? r.body.url : undefined };
}

export async function vercelProjectOk(): Promise<boolean> {
  const c = cfg();
  if (!c) return false;
  return (await call(`/v9/projects/${c.project}`)).ok;
}

/** Env хувьсагчийн мета (утгагүй): хэзээ, ямар интеграцаар үүссэн */
export async function envMeta(key: string): Promise<{ createdAt?: number; updatedAt?: number; configurationId?: string | null; type?: string; target?: string[] }[] | null> {
  const c = cfg();
  if (!c) return null;
  const list = await call(`/v9/projects/${c.project}/env`);
  const envs = (list.body.envs as { key: string; createdAt?: number; updatedAt?: number; configurationId?: string | null; type?: string; target?: string[] }[] | undefined) || [];
  return envs.filter((e) => e.key === key).map((e) => ({ createdAt: e.createdAt, updatedAt: e.updatedAt, configurationId: e.configurationId ?? null, type: e.type, target: e.target }));
}

/** Интеграцийн мэдээлэл (нэр, хаанаас суусан) */
export async function integrationConfig(id: string): Promise<Record<string, unknown> | null> {
  const r = await call(`/v1/integrations/configuration/${id}`);
  if (!r.ok) return null;
  const b = r.body;
  return { slug: b.slug, integrationId: b.integrationId, source: b.source, createdAt: b.createdAt, projects: b.projects };
}

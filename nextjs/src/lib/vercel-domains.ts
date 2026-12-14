/**
 * Дэлгүүрийн өөрийн домайныг Vercel төсөлд нэмэх / шалгах / хасах.
 * Шаардлагатай env (зөвхөн Vercel дээр, кодонд биш): VERCEL_API_TOKEN, VERCEL_PROJECT_ID, (сонголттой) VERCEL_TEAM_ID.
 * Тохируулаагүй бол домайн "админ холбохыг хүлээж буй" төлөвт үлдэнэ.
 */
const API = 'https://api.vercel.com';

function cfg() {
  const token = process.env.VERCEL_API_TOKEN || '';
  const project = process.env.VERCEL_PROJECT_ID || '';
  const team = process.env.VERCEL_TEAM_ID || '';
  return token && project ? { token, project, q: team ? `?teamId=${encodeURIComponent(team)}` : '' } : null;
}

export function vercelDomainsEnabled(): boolean {
  return cfg() !== null;
}

async function call(path: string, init: RequestInit = {}) {
  const c = cfg();
  if (!c) throw new Error('vercel-not-configured');
  const res = await fetch(`${API}${path}${path.includes('?') ? c.q.replace('?', '&') : c.q}`, {
    ...init,
    headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json', ...(init.headers || {}) },
    cache: 'no-store',
  });
  const body = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, body: body as Record<string, unknown> };
}

export async function addProjectDomain(domain: string): Promise<{ ok: boolean; error?: string }> {
  const c = cfg();
  if (!c) return { ok: false, error: 'vercel-not-configured' };
  const r = await call(`/v10/projects/${c.project}/domains`, { method: 'POST', body: JSON.stringify({ name: domain }) });
  const code = (r.body.error as { code?: string } | undefined)?.code;
  if (r.ok || code === 'domain_already_in_use_by_project' || code === 'domain_already_exists') return { ok: true };
  return { ok: false, error: (r.body.error as { message?: string } | undefined)?.message || `Vercel ${r.status}` };
}

export async function removeProjectDomain(domain: string): Promise<void> {
  const c = cfg();
  if (!c) return;
  await call(`/v9/projects/${c.project}/domains/${encodeURIComponent(domain)}`, { method: 'DELETE' }).catch(() => null);
}

/** Vercel талаас домайн бүрэн ажиллахад бэлэн эсэх (DNS зөв, эзэмшил баталгаажсан) */
export async function projectDomainReady(domain: string): Promise<boolean | null> {
  const c = cfg();
  if (!c) return null;
  const [d, conf] = await Promise.all([
    call(`/v9/projects/${c.project}/domains/${encodeURIComponent(domain)}`),
    call(`/v6/domains/${encodeURIComponent(domain)}/config`),
  ]);
  if (!d.ok) return false;
  return d.body.verified === true && conf.body.misconfigured === false;
}

const SUB_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * Дэлгүүрийн "slug.eseller.mn" дэд хаягийг Vercel төсөлд нэмнэ.
 * *.eseller.mn DNS аль хэдийн Vercel рүү заасан тул нэрийн сервер солих шаардлагагүй — дэд хаяг бүрийг тусад нь нэмэхэд SSL автоматаар гарна.
 * Буцаах: true = ажиллаж байна, false = нэмэгдсэн, SSL бэлтгэгдэж байна, null = Vercel тохируулаагүй эсвэл slug тохиромжгүй.
 */
export async function ensureShopSubdomain(slug: string | null | undefined): Promise<boolean | null> {
  const s = String(slug || '').toLowerCase();
  if (!cfg() || !SUB_RE.test(s)) return null;
  const host = `${s}.eseller.mn`;
  try {
    if (await projectDomainReady(host)) return true;
    const added = await addProjectDomain(host);
    if (!added.ok) { console.error('[subdomain] add', host, added.error); return false; }
    return (await projectDomainReady(host)) === true;
  } catch (e) {
    console.error('[subdomain]', host, e);
    return false;
  }
}

/** Төсөлд аль хэдийн байгаа бүх домайны нэр (хуудаслан уншина) */
export async function listProjectDomains(): Promise<Set<string> | null> {
  const c = cfg();
  if (!c) return null;
  const names = new Set<string>();
  let until: number | undefined;
  for (let page = 0; page < 50; page++) {
    const r = await call(`/v9/projects/${c.project}/domains?limit=100${until ? `&until=${until}` : ''}`);
    if (!r.ok) return null;
    for (const d of (r.body.domains as { name: string }[] | undefined) || []) names.add(d.name);
    const next = (r.body.pagination as { next?: number | null } | undefined)?.next;
    if (!next) break;
    until = next;
  }
  return names;
}

/** Дэд хаяг болох боломжтой эсэх (a-z, 0-9, зураас) */
export function isSubdomainSlug(slug: string | null | undefined): boolean {
  return SUB_RE.test(String(slug || ''));
}

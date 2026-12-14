/** Дэлгүүрийн тохиргооноос (storefrontConfig) уншдаг сайтын агуулга — сервер, хөтөч хоёуланд ашиглана */
type Cfg = Record<string, unknown> | null | undefined;

const str = (v: unknown, n = 2000) => (typeof v === 'string' ? v.trim().slice(0, n) : '');

/** Дэлгүүрийн өөрөө бичсэн нөхцөлүүд (хоосон бол сайт систем дээрх бодит дүрмийг харуулна) */
export function readPolicies(cfg: Cfg) {
  const p = (cfg?.policies || {}) as Record<string, unknown>;
  return { delivery: str(p.delivery), payment: str(p.payment), service: str(p.service) };
}

export type Faq = { q: string; a: string };

/** Түгээмэл асуулт, хариулт */
export function readFaqs(cfg: Cfg): Faq[] {
  const raw = cfg?.faqs;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((x) => ({ q: str((x as Faq)?.q, 200), a: str((x as Faq)?.a, 1500) }))
    .filter((x) => x.q && x.a)
    .slice(0, 12);
}

export type Social = { key: string; label: string; url: string };

/** Сошиал хаягууд (зөвхөн http(s)) */
export function readSocials(cfg: Cfg): Social[] {
  const links = (cfg?.socialLinks || {}) as Record<string, unknown>;
  return [
    { key: 'facebook', label: 'Facebook' },
    { key: 'instagram', label: 'Instagram' },
    { key: 'tiktok', label: 'TikTok' },
    { key: 'youtube', label: 'YouTube' },
  ]
    .map((s) => ({ ...s, url: str(links[s.key], 300) }))
    .filter((s) => /^https?:\/\//i.test(s.url));
}

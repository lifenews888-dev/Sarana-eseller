// Нотлогдохгүй / системтэй зөрчилдөх амлалтыг дэлгүүрийн бичвэрээс хасна.
// eseller дээр хүргэлт бодит зардалтай (УБ 3,000₮, аймагт тарифаар) — "үнэгүй хүргэлт" гэж амлахгүй.
const FALSE_DELIVERY = /(үнэгүй\s*хүрг|хүргэлт(?:\s+\S+){0,3}?\s+үнэгүй|хүргэлтийн\s+төлбөргүй|free\s+(shipping|delivery)|\d[\d,.\s]*₮?-?(аас|ээс|оос|өөс)\s+(бага|дээш)[^.!?]{0,60}хүргэлт)/i;

export function hasFalseDeliveryClaim(text: string): boolean {
  return FALSE_DELIVERY.test(text);
}

/** Худал амлалттай өгүүлбэр/хэсгийг хасна; бүхэлдээ тийм бол хоосон */
export function cleanClaimText(text: string): string {
  if (!hasFalseDeliveryClaim(text)) return text;
  const parts = text.split(/(?<=[.!?。])\s+|\s*[\n•·✦|]\s*/);
  return parts.filter((p) => p.trim() && !hasFalseDeliveryClaim(p)).join(' ').trim();
}

/** Дэлгүүрийн тохиргооны бүх бичвэрийг (дотор нь давхар объект ч) цэвэрлэнэ */
export function cleanStorefrontClaims<T>(value: T, depth = 0): T {
  if (depth > 6) return value;
  if (typeof value === 'string') return cleanClaimText(value) as T;
  if (Array.isArray(value)) return value.map((v) => cleanStorefrontClaims(v, depth + 1)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      // Зураг, холбоос, өнгө зэрэгт хүрэхгүй
      out[k] = /url|logo|image|color|slug|domain|href/i.test(k) ? v : cleanStorefrontClaims(v, depth + 1);
    }
    return out as T;
  }
  return value;
}

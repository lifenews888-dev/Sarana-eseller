// Dropship (гадаадын нийлүүлэгчээс захиалгаар) барааны дүрэм — шударга амлалт, хуурамч брэндгүй.

/** "15-30 хоног", "7-15", "20 days" → хамгийн урт хугацаа (хоног). Мэдэгдэхгүй бол 30. */
export function shippingDaysFrom(shipping: unknown): number {
  const nums = String(shipping ?? '').match(/\d+/g)?.map(Number).filter((n) => n > 0 && n <= 180) ?? [];
  return nums.length ? Math.max(...nums) : 30;
}

const REPLICA = /\b(replica|copy|clone|1:1|aaa\+?|high\s+copy|mirror\s+quality)\b/i;
const BRANDS = /\b(iphone|apple|samsung|huawei|xiaomi|nike|adidas|puma|gucci|louis\s*vuitton|chanel|dior|rolex|prada|hermes|balenciaga|supreme|airpods|playstation|nintendo|disney|marvel|pokemon)\b/gi;
// "for iPhone", "compatible with Samsung" — тохирох дагалдах хэрэгсэл, брэндийн бараа гэж зарахгүй
const COMPAT_BEFORE = /(for|compatible\s+with|fits?|suitable\s+for|fit\s+for)\s+(\w+\s+){0,2}$/i;

/** Хуулбар эсвэл брэндийн нэрээр зарагдах бараа — хуурамч бараа импортлохгүй */
export function brandRiskReason(name: string): string | null {
  const rep = name.match(REPLICA);
  if (rep) return `"${rep[0]}" гэсэн хуулбарын үгтэй бараа импортлох боломжгүй`;
  for (const m of name.matchAll(BRANDS)) {
    const before = name.slice(0, m.index ?? 0);
    if (!COMPAT_BEFORE.test(before)) {
      return `"${m[0]}" брэндийн нэрээр зарагдах бараа импортлох боломжгүй — хуурамч бараа зарахыг хориглоно. Тохирох дагалдах хэрэгсэл бол гарчиг нь "for ${m[0]}" хэлбэртэй байна.`;
    }
  }
  return null;
}

/** "Original", "Genuine", "100%" гэх нотлогдоогүй амлалтыг гарчгаас хасна */
export function cleanDropshipTitle(name: string): string {
  return name.replace(/\b(original|genuine|authentic|official)\b/gi, '').replace(/100\s*%/g, '').replace(/\s{2,}/g, ' ').trim().slice(0, 200);
}

export const DROPSHIP_FROM = 'Хятад';

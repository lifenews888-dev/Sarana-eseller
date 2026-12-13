import crypto from 'node:crypto';

// DB-гүй цэвэр функц — тестэд шууд ачаалагдана.
/**
 * Callback-ийн `x-verify-signature: t=<unix>,s=<hex>` толгойг шалгана.
 * Гарын үсэг = HMAC-SHA256(secret, `${t}.${path}?${query}`), 64 жижиг hex. t нь ±5 минут.
 */
export function checkVerifySignature(pathAndQuery: string, header: string | null, nowMs = Date.now()): boolean {
  const m = /^t=(\d+),s=([0-9a-f]{64})$/.exec((header || '').trim());
  if (!m) return false;
  const t = Number(m[1]);
  if (!Number.isFinite(t) || Math.abs(nowMs / 1000 - t) > 300) return false;
  const given = Buffer.from(m[2], 'hex');
  const secrets = [process.env.VERIFY_CALLBACK_SECRET, process.env.VERIFY_CALLBACK_SECRET_OLD].filter(Boolean) as string[];
  return secrets.some((secret) => {
    const expected = crypto.createHmac('sha256', secret).update(`${t}.${pathAndQuery}`).digest();
    return expected.length === given.length && crypto.timingSafeEqual(expected, given);
  });
}

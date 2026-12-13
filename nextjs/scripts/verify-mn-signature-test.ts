// Verify.MN callback гарын үсгийн шалгалт (https://verify.mn/docs/callback/): HMAC-SHA256(secret, `${t}.${path}?${query}`).
import crypto from 'node:crypto';
import { checkVerifySignature } from '../src/lib/verifyMnSignature';
process.env.VERIFY_CALLBACK_SECRET = 'new-secret';
process.env.VERIFY_CALLBACK_SECRET_OLD = 'old-secret';
const path = '/api/verify/callback?ref=0123456789abcdef0123456789abcdef';
const now = Date.now(); const t = Math.floor(now/1000);
const sign = (sec: string, tt = t, p = path) => `t=${tt},s=${crypto.createHmac('sha256', sec).update(`${tt}.${p}`).digest('hex')}`;
const cases: [string, boolean, boolean][] = [
  ['new secret', checkVerifySignature(path, sign('new-secret'), now), true],
  ['old secret (rotation)', checkVerifySignature(path, sign('old-secret'), now), true],
  ['wrong secret', checkVerifySignature(path, sign('x'), now), false],
  ['tampered path', checkVerifySignature(path + 'x', sign('new-secret'), now), false],
  ['stale 6 min', checkVerifySignature(path, sign('new-secret', t - 360), now), false],
  ['4 min ok', checkVerifySignature(path, sign('new-secret', t - 240), now), true],
  ['missing header', checkVerifySignature(path, null, now), false],
  ['garbage', checkVerifySignature(path, 't=1,s=zz', now), false],
];
let bad = 0; for (const [n, got, want] of cases) { console.log(got === want ? '✅' : '❌', n); if (got !== want) bad++; }
process.exit(bad ? 1 : 0);

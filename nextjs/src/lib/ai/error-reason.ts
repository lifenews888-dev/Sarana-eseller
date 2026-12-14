/**
 * Anthropic API-ийн алдааг хэрэглэгчид ойлгомжтой, нууцгүй тайлбар болгоно.
 * Түлхүүрийг өөрийг нь хэзээ ч буцаахгүй — зөвхөн алдааны төрөл.
 */
export function aiErrorReason(err: unknown): { message: string; code: string } {
  const e = err as { status?: number; error?: { error?: { type?: string; message?: string } } ; message?: string };
  const status = e?.status;
  const type = e?.error?.error?.type || '';
  const msg = (e?.error?.error?.message || e?.message || '').toLowerCase();

  if (status === 401 || type === 'authentication_error') {
    return { code: 'auth', message: 'AI-ийн API түлхүүр хүчингүй байна — админ Vercel дээрх ANTHROPIC_API_KEY-г шалгана уу.' };
  }
  if (status === 403 || type === 'permission_error') {
    return { code: 'permission', message: 'AI-ийн данс энэ үйлдлийг зөвшөөрөхгүй байна — админ шалгана уу.' };
  }
  if (msg.includes('credit') || msg.includes('billing') || msg.includes('balance')) {
    return { code: 'billing', message: 'AI-ийн дансны үлдэгдэл дууссан байна — админ цэнэглэх шаардлагатай.' };
  }
  if (status === 404 || type === 'not_found_error') {
    return { code: 'model', message: 'AI загвар олдсонгүй — админ тохиргоог шалгана уу.' };
  }
  if (status === 429 || type === 'rate_limit_error') {
    return { code: 'rate', message: 'AI түр ачаалалтай байна. Хэдэн секундын дараа дахин оролдоно уу.' };
  }
  if (status === 529 || type === 'overloaded_error' || (status && status >= 500)) {
    return { code: 'overloaded', message: 'AI үйлчилгээ түр ачаалалтай байна. Дахин оролдоно уу.' };
  }
  return { code: 'unknown', message: 'AI хариу өгч чадсангүй. Дахин оролдоно уу.' };
}

// Платформын гадны холболтууд — бүгдийг админ нэг дор тохируулна, дэлгүүрүүд зөвхөн хэрэглэнэ.
// Нууц утгууд ЗӨВХӨН Vercel env-д хадгалагдана (код, репо, өгөгдлийн санд биш). Админд утга буцааж харуулахгүй.

export type IntegrationField = { key: string; label: string; secret: boolean; optional?: boolean; hint?: string };
export type Integration = {
  id: string;
  group: string;
  name: string;
  enables: string;          // энэ холболт ажилласнаар дэлгүүр, хэрэглэгчдэд юу нээгдэх
  fields: IntegrationField[];
  /** Админ самбараас өөрчилж болохгүй (зөвхөн Vercel дээр) */
  locked?: boolean;
  testable?: boolean;
};

const f = (key: string, label: string, secret = true, optional = false, hint?: string): IntegrationField => ({ key, label, secret, optional, hint });

export const INTEGRATIONS: Integration[] = [
  { id: 'qpay', group: 'Төлбөр', name: 'QPay (eseller merchant)', testable: true,
    enables: 'Худалдан авагч QPay-ээр төлж, мөнгө дундын дансанд хамгаалагдана (escrow).',
    fields: [f('QPAY_USERNAME', 'Нэвтрэх нэр', false), f('QPAY_PASSWORD', 'Нууц үг'), f('QPAY_INVOICE_CODE', 'Нэхэмжлэлийн код', false), f('QPAY_URL', 'API хаяг', false, true, 'Хоосон бол https://merchant.qpay.mn/v2')] },
  { id: 'socialpay', group: 'Төлбөр', name: 'SocialPay (Голомт)', enables: 'SocialPay-ээр төлөх сонголт.',
    fields: [f('SOCIALPAY_TOKEN', 'Терминал токен'), f('SOCIALPAY_SECRET', 'Нууц түлхүүр')] },
  { id: 'storepay', group: 'Төлбөр', name: 'StorePay (зээлээр)', enables: 'Хуваан төлөх (BNPL) сонголт.',
    fields: [f('STOREPAY_MERCHANT_ID', 'Merchant ID', false), f('STOREPAY_SECRET', 'Нууц түлхүүр')] },
  { id: 'monpay', group: 'Төлбөр', name: 'MonPay', enables: 'MonPay-ээр төлөх сонголт.', fields: [f('MONPAY_TOKEN', 'Токен')] },

  { id: 'verify', group: 'Баталгаажуулалт', name: 'Verify.MN (утас баталгаажуулах)', locked: true,
    enables: 'Бүртгэл, борлуулагчийн утас баталгаажуулалт (reverse-SMS).',
    fields: [f('VERIFY_API_KEY', 'API түлхүүр'), f('VERIFY_CALLBACK_SECRET', 'Callback нууц')] },
  { id: 'sms', group: 'Баталгаажуулалт', name: 'SMS илгээгч', enables: 'Захиалга, нууц үг сэргээх SMS.',
    fields: [f('SMS_API_URL', 'SMS API хаяг ({to}, {text} орлуулна)', false, true), f('SMS_API_AUTH', 'Authorization толгой', true, true), f('UNITEL_SMS_URL', 'Unitel URL', false, true), f('UNITEL_SMS_KEY', 'Unitel түлхүүр', true, true), f('MOBICOM_SMS_URL', 'Mobicom URL', false, true), f('MOBICOM_SMS_KEY', 'Mobicom түлхүүр', true, true)] },
  { id: 'dan', group: 'Баталгаажуулалт', name: 'ДАН (иргэний баталгаажуулалт)', enables: 'ДАН-аар нэвтрэх, иргэнийг баталгаажуулах.',
    fields: [f('DAN_CLIENT_ID', 'Client ID', false), f('DAN_CLIENT_SECRET', 'Client secret'), f('DAN_REDIRECT_URI', 'Redirect URI', false)] },
  { id: 'google', group: 'Баталгаажуулалт', name: 'Google нэвтрэлт', enables: 'Google-ээр нэвтрэх.',
    fields: [f('GOOGLE_CLIENT_ID', 'Client ID', false), f('GOOGLE_CLIENT_SECRET', 'Client secret')] },

  { id: 'resend', group: 'Мэдэгдэл', name: 'Имэйл (Resend)', testable: true, enables: 'Захиалга, мэдэгдлийн имэйл.',
    fields: [f('RESEND_API_KEY', 'API түлхүүр'), f('EMAIL_FROM', 'Илгээгч хаяг', false, true, 'Жишээ: eseller <noreply@eseller.mn>')] },

  { id: 'aliexpress', group: 'Нийлүүлэгч (dropship)', name: 'AliExpress (албан ёсны Dropshipping API)', testable: true,
    enables: 'Бүх дэлгүүр AliExpress-ээс шууд, зуучгүй бараа хайж импортлоно; үнэ, нөөц, хүргэх хоног AliExpress-ээс бодитоор шинэчлэгдэнэ.',
    fields: [f('ALIEXPRESS_APP_KEY', 'App Key', false), f('ALIEXPRESS_APP_SECRET', 'App Secret'),
      f('ALIEXPRESS_SHIP_TO', 'Хүргэлтийн улс', false, true, 'Хоосон бол MN. Үнэ, хүргэх хоног энэ улсаар тооцогдоно')] },
  { id: 'aliexpress_rapid', group: 'Нийлүүлэгч (dropship)', name: 'AliExpress хайлт (RapidAPI — хуучин, төлбөртэй)', testable: true,
    enables: 'Албан ёсны холболт бэлэн болтол түр ашиглах нөөц хайлт. Албан ёсны холболт ажиллавал энэ хэрэглэгдэхгүй — устгаж болно.',
    fields: [f('RAPIDAPI_KEY', 'RapidAPI түлхүүр')] },
  { id: 'cj', group: 'Нийлүүлэгч (dropship)', name: 'CJ Dropshipping', testable: true,
    enables: 'CJ-ээс хайх, захиалгыг автоматаар Хятадын хаяг руу илгээх.',
    fields: [f('CJ_EMAIL', 'Имэйл', false), f('CJ_PASSWORD', 'Нууц үг / API key'), f('CJ_ACCESS_TOKEN', 'Access token (захиалга илгээх)', true, true)] },

  { id: 'ai', group: 'AI', name: 'Claude AI (Anthropic)', testable: true,
    enables: 'Барааны тайлбар, постер, сайт дизайн, чат туслах.', fields: [f('ANTHROPIC_API_KEY', 'API түлхүүр'), f('ANTHROPIC_MODEL', 'Загвар', false, true, 'Хоосон бол claude-sonnet-4-6')] },

  { id: 'maps', group: 'Газрын зураг', name: 'Google Maps', enables: 'Дэлгүүрийн байршил, хүргэлтийн газрын зураг.',
    fields: [f('GOOGLE_MAPS_API_KEY', 'Сервер түлхүүр'), f('NEXT_PUBLIC_GOOGLE_MAPS_KEY', 'Хөтчийн түлхүүр', false)] },
  { id: 'analytics', group: 'Маркетинг', name: 'Google Analytics · Facebook Pixel', enables: 'eseller-ийн хандалт, зар сурталчилгааны хэмжилт.',
    fields: [f('NEXT_PUBLIC_GA_ID', 'GA ID', false, true), f('NEXT_PUBLIC_FB_PIXEL_ID', 'FB Pixel ID', false, true)] },

  { id: 'database', group: 'Дэд бүтэц', name: 'Өгөгдлийн сан (MongoDB)',
    enables: 'Сайтын бүх өгөгдөл. Шинэ сан руу зөөхдөө эхлээд "Шинэ сан"-г оруулж хуулна, дараа нь "Идэвхтэй сан"-г сольж Шинэчилнэ.',
    fields: [f('DATABASE_URL', 'Идэвхтэй сан (connection string)', true, false, 'mongodb+srv://… — сангийн нэргүй бол /sarana_shop автоматаар нэмэгдэнэ'), f('MIGRATE_TARGET_DATABASE_URL', 'Шинэ сан (зөөх үед)', true, true)] },
  { id: 'vercel', group: 'Дэд бүтэц', name: 'Vercel (домэйн, тохиргоо)', locked: true, testable: true,
    enables: 'Дэлгүүрийн өөрийн домэйн автоматаар холбогдох, энэ хуудаснаас холболт тохируулах.',
    fields: [f('VERCEL_API_TOKEN', 'API токен'), f('VERCEL_PROJECT_ID', 'Project ID', false), f('VERCEL_TEAM_ID', 'Team ID', false, true)] },
  { id: 'blob', group: 'Дэд бүтэц', name: 'Файл хадгалалт (Vercel Blob)', locked: true, enables: 'Зураг, дижитал файл, баримт байршуулах.',
    fields: [f('BLOB_READ_WRITE_TOKEN', 'Токен')] },
];

/** Утга буцаахгүй — зөвхөн тохируулсан эсэх */
export function integrationStatus(i: Integration): { configured: boolean; partial: boolean; fields: { key: string; set: boolean }[] } {
  const fields = i.fields.map((x) => ({ key: x.key, set: !!process.env[x.key] }));
  const required = i.fields.filter((x) => !x.optional);
  const reqSet = required.filter((x) => !!process.env[x.key]).length;
  const anySet = fields.some((x) => x.set);
  return { configured: required.length ? reqSet === required.length : anySet, partial: anySet && reqSet < required.length, fields };
}

export const ALLOWED_KEYS = new Set(INTEGRATIONS.filter((i) => !i.locked).flatMap((i) => i.fields.map((x) => x.key)));

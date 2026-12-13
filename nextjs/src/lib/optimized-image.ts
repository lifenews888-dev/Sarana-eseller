// Next-ийн зураг шахагчаар (/_next/image) жижигрүүлсэн хаяг үүсгэх.
// Утаснаас оруулсан 1–5MB эх зургийг 168px картад шууд татахад удаан сүлжээнд 30+ секунд
// болж, бүх JS-ийн татаалтыг гацааж байсан.

// next.config.ts → images.remotePatterns-тай таарах ёстой
const OPTIMIZABLE_HOSTS = [
  /(^|\.)public\.blob\.vercel-storage\.com$/,
  /^res\.cloudinary\.com$/,
  /^images\.unsplash\.com$/,
  /\.googleusercontent\.com$/,
  /^cdnp\.cody\.mn$/,
  /^cdn\.eseller\.mn$/,
];

// Next 16-ийн анхдагч imageSizes + deviceSizes, qualities [75] (өөр утга /_next/image 400 буцаана)
const ALLOWED_WIDTHS = [32, 48, 64, 96, 128, 256, 384, 640, 750, 828, 1080, 1200, 1920, 2048, 3840];

function snapWidth(w: number): number {
  return ALLOWED_WIDTHS.find((x) => x >= w) ?? ALLOWED_WIDTHS[ALLOWED_WIDTHS.length - 1];
}

export function canOptimizeImage(src?: string | null): boolean {
  if (!src) return false;
  if (src.startsWith('/') && !src.startsWith('//') && !src.startsWith('/_next/')) return !src.endsWith('.svg');
  try {
    const u = new URL(src);
    return u.protocol === 'https:' && OPTIMIZABLE_HOSTS.some((re) => re.test(u.hostname)) && !u.pathname.endsWith('.svg');
  } catch {
    return false;
  }
}

export function optimizedImageUrl(src: string, width: number, quality = 75): string {
  return `/_next/image?url=${encodeURIComponent(src)}&w=${snapWidth(width)}&q=${quality}`;
}

/** 1x/2x srcSet — дэлгэцэн дээрх өргөн (CSS px)-ээр. */
export function optimizedSrcSet(src: string, displayWidth: number, quality = 75): string {
  return `${optimizedImageUrl(src, displayWidth, quality)} 1x, ${optimizedImageUrl(src, displayWidth * 2, quality)} 2x`;
}

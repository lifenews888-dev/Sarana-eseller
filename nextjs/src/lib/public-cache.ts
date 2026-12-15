import type { NextResponse } from 'next/server';

/**
 * Хэн ч харсан ижил (хувийн бус) нийтийн хариуг Vercel CDN дээр богино хугацаанд кэшлэнэ.
 * Олон хэрэглэгч зэрэг ороход өгөгдлийн сан руу очих хүсэлтийг эрс багасгана.
 */
export function withPublicCache<T extends NextResponse>(res: T, seconds = 30): T {
  res.headers.set('Cache-Control', `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}`);
  return res;
}

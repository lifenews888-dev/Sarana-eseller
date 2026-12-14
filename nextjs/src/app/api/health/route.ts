import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';

export const dynamic = 'force-dynamic';

// Хурдны оношилгоо: функц аль бүсэд ажиллаж байгаа, өгөгдлийн сан хүртэл хэдэн мс зарцуулж байгааг харуулна.
// Нууц мэдээлэл буцаахгүй (зөвхөн бүсийн код, хугацаа).
export async function GET() {
  let dbPingMs: number | null = null;
  try {
    const t = Date.now();
    await prisma.$runCommandRaw({ ping: 1 });
    dbPingMs = Date.now() - t;
  } catch { dbPingMs = null; }

  return NextResponse.json({
    ok: true,
    service: 'sarana-eseller',
    region: process.env.VERCEL_REGION || null,
    dbPingMs,
    checks: {
      uploadStorage: {
        configured: Boolean(process.env.BLOB_READ_WRITE_TOKEN),
      },
    },
    timestamp: new Date().toISOString(),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

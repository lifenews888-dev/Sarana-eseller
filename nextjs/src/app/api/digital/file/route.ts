import { NextRequest, NextResponse } from 'next/server';
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client';
import { getAuthUser } from '@/lib/api-auth';

// POST /api/digital/file — дижитал барааны файлыг хөтчөөс шууд Vercel Blob руу оруулах токен (100MB хүртэл).
// Файлын хаяг санамсаргүй нэртэй; худалдан авагчид зөвхөн төлбөр баталгаажсаны дараа /api/digital/[id]/download-оор өгнө.
const ALLOWED = [
  'application/pdf', 'application/zip', 'application/x-zip-compressed', 'application/epub+zip',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/msword', 'application/vnd.ms-excel', 'application/octet-stream',
  'audio/mpeg', 'audio/wav', 'video/mp4', 'image/png', 'image/jpeg', 'image/svg+xml',
  'application/postscript', 'application/x-photoshop', 'image/vnd.adobe.photoshop',
];

export async function POST(req: NextRequest) {
  const body = (await req.json()) as HandleUploadBody;
  try {
    const result = await handleUpload({
      body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        // Токен авах үед л нэвтрэлт шаардана (upload дууссаны мэдэгдэл Vercel-ээс ирнэ)
        const user = getAuthUser(req);
        if (!user) throw new Error('Нэвтрэх шаардлагатай');
        if (!/^digital\//.test(pathname)) throw new Error('Буруу зам');
        return {
          allowedContentTypes: ALLOWED,
          maximumSizeInBytes: 100 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ userId: user.id }),
        };
      },
      onUploadCompleted: async () => {},
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Upload алдаа' }, { status: 400 });
  }
}

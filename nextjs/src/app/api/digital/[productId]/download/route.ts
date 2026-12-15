import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireAuth, errorJson, json } from '@/lib/api-auth';
import { markDelivered } from '@/lib/escrow';

// GET /api/digital/[productId]/download — download a digital product
export async function GET(
  req: NextRequest,
  ctx: { params: Promise<{ productId: string }> }
) {
  const user = requireAuth(req);
  if (user instanceof NextResponse) return user;

  const { productId } = await ctx.params;

  try {
    // 1. Find the digital product
    const digital = await prisma.digitalProduct.findUnique({
      where: { productId },
      include: { product: { select: { name: true } } },
    });

    if (!digital) {
      return errorJson('Дижитал бараа олдсонгүй', 404);
    }

    // 2. Төлбөр баталгаажсан аль ч захиалгад энэ бараа байгаа эсэх (өмнө нь зөвхөн нэг захиалгыг шалгадаг алдаатай байв)
    const paid = await prisma.order.findMany({
      where: { userId: user.id, status: { in: ['confirmed', 'preparing', 'ready', 'delivering', 'delivered'] } },
      select: { id: true, status: true, items: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    const order = paid.find((o) => ((o.items || []) as Record<string, unknown>[]).some((item) =>
      item.productId === productId || item.product === productId || item.id === productId));
    if (!order) {
      return errorJson('Та энэ бүтээгдэхүүнийг худалдаж аваагүй эсвэл төлбөр баталгаажаагүй байна', 403);
    }

    // 3. Find or create download record
    let download = await prisma.digitalDownload.findFirst({
      where: {
        digitalProductId: digital.id,
        userId: user.id,
      },
    });

    if (download) {
      // Check download limit
      if (download.downloadCount >= digital.maxDownloads) {
        return errorJson(
          `Татах хязгаар хэтэрсэн (${digital.maxDownloads} удаа)`,
          403
        );
      }

      // Increment download count
      download = await prisma.digitalDownload.update({
        where: { id: download.id },
        data: {
          downloadCount: { increment: 1 },
          downloadedAt: new Date(),
        },
      });
    } else {
      // Create new download record
      download = await prisma.digitalDownload.create({
        data: {
          digitalProductId: digital.id,
          userId: user.id,
          orderId: order.id,
          downloadCount: 1,
          downloadedAt: new Date(),
        },
      });
    }

    // Зөвхөн дижитал бараатай захиалга — татаж авснаар хүргэгдсэнд тооцно (72ц дараа дэлгүүрт шилжинэ)
    if (order.status !== 'delivered') {
      const ids = ((order.items || []) as Record<string, unknown>[])
        .map((i) => (typeof i.productId === 'string' ? i.productId : typeof i.product === 'string' ? i.product : ''))
        .filter(Boolean);
      const nonDigital = await prisma.product.count({ where: { id: { in: ids }, NOT: { entityType: 'DIGITAL' } } }).catch(() => 1);
      if (nonDigital === 0) {
        const moved = await prisma.order.updateMany({ where: { id: order.id, status: { not: 'delivered' } }, data: { status: 'delivered' } });
        if (moved.count > 0) await markDelivered(order.id).catch(() => null);
      }
    }

    return json({
      url: digital.fileUrl,
      downloadsRemaining: digital.maxDownloads - download.downloadCount,
      fileName: digital.product.name,
      fileType: digital.fileType,
      fileSize: digital.fileSize,
    });
  } catch (e: unknown) {
    return errorJson((e as Error).message, 500);
  }
}

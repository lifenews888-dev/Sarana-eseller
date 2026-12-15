import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireSeller, getShopForUser, errorJson, json } from '@/lib/api-auth';
import { getSafeImageList } from '@/lib/image-url';

// POST /api/digital/upload — create a digital product record
export async function POST(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof NextResponse) return user;

  try {
    const shopId = await getShopForUser(user.id);
    if (!shopId) return errorJson('Дэлгүүр олдсонгүй', 404);

    const body = await req.json();
    const { productId, fileUrl, fileType, fileSize, maxDownloads } = body;

    if (!productId || !fileUrl || !fileType) {
      return errorJson('productId, fileUrl, fileType шаардлагатай', 400);
    }
    // Зөвхөн манай Vercel Blob сан дахь файл (гадны холбоос худалдах боломжгүй)
    let host = '';
    try { host = new URL(String(fileUrl)).hostname; } catch { host = ''; }
    if (!host.endsWith('.blob.vercel-storage.com')) return errorJson('Файлыг eseller-ээр дамжуулж оруулна уу', 400);

    // Verify product belongs to this seller
    const product = await prisma.product.findFirst({
      where: { id: productId, userId: user.id },
    });

    if (!product) {
      return errorJson('Бүтээгдэхүүн олдсонгүй', 404);
    }

    // Check if digital product already exists for this product
    const existing = await prisma.digitalProduct.findUnique({
      where: { productId },
    });

    if (existing) {
      // Update existing record
      const updated = await prisma.digitalProduct.update({
        where: { productId },
        data: {
          fileUrl,
          fileType,
          fileSize: fileSize || 0,
          maxDownloads: maxDownloads || 5,
        },
      });
      return json(updated);
    }

    // Create new digital product record
    const digital = await prisma.digitalProduct.create({
      data: {
        productId,
        fileUrl,
        fileType,
        fileSize: fileSize || 0,
        maxDownloads: maxDownloads || 5,
      },
    });

    // Mark product as DIGITAL entityType
    await prisma.product.update({
      where: { id: productId },
      data: { entityType: 'DIGITAL' },
    });

    return json(digital, 201);
  } catch (e: unknown) {
    return errorJson((e as Error).message, 500);
  }
}

// GET /api/digital/upload — list seller's digital products
export async function GET(req: NextRequest) {
  const user = requireSeller(req);
  if (user instanceof NextResponse) return user;

  // ?productId= — нэг барааны файлын мэдээлэл (засах маягтад)
  const one = req.nextUrl.searchParams.get('productId');
  if (one) {
    if (!/^[a-f0-9]{24}$/i.test(one)) return errorJson('productId буруу', 400);
    const owned = await prisma.product.findFirst({ where: { id: one, userId: user.id }, select: { id: true } });
    if (!owned) return errorJson('Бүтээгдэхүүн олдсонгүй', 404);
    const d = await prisma.digitalProduct.findUnique({ where: { productId: one } });
    return json(d ? { fileUrl: d.fileUrl, fileType: d.fileType, fileSize: d.fileSize, maxDownloads: d.maxDownloads } : null);
  }

  try {
    const products = await prisma.product.findMany({
      where: { userId: user.id },
      select: { id: true, name: true, price: true, images: true, emoji: true },
      orderBy: { name: 'asc' },
    });

    const digitalProducts = await prisma.digitalProduct.findMany({
      where: {
        productId: { in: products.map((p) => p.id) },
      },
      include: {
        product: { select: { id: true, name: true, price: true, emoji: true, images: true } },
        downloads: { select: { id: true } },
      },
    });

    const digitalsWithCount = digitalProducts.map((dp) => {
      const { downloads, ...rest } = dp;
      return {
        ...rest,
        product: rest.product ? { ...rest.product, images: getSafeImageList(rest.product.images) } : null,
        totalDownloads: downloads.length,
      };
    });

    return json({
      products: products.map((product) => ({ ...product, images: getSafeImageList(product.images) })),
      digitalProducts: digitalsWithCount,
    });
  } catch (e: unknown) {
    return errorJson((e as Error).message, 500);
  }
}

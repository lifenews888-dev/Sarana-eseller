import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest, json, errorJson } from '@/lib/api-auth';
import { cleanPostInput } from '@/lib/shop-posts';

// GET /api/store/posts — дэлгүүрийн бүх нийтлэл (ноорог орно)
export async function GET(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const posts = await prisma.shopPost.findMany({ where: { shopId: ctx.shopId }, orderBy: { updatedAt: 'desc' }, take: 200 });
  return json(posts);
}

// POST /api/store/posts — шинэ нийтлэл
export async function POST(req: NextRequest) {
  const ctx = await requireShopForRequest(req);
  if (ctx instanceof NextResponse) return ctx;
  const input = cleanPostInput(await req.json().catch(() => ({})));
  if (!input.title) return errorJson('Гарчиг оруулна уу');
  if (!input.content) return errorJson('Агуулга оруулна уу');
  const post = await prisma.shopPost.create({
    data: { ...input, shopId: ctx.shopId, publishedAt: input.published ? new Date() : null },
  });
  return json(post, 201);
}

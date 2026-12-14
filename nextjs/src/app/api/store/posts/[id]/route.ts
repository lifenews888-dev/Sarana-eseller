import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { requireShopForRequest, json, errorJson } from '@/lib/api-auth';
import { cleanPostInput } from '@/lib/shop-posts';

type Ctx = { params: Promise<{ id: string }> };

async function own(req: NextRequest, ctx: Ctx) {
  const auth = await requireShopForRequest(req);
  if (auth instanceof NextResponse) return auth;
  const { id } = await ctx.params;
  if (!/^[a-f\d]{24}$/i.test(id)) return errorJson('Олдсонгүй', 404);
  const post = await prisma.shopPost.findFirst({ where: { id, shopId: auth.shopId } });
  if (!post) return errorJson('Олдсонгүй', 404);
  return post;
}

// PUT /api/store/posts/:id — засах / нийтлэх
export async function PUT(req: NextRequest, ctx: Ctx) {
  const post = await own(req, ctx);
  if (post instanceof NextResponse) return post;
  const input = cleanPostInput(await req.json().catch(() => ({})));
  if (!input.title) return errorJson('Гарчиг оруулна уу');
  if (!input.content) return errorJson('Агуулга оруулна уу');
  const updated = await prisma.shopPost.update({
    where: { id: post.id },
    data: { ...input, publishedAt: input.published ? (post.publishedAt || new Date()) : null },
  });
  return json(updated);
}

// DELETE /api/store/posts/:id
export async function DELETE(req: NextRequest, ctx: Ctx) {
  const post = await own(req, ctx);
  if (post instanceof NextResponse) return post;
  await prisma.shopPost.delete({ where: { id: post.id } });
  return json({ deleted: true });
}

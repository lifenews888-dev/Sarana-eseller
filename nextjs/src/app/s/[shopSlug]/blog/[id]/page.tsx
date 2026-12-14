import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { ArrowLeft } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import SafeImage from '@/components/ui/SafeImage';
import ProductCard from '@/components/store/ProductCard';
import PostBody from '@/components/storefront/PostBody';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';
import { postExcerpt } from '@/lib/shop-posts';
import { getSafeImageList } from '@/lib/image-url';
import { publicProductWhere } from '@/lib/product-visibility';
import type { Product } from '@/lib/api';

type Props = { params: Promise<{ shopSlug: string; id: string }> };

async function loadPost(shopSlug: string, id: string) {
  if (!/^[a-f\d]{24}$/i.test(id)) return null;
  const loaded = await loadShopSite(shopSlug);
  if (!loaded) return null;
  const post = await prisma.shopPost.findFirst({ where: { id, shopId: loaded.shop.id, published: true } }).catch(() => null);
  return post ? { ...loaded, post } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { shopSlug, id } = await params;
  const data = await loadPost(shopSlug, id);
  if (!data) return { title: 'Олдсонгүй' };
  const { post, site } = data;
  const url = `https://eseller.mn/s/${site.slug}/blog/${post.id}`;
  const description = postExcerpt(post, 160);
  return {
    title: { absolute: `${post.title} — ${site.name}` },
    description,
    alternates: { canonical: url },
    openGraph: { type: 'article', title: post.title, description, url, images: post.coverImage ? [post.coverImage] : undefined },
  };
}

/** Нийтлэл: гарчиг, огноо, нүүр зураг, агуулга, холбогдох бараа */
export default async function ShopBlogPost({ params }: Props) {
  const { shopSlug, id } = await params;
  const data = await loadPost(shopSlug, id);
  if (!data) notFound();
  const { post, site } = data;

  // Уншсан тоо (алдаа гарвал хуудсыг зогсоохгүй)
  prisma.shopPost.update({ where: { id: post.id }, data: { views: { increment: 1 } } }).catch(() => null);

  const products = post.productIds.length
    ? await prisma.product.findMany({ where: { AND: [publicProductWhere({}), { id: { in: post.productIds }, shopId: post.shopId }] } }).catch(() => [])
    : [];
  const d = post.publishedAt;
  const date = d ? `${d.getFullYear()} оны ${d.getMonth() + 1}-р сарын ${d.getDate()}` : '';

  return (
    <ShopSiteShell site={site}>
      <article className="mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        <Link href={`${site.base}/blog`} className="inline-flex items-center gap-1 text-sm font-semibold no-underline" style={{ color: 'var(--esl-text-muted)' }}>
          <ArrowLeft className="h-4 w-4" /> Бүх нийтлэл
        </Link>
        <h1 className="m-0 mt-4 text-3xl font-black leading-tight tracking-tight sm:text-4xl" style={{ color: 'var(--esl-text-primary)' }}>{post.title}</h1>
        <p className="m-0 mt-3 text-sm" style={{ color: 'var(--esl-text-muted)' }}>{site.name}{date ? ` · ${date}` : ''}</p>
        {post.coverImage && (
          <div className="mt-6 overflow-hidden rounded-3xl">
            <SafeImage src={post.coverImage} alt={post.title} className="h-auto w-full object-cover" />
          </div>
        )}
        {post.excerpt && <p className="m-0 mt-8 text-lg font-semibold leading-relaxed" style={{ color: 'var(--esl-text-primary)' }}>{post.excerpt}</p>}
        <div className="mt-6"><PostBody content={post.content} /></div>
      </article>

      {products.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-14 sm:px-6">
          <h2 className="m-0 mb-5 text-2xl font-black" style={{ color: 'var(--esl-text-primary)' }}>Нийтлэлд дурдсан бараа</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-4">
            {products.map((p) => (
              <ProductCard key={p.id}
                product={JSON.parse(JSON.stringify({ ...p, _id: p.id, images: getSafeImageList(p.images) })) as Product}
                href={`${site.base}/p/${p.id}`} accent={site.primaryColor} />
            ))}
          </div>
        </section>
      )}
    </ShopSiteShell>
  );
}

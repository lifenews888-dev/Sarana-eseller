import { notFound } from 'next/navigation';
import Link from 'next/link';
import type { Metadata } from 'next';
import { prisma } from '@/lib/prisma';
import SafeImage from '@/components/ui/SafeImage';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';
import { postExcerpt } from '@/lib/shop-posts';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) return { title: 'Олдсонгүй' };
  return {
    title: { absolute: `Нийтлэл — ${loaded.site.name}` },
    description: `${loaded.site.name} дэлгүүрийн мэдээ, зөвлөгөө, шинэ барааны танилцуулга`,
    alternates: { canonical: `https://eseller.mn/s/${loaded.site.slug}/blog` },
  };
}

function dateLabel(d: Date | null) {
  return d ? `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}` : '';
}

/** Дэлгүүрийн нийтлэлийн жагсаалт */
export default async function ShopBlogList({ params }: Props) {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) notFound();
  const { shop, site } = loaded;
  const posts = await prisma.shopPost.findMany({
    where: { shopId: shop.id, published: true },
    orderBy: { publishedAt: 'desc' },
    take: 60,
    select: { id: true, title: true, excerpt: true, content: true, coverImage: true, publishedAt: true },
  });

  return (
    <ShopSiteShell site={site}>
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <h1 className="m-0 text-3xl font-black tracking-tight sm:text-4xl" style={{ color: 'var(--esl-text-primary)' }}>Нийтлэл</h1>
        <p className="m-0 mt-2 text-sm" style={{ color: 'var(--esl-text-muted)' }}>{site.name}-ийн мэдээ, зөвлөгөө</p>
        {posts.length === 0 ? (
          <p className="mt-10 text-sm" style={{ color: 'var(--esl-text-muted)' }}>Одоогоор нийтлэл алга.</p>
        ) : (
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((p) => (
              <Link key={p.id} href={`${site.base}/blog/${p.id}`} className="group no-underline">
                <div className="aspect-[16/10] overflow-hidden rounded-2xl" style={{ background: `color-mix(in srgb, ${site.primaryColor} 14%, var(--esl-bg-section))` }}>
                  {p.coverImage && <SafeImage src={p.coverImage} alt={p.title} className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />}
                </div>
                <p className="m-0 mt-3 text-xs" style={{ color: 'var(--esl-text-muted)' }}>{dateLabel(p.publishedAt)}</p>
                <h2 className="m-0 mt-1 text-lg font-black leading-snug" style={{ color: 'var(--esl-text-primary)' }}>{p.title}</h2>
                <p className="m-0 mt-1.5 line-clamp-3 text-sm leading-relaxed" style={{ color: 'var(--esl-text-secondary)' }}>{postExcerpt(p)}</p>
              </Link>
            ))}
          </div>
        )}
      </main>
    </ShopSiteShell>
  );
}

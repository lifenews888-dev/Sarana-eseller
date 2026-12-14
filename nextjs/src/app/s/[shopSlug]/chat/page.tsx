import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import ShopChatView from '@/components/storefront/ShopChatView';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadShopSite((await params).shopSlug);
  return { title: { absolute: loaded ? `Чат — ${loaded.site.name}` : 'Олдсонгүй' }, robots: { index: false } };
}

/** Дэлгүүрийн вэбсайт дээрх худалдан авагчийн чат */
export default async function ShopChatPage({ params }: Props) {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) notFound();
  return (
    <ShopSiteShell site={loaded.site}>
      <ShopChatView shopId={loaded.shop.id} />
    </ShopSiteShell>
  );
}

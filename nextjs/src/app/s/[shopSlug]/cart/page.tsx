import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import CartView from '@/components/cart/CartView';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadShopSite((await params).shopSlug);
  return { title: { absolute: loaded ? `Сагс — ${loaded.site.name}` : 'Олдсонгүй' }, robots: { index: false } };
}

/** Дэлгүүрийн вэбсайтын сагс: eseller-ийн цэсгүй, дэлгүүрийн толгой/хөлтэй */
export default async function ShopCartPage({ params }: Props) {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) notFound();
  return (
    <ShopSiteShell site={loaded.site}>
      <CartView />
    </ShopSiteShell>
  );
}

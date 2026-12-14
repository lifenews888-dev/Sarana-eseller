import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import CheckoutView from '@/components/checkout/CheckoutView';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadShopSite((await params).shopSlug);
  return { title: { absolute: loaded ? `Захиалга — ${loaded.site.name}` : 'Олдсонгүй' }, robots: { index: false } };
}

/** Дэлгүүрийн вэбсайтын төлбөрийн хуудас: eseller-ийн цэсгүй, дэлгүүрийн толгой/хөлтэй */
export default async function ShopCheckoutPage({ params }: Props) {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) notFound();
  return (
    <ShopSiteShell site={loaded.site}>
      <CheckoutView />
    </ShopSiteShell>
  );
}

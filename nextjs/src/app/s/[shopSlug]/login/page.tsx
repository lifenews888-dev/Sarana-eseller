import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import LoginView from '@/components/auth/LoginView';
import { ShopSiteShell } from '@/components/storefront/ShopSiteContext';
import { loadShopSite } from '@/lib/shop-site';

type Props = { params: Promise<{ shopSlug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const loaded = await loadShopSite((await params).shopSlug);
  return { title: { absolute: loaded ? `Нэвтрэх — ${loaded.site.name}` : 'Олдсонгүй' }, robots: { index: false } };
}

/** Дэлгүүрийн вэбсайтын нэвтрэх хуудас: дэлгүүрийн толгой/хөлтэй, худалдан авагчаар */
export default async function ShopLoginPage({ params }: Props) {
  const loaded = await loadShopSite((await params).shopSlug);
  if (!loaded) notFound();
  return (
    <ShopSiteShell site={loaded.site}>
      <LoginView />
    </ShopSiteShell>
  );
}

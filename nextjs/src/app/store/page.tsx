import StoreClient from './StoreClient';
import { getActiveBanners, getMarketplaceItems } from '@/lib/storefront-data';
import { getCategoryCounts } from '@/lib/category-counts';

// Каталог, hero баннерыг серверт урьдчилан бэлдэж HTML-д оруулна: JS ачаалагдах хүртэл
// хоосон skeleton, демо улаан баннер харагдахгүй. 60 секунд тутам шинэчлэгдэнэ.
export const revalidate = 60;

export default async function StorePage() {
  const [products, hero, counts] = await Promise.allSettled([getMarketplaceItems(60), getActiveBanners('HERO'), getCategoryCounts()]);
  const listingCounts = counts.status === 'fulfilled'
    ? Object.fromEntries(Object.entries(counts.value).map(([k, v]) => [k, v.listings]))
    : {};
  return (
    <StoreClient
      initialProducts={products.status === 'fulfilled' ? products.value : null}
      initialHeroBanners={hero.status === 'fulfilled' ? hero.value : null}
      listingCounts={listingCounts}
    />
  );
}

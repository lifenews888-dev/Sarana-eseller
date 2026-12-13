import StoreClient from './StoreClient';
import { getActiveBanners, getMarketplaceItems } from '@/lib/storefront-data';

// Каталог, hero баннерыг серверт урьдчилан бэлдэж HTML-д оруулна: JS ачаалагдах хүртэл
// хоосон skeleton, демо улаан баннер харагдахгүй. 60 секунд тутам шинэчлэгдэнэ.
export const revalidate = 60;

export default async function StorePage() {
  const [products, hero] = await Promise.allSettled([getMarketplaceItems(60), getActiveBanners('HERO')]);
  return (
    <StoreClient
      initialProducts={products.status === 'fulfilled' ? products.value : null}
      initialHeroBanners={hero.status === 'fulfilled' ? hero.value : null}
    />
  );
}

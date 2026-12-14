'use client';

import { createContext, useContext } from 'react';
import { ShopSiteHeader, ShopSiteFooter } from './ShopSiteChrome';
import { useCartStore } from '@/lib/cart';
import { useHydrated } from '@/lib/hooks/useHydrated';
import { shopThemeStyle, type ShopTheme } from '@/lib/shop-theme';

export type ShopSite = {
  /** 'seller' = борлуулагчийн дэлгүүр (олон нийлүүлэгчийн бараа, эзэмшигч нь борлуулагч) */
  kind?: 'shop' | 'seller';
  slug: string;
  base: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  phone: string;
  email: string;
  location: string;
  footerText: string;
  theme: ShopTheme;
  announcement: string;
  hasBlog: boolean;
  about: string;
  socials: { key: string; label: string; url: string }[];
  hasFaq: boolean;
};

const ShopSiteContext = createContext<ShopSite | null>(null);

/** Дэлгүүрийн вэбсайт дотор бол тухайн дэлгүүрийн мэдээлэл, eseller.mn-ийн ерөнхий хуудсанд null. */
export function useShopSite(): ShopSite | null {
  return useContext(ShopSiteContext);
}

/**
 * Замыг тухайн орчинд тохируулна: дэлгүүрийн сайт дотор "/cart" → "/s/slug/cart" (эсвэл өөрийн домайн дээр "/cart"),
 * eseller.mn дээр өөрчлөхгүй. "/store" = дэлгүүрийн нүүр, "/product/:id" = дэлгүүрийн барааны хуудас.
 */
export function useSitePath(): (path: string) => string {
  const site = useShopSite();
  return (path: string) => {
    if (!site) return path;
    if (path === '/store' || path === '/') return site.base || '/';
    const m = path.match(/^\/product\/(.+)$/);
    if (m) return `${site.base}/p/${m[1]}`;
    // Борлуулагчийн дэлгүүрт чат нь нийлүүлэгч дэлгүүртэй — eseller-ийн чатаар
    if (path === '/chat' && site.kind === 'seller') return 'https://eseller.mn/dashboard/chat';
    if (path === '/cart' || path === '/checkout' || path === '/login' || path === '/chat' || path === '/blog') return `${site.base}${path}`;
    return path;
  };
}

export function ShopSiteShell({ site, children }: { site: ShopSite; children: React.ReactNode }) {
  const hydrated = useHydrated();
  const items = useCartStore((s) => s.items);
  const cartCount = hydrated ? items.reduce((n, i) => n + (i.qty || 1), 0) : 0;
  return (
    <ShopSiteContext.Provider value={site}>
      <div className="flex min-h-screen flex-col" style={shopThemeStyle(site.primaryColor, site.theme)}>
        <ShopSiteHeader name={site.name} logoUrl={site.logoUrl} primaryColor={site.primaryColor} cartCount={cartCount} base={site.base} announcement={site.announcement} hasBlog={site.hasBlog} />
        <div className="flex-1">{children}</div>
        <ShopSiteFooter name={site.name} phone={site.phone} email={site.email} location={site.location} footerText={site.footerText} primaryColor={site.primaryColor}
          base={site.base} about={site.about} socials={site.socials} hasBlog={site.hasBlog} hasFaq={site.hasFaq} />
      </div>
    </ShopSiteContext.Provider>
  );
}

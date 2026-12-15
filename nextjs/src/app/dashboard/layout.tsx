'use client';

import { useEffect, useState } from 'react';
import ShopSwitcher, { setActiveShop, type OwnerStore, type ShopAllowance } from '@/components/dashboard/ShopSwitcher';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useAuth } from '@/lib/auth';
import { useShopTypeStore, type ShopType } from '@/lib/shop-type-store';
import Sidebar, { type SidebarSection } from '@/components/dashboard/Sidebar';
import EsellerWordmark from '@/components/shared/EsellerWordmark';

// ═══════════════════════════════════════════════════════
// Shared sections (used by both product and service)
// ═══════════════════════════════════════════════════════

// Дэлгүүр эзний өдөр тутмын гол ажил — цөөн, тодорхой (өмнө нь 36 зүйл байсан;
// серверт холбогдоогүй/хоосон хуудсуудыг цэснээс хассан, URL-аар орох боломжтой хэвээр).
const SAMBAR_PRODUCT: SidebarSection = {
  title: 'Дэлгүүр',
  items: [
    { href: '/dashboard/store', icon: '🏠', label: 'Самбар' },
    { href: '/dashboard/store/orders', icon: '📋', label: 'Захиалга' },
    { href: '/dashboard/store/products', icon: '📦', label: 'Бараа' },
    { href: '/dashboard/store/sellers', icon: '🤝', label: 'Борлуулагчид' },
    { href: '/dashboard/store/money', icon: '💰', label: 'Мөнгө & комисс', isNew: true },
    { href: '/dashboard/store/chat', icon: '💬', label: 'Чат' },
    { href: '/dashboard/store/reviews', icon: '⭐', label: 'Сэтгэгдэл' },
    { href: '/dashboard/store/promo-codes', icon: '🏷️', label: 'Промо код' },
    { href: '/dashboard/store/trust', icon: '🛡️', label: 'Итгэлийн шаардлага', isNew: true },
    { href: '/dashboard/store/settings', icon: '⚙️', label: 'Тохиргоо' },
  ],
};

const SAMBAR_SERVICE: SidebarSection = {
  title: 'Дэлгүүр',
  items: [
    { href: '/dashboard/store', icon: '🏠', label: 'Самбар' },
    { href: '/dashboard/store/orders', icon: '📋', label: 'Захиалга' },
    { href: '/dashboard/store/money', icon: '💰', label: 'Мөнгө & комисс', isNew: true },
    { href: '/dashboard/store/chat', icon: '💬', label: 'Чат' },
    { href: '/dashboard/store/reviews', icon: '⭐', label: 'Сэтгэгдэл' },
    { href: '/dashboard/store/trust', icon: '🛡️', label: 'Итгэлийн шаардлага', isNew: true },
    { href: '/dashboard/store/settings', icon: '⚙️', label: 'Тохиргоо' },
  ],
};

// Барааны нэмэлт хэрэгсэл — анхдагчаар хураасан
const PRODUCT_MANAGEMENT: SidebarSection = {
  title: 'Барааны хэрэгсэл',
  collapsed: true,
  items: [
    { href: '/dashboard/store/categories', icon: '📂', label: 'Ангилал' },
    { href: '/dashboard/store/inventory', icon: '📊', label: 'Нөөц' },
    { href: '/dashboard/store/products/bulk', icon: '📄', label: 'CSV-ээр оруулах' },
    { href: '/dashboard/store/dropship', icon: '🚚', label: 'Dropshipping' },
    { href: '/dashboard/store/cargo', icon: '📦', label: 'Карго', isNew: true },
  ],
};

const SERVICE_MANAGEMENT: SidebarSection = {
  title: 'Үйлчилгээ',
  items: [
    { href: '/dashboard/store/services', icon: '🛎️', label: 'Үйлчилгээнүүд' },
    { href: '/dashboard/store/bookings', icon: '📅', label: 'Цаг захиалга' },
    { href: '/dashboard/store/working-hours', icon: '🕐', label: 'Цагийн хуваарь' },
  ],
};

// Хуучин нэрүүдийг бусад entity цэс ашигладаг тул хадгална
const CUSTOMER_SALES: SidebarSection = {
  title: 'Борлуулалт',
  items: [
    { href: '/dashboard/store/sellers', icon: '🤝', label: 'Борлуулагчид' },
    { href: '/dashboard/store/promo-codes', icon: '🏷️', label: 'Промо код' },
    { href: '/dashboard/store/reviews', icon: '⭐', label: 'Сэтгэгдэл' },
  ],
};

const AI_SECTION: SidebarSection = {
  title: 'Маркетинг & өсөлт',
  collapsed: true,
  items: [
    { href: '/dashboard/store/ai-poster', icon: '🎨', label: 'AI постер' },
    { href: '/dashboard/store/marketing', icon: '📢', label: 'Маркетинг' },
    { href: '/dashboard/store/analytics', icon: '📈', label: 'Хандалт & тайлан' },
  ],
};

const STORE_SETTINGS: SidebarSection = {
  title: 'Дэлгүүрийн тохиргоо',
  collapsed: true,
  items: [
    { href: '/dashboard/store/store-settings', icon: '🎨', label: 'Нүүр хуудас & дизайн' },
    { href: '/dashboard/store/domain', icon: '🌐', label: 'Вэбсайт & домайн' },
    { href: '/dashboard/store/blog', icon: '📝', label: 'Нийтлэл' },
    { href: '/dashboard/store/chat-settings', icon: '💬', label: 'Чат тохиргоо' },
    { href: '/dashboard/store/integrations', icon: '🔗', label: 'Бараа оруулах' },
    { href: '/dashboard/store/settings/shop-type', icon: '🏪', label: 'Дэлгүүрийн төрөл' },
    { href: '/dashboard/store/package', icon: '👑', label: 'Миний багц' },
  ],
};

// ═══════════════════════════════════════════════════════
// Entity-specific sidebar sections
// ═══════════════════════════════════════════════════════

const PRE_ORDER_MANAGEMENT: SidebarSection = {
  title: 'Захиалгын удирдлага',
  items: [
    { href: '/dashboard/store/catalog', icon: '📖', label: 'Бараа каталог' },
    { href: '/dashboard/store/queue', icon: '📋', label: 'Захиалгын дараалал', isNew: true },
    { href: '/dashboard/store/batches', icon: '📦', label: 'Багцын захиалга', isNew: true },
    { href: '/dashboard/store/tracking', icon: '📍', label: 'Ачааны мөрдөлт', isNew: true },
    { href: '/dashboard/store/deposits', icon: '💳', label: 'Урьдчилгаа', isNew: true },
    { href: '/dashboard/store/waitlist', icon: '👥', label: 'Хүлээлтийн жагсаалт' },
  ],
};

const AGENT_MANAGEMENT: SidebarSection = {
  title: 'Агентын удирдлага',
  items: [
    { href: '/dashboard/store/listings', icon: '🏠', label: 'Зарууд' },
    { href: '/messages', icon: '✉️', label: 'Зарын мессеж', isNew: true },
    { href: '/dashboard/store/listings/new?entityType=agent', icon: '➕', label: 'Зар нэмэх' },
    { href: '/dashboard/store/map', icon: '🗺️', label: 'Байршлын зураг' },
    { href: '/dashboard/store/inquiries', icon: '📩', label: 'Хариу хүсэлт' },
    { href: '/dashboard/store/profile', icon: '👤', label: 'Профайл' },
  ],
};

const COMPANY_MANAGEMENT: SidebarSection = {
  title: 'Компанийн удирдлага',
  items: [
    { href: '/dashboard/store/projects', icon: '🏗️', label: 'Төслүүд' },
    { href: '/dashboard/store/listings/new?entityType=company', icon: '➕', label: 'Төсөл нэмэх' },
    { href: '/dashboard/store/gallery', icon: '🖼️', label: 'Бүтээгдэхүүний галерей' },
    { href: '/dashboard/store/documents', icon: '📄', label: 'Баримт бичиг' },
    { href: '/dashboard/store/inquiries', icon: '📩', label: 'Хүсэлт / Inquiry' },
    { href: '/dashboard/store/promote', icon: '⭐', label: 'VIP байршил' },
  ],
};

const AUTO_DEALER_MANAGEMENT: SidebarSection = {
  title: 'Авто удирдлага',
  items: [
    { href: '/dashboard/store/vehicles', icon: '🚗', label: 'Машины жагсаалт' },
    { href: '/dashboard/store/listings/new?entityType=auto_dealer', icon: '➕', label: 'Машин нэмэх' },
    { href: '/dashboard/store/test-drives', icon: '📅', label: 'Тест драйв захиалга' },
    { href: '/dashboard/store/specs', icon: '📄', label: 'Техник үзүүлэлт' },
    { href: '/dashboard/store/pricing', icon: '📊', label: 'Үнийн харьцуулалт' },
  ],
};

const DIGITAL_MANAGEMENT: SidebarSection = {
  title: 'Дижитал удирдлага',
  items: [
    { href: '/dashboard/store/files', icon: '📁', label: 'Файлууд' },
    { href: '/dashboard/store/downloads', icon: '⬇️', label: 'Татаж авалтууд' },
    { href: '/dashboard/store/licenses', icon: '🔑', label: 'Лицензүүд' },
  ],
};

// ═══════════════════════════════════════════════════════
// Build seller sidebar based on shopType + entityType
// ═══════════════════════════════════════════════════════

function getSellerSections(shopType: ShopType, entityType?: string): SidebarSection[] {
  // Entity-specific dashboards
  if (entityType === 'pre_order') {
    return [SAMBAR_SERVICE, PRE_ORDER_MANAGEMENT, CUSTOMER_SALES, AI_SECTION, STORE_SETTINGS];
  }
  if (entityType === 'agent') {
    return [SAMBAR_SERVICE, AGENT_MANAGEMENT, AI_SECTION, STORE_SETTINGS];
  }
  if (entityType === 'company') {
    return [SAMBAR_SERVICE, COMPANY_MANAGEMENT, CUSTOMER_SALES, AI_SECTION, STORE_SETTINGS];
  }
  if (entityType === 'auto_dealer') {
    return [SAMBAR_SERVICE, AUTO_DEALER_MANAGEMENT, CUSTOMER_SALES, AI_SECTION, STORE_SETTINGS];
  }
  if (entityType === 'digital') {
    return [SAMBAR_SERVICE, DIGITAL_MANAGEMENT, CUSTOMER_SALES, AI_SECTION, STORE_SETTINGS];
  }

  // ShopType-based (original logic)
  if (shopType === 'service') {
    return [SAMBAR_SERVICE, SERVICE_MANAGEMENT, CUSTOMER_SALES, AI_SECTION, STORE_SETTINGS];
  }
  if (shopType === 'hybrid') {
    return [SAMBAR_PRODUCT, SERVICE_MANAGEMENT, PRODUCT_MANAGEMENT, AI_SECTION, STORE_SETTINGS];
  }

  // product (default)
  return [SAMBAR_PRODUCT, PRODUCT_MANAGEMENT, AI_SECTION, STORE_SETTINGS];
}

// ═══════════════════════════════════════════════════════
// Other role sidebars
// ═══════════════════════════════════════════════════════

const ADMIN_SECTIONS: SidebarSection[] = [
  // Өдөр бүр шийдэх ажил — «Хийх ажил»-ын тоо эдгээр мөрөнд гарна
  {
    title: 'Өдөр тутмын ажил',
    items: [
      { href: '/dashboard/admin', icon: '📊', label: 'Самбар' },
      { href: '/dashboard/admin/affiliates', icon: '🪪', label: 'Борлуулагчийн өргөдөл' },
      { href: '/dashboard/admin/drivers', icon: '🚚', label: 'Жолоочийн өргөдөл' },
      { href: '/dashboard/admin/fraud', icon: '🚨', label: 'Шударга байдал' },
      { href: '/dashboard/admin/disputes', icon: '⚠️', label: 'Маргаан' },
      { href: '/dashboard/admin/returns', icon: '🔄', label: 'Буцаалт' },
      { href: '/dashboard/admin/listing-reports', icon: '🚩', label: 'Зарын гомдол' },
      { href: '/dashboard/admin/cargo', icon: '📦', label: 'Карго' },
      { href: '/dashboard/admin/herders', icon: '🐑', label: 'Малчид' },
      { href: '/dashboard/admin/corporate-orders', icon: '🏢', label: 'Байгууллагын захиалга' },
    ],
  },
  {
    title: 'Хүмүүс ба бараа',
    items: [
      { href: '/dashboard/admin/users', icon: '👥', label: 'Хэрэглэгчид' },
      { href: '/dashboard/admin/shops', icon: '🏪', label: 'Дэлгүүрүүд' },
      { href: '/dashboard/admin/sellers', icon: '🏷️', label: 'Борлуулагчид' },
      { href: '/dashboard/admin/products', icon: '🛍️', label: 'Барааны хяналт' },
      { href: '/dashboard/admin/categories', icon: '📂', label: 'Ангилал' },
      { href: '/messages', icon: '✉️', label: 'Зарын мессеж' },
      { href: '/dashboard/admin/chat-monitor', icon: '💬', label: 'Чат хяналт' },
    ],
  },
  {
    title: 'Мөнгө',
    items: [
      { href: '/dashboard/admin/commission', icon: '💰', label: 'Шимтгэл' },
      { href: '/dashboard/admin/revenue', icon: '💵', label: 'Орлого' },
      { href: '/dashboard/admin/vat-monitor', icon: '🧾', label: 'НӨАТ хяналт' },
    ],
  },
  {
    title: 'Сайт',
    collapsed: true,
    items: [
      { href: '/dashboard/admin/homepage', icon: '🏠', label: 'Нүүр хуудас' },
      { href: '/dashboard/admin/banners', icon: '🖼️', label: 'Баннер' },
      { href: '/dashboard/admin/site-settings', icon: '🌐', label: 'Сайтын тохиргоо' },
      { href: '/dashboard/admin/locations', icon: '📍', label: 'Байршил' },
    ],
  },
  {
    title: 'Систем',
    collapsed: true,
    items: [
      { href: '/dashboard/admin/integrations', icon: '🔌', label: 'Холболтууд' },
      { href: '/dashboard/admin/config', icon: '⚙️', label: 'Платформын тохиргоо' },
      { href: '/dashboard/admin/system-rules', icon: '🛡️', label: 'Системийн дүрэм' },
      { href: '/dashboard/admin/self-test', icon: '🧪', label: 'Системийн шалгалт' },
      { href: '/dashboard/admin/ai', icon: '🧠', label: 'AI шинжилгээ' },
      { href: '/dashboard/admin/analytics-dashboard', icon: '📈', label: 'Хандалтын тайлан' },
    ],
  },
  // Одоогоор ашиглагдаагүй тул цэснээс нуусан (хаягаар нээгдсээр): маркетинг кампанит ажил (SMS/имэйл
  // тохируулаагүй), Enterprise, гэрээт байгууллага/агент/нэхэмжлэл, инфлюэнсер.
];

const AFFILIATE_SECTIONS: SidebarSection[] = [
  {
    title: 'Борлуулагч',
    items: [
      { href: '/dashboard/affiliate', icon: '📊', label: 'Самбар' },
      { href: '/dashboard/affiliate/products', icon: '🛍️', label: 'Бараа сонгох' },
      { href: '/dashboard/affiliate/commissions', icon: '📈', label: 'Комиссын тайлан' },
      { href: '/dashboard/affiliate/wallet', icon: '💰', label: 'Шимтгэл авах', isNew: true },
    ],
  },
  {
    title: 'Хэрэгсэл',
    items: [
      { href: '/dashboard/affiliate/marketing', icon: '📢', label: 'Маркетинг' },
      { href: '/dashboard/chat', icon: '💬', label: 'Чат' },
      { href: '/dashboard/affiliate/influencer-apply', icon: '⭐', label: 'Инфлюэнсер', isNew: true },
    ],
  },
];

const DELIVERY_SECTIONS: SidebarSection[] = [
  {
    title: 'Жолооч',
    items: [
      { href: '/dashboard/delivery', icon: '🚚', label: 'Авах боломжтой' },
      { href: '/dashboard/delivery/active', icon: '📦', label: 'Миний хүргэлт' },
      { href: '/dashboard/delivery/history', icon: '📋', label: 'Түүх' },
      { href: '/dashboard/orders', icon: '🛍️', label: 'Миний худалдан авалт' },
      { href: '/become-driver', icon: '🪪', label: 'Жолоочийн бүртгэл' },
    ],
  },
  {
    // Жолооч нэг бүртгэлээрээ борлуулагч ч байж болно (үүрэг солигдохгүй)
    title: 'Нэмэлт орлого',
    items: [
      { href: '/become-affiliate', icon: '🤝', label: 'Борлуулагч' },
    ],
  },
];

const BUYER_SECTIONS: SidebarSection[] = [
  {
    title: 'Миний данс',
    items: [
      { href: '/dashboard', icon: '📊', label: 'Самбар' },
      { href: '/store', icon: '🛒', label: 'Дэлгүүр' },
      { href: '/dashboard/orders', icon: '📦', label: 'Захиалгууд' },
      { href: '/dashboard/listings', icon: '📋', label: 'Миний зарууд' },
      { href: '/messages', icon: '✉️', label: 'Зарын мессеж', isNew: true },
      { href: '/saved', icon: '🔖', label: 'Хадгалсан зар, хайлт', isNew: true },
      { href: '/dashboard/wishlist', icon: '❤️', label: 'Хүслийн жагсаалт' },
      { href: '/dashboard/chat', icon: '💬', label: 'Чат', isNew: true },
      { href: '/dashboard/addresses', icon: '📍', label: 'Хаягууд' },
    ],
  },
  {
    title: 'Нээгдэх боломж',
    items: [
      { href: '/feed', icon: '🗂️', label: 'Зарын булан' },
      { href: '/become-affiliate', icon: '📢', label: 'Борлуулагч болох' },
      { href: '/become-seller', icon: '🏪', label: 'Дэлгүүр нээх' },
      { href: '/dashboard/settings', icon: '⚙️', label: 'Тохиргоо' },
    ],
  },
];

const OTHER_ROLE_SECTIONS: Record<string, SidebarSection[]> = {
  admin: ADMIN_SECTIONS,
  superadmin: ADMIN_SECTIONS,
  affiliate: AFFILIATE_SECTIONS,
  delivery: DELIVERY_SECTIONS,
  buyer: BUYER_SECTIONS,
};

// ═══════════════════════════════════════════════════════
// Layout
// ═══════════════════════════════════════════════════════

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [ownerStores, setOwnerStores] = useState<OwnerStore[]>([]);
  const [allowance, setAllowance] = useState<ShopAllowance | null>(null);
  const { user } = useAuth();
  const router = useRouter();
  const [ready, setReady] = useState(false);

  const shopType = useShopTypeStore((s) => s.shopType);
  const loadShopType = useShopTypeStore((s) => s.load);

  useEffect(() => {
    const deferred = window.setTimeout(() => {
      if (typeof window !== 'undefined') {
        const token = localStorage.getItem('token');
        if (!token) {
          router.replace('/login');
        } else {
          setReady(true);
          // Олон дэлгүүр: идэвхтэй дэлгүүрийг тодорхойлж, shopType-ийг түүнээс ачаална
          fetch('/api/seller/my-stores', { headers: { Authorization: `Bearer ${token}` }, credentials: 'include' })
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              const stores: OwnerStore[] = Array.isArray(data?.stores) ? data.stores : [];
              setOwnerStores(stores);
              setAllowance(data?.allowance ?? null);
              const active = stores.find((s) => s.active);
              if (active) {
                try {
                  if (localStorage.getItem('eseller_shop_id') !== active.id) {
                    setActiveShop(active.id);
                  }
                } catch { /* ignore */ }
              }
            })
            .catch(() => {})
            .finally(() => loadShopType());
        }
      }
    }, 0);
    return () => window.clearTimeout(deferred);
  }, [router, loadShopType]);

  // Админ: хүлээгдэж буй ажлын тоо — цэс, доод цэсэнд тэмдэглэнэ (1 мин тутам, хуудас солигдоход)
  const isAdminUser = user?.role === 'admin' || user?.role === 'superadmin';
  const [adminCounts, setAdminCounts] = useState<Record<string, number>>({});
  const pathForCounts = usePathname();
  useEffect(() => {
    if (!isAdminUser) return;
    let alive = true;
    const load = () => {
      const token = (() => { try { return localStorage.getItem('token'); } catch { return null; } })();
      fetch('/api/admin/action-items', { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: 'include' })
        .then((r) => (r.ok ? r.json() : null))
        .then((b) => {
          if (!alive || !b?.success) return;
          const m: Record<string, number> = {};
          for (const it of b.data.items as { href: string; count: number }[]) {
            const path = it.href.split('?')[0];
            m[path] = (m[path] || 0) + it.count;
          }
          m['/dashboard/admin'] = b.data.total;
          setAdminCounts(m);
        })
        .catch(() => {});
    };
    load();
    const id = window.setInterval(load, 60_000);
    return () => { alive = false; window.clearInterval(id); };
  }, [isAdminUser, pathForCounts]);

  // Утасны цэс: нээсэн хуудастайгаа холбоотой — өөр хуудас руу шилжмэгц автоматаар хаагдана
  // (өмнө нь хаагдахгүй, шинэ хуудсыг халхалж "шилжихгүй байна" мэт харагддаг байсан)
  const pathname = usePathname();
  const [menuOpenAt, setMenuOpenAt] = useState<string | null>(null);
  const mobileOpen = menuOpenAt !== null && menuOpenAt === pathname;
  const setMobileOpen = (open: boolean) => setMenuOpenAt(open ? pathname : null);

  if (!ready) {
    return (
      <div className="min-h-screen bg-[var(--esl-bg-page)] flex items-center justify-center">
        <div className="text-[var(--esl-text-muted)] text-sm">Ачааллаж байна...</div>
      </div>
    );
  }

  const role = user?.role || 'buyer';
  const userEntityType = user?.entityType || undefined;
  const isSellerRole = ['seller', 'agent', 'company', 'auto_dealer', 'service'].includes(role);
  const isAdminRole = role === 'admin' || role === 'superadmin';
  const activeStore = ownerStores.find((st) => st.active);
  // Цэс нь хэрэглэгчийн биш, идэвхтэй ДЭЛГҮҮРИЙН төрлөөс хамаарна (нэг эзэн өөр өөр төрлийн
  // дэлгүүртэй байж болно). Дэлгүүргүй entity (агент, компани г.м) бол хэрэглэгчийн төрлийг ашиглана.
  const sidebarEntityType = activeStore?.entityType && activeStore.entityType !== 'store'
    ? activeStore.entityType
    : activeStore ? undefined : userEntityType;
  const sections = (isSellerRole
    ? getSellerSections(shopType, sidebarEntityType)
    : OTHER_ROLE_SECTIONS[role] || BUYER_SECTIONS
  ).filter((section) => section.items.length > 0)
    .map((section) => (isAdminUser
      ? { ...section, items: section.items.map((it) => (adminCounts[it.href] ? { ...it, badge: adminCounts[it.href] } : it)) }
      : section));

  const storeInfo = isSellerRole
    ? {
        name: activeStore?.name || user?.store?.name || user?.name + 'ийн дэлгүүр',
        url: activeStore ? `eseller.mn/${activeStore.slug}` : (user?.store?.name || user?.name || 'store').toLowerCase().replace(/\s+/g, '-') + '.eseller.mn',
        plan: activeStore?.planName || 'Үнэгүй',
        planBadge: activeStore ? activeStore.planName : 'Үнэгүй',
      }
    : undefined;

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      {/* Mobile header */}
      <div className="md:hidden fixed top-0 left-0 right-0 h-14 bg-[var(--esl-bg-section)] border-b border-[var(--esl-border)] flex items-center px-4 z-50">
        <button type="button" aria-label={mobileOpen ? 'Цэс хаах' : 'Цэс нээх'} onClick={() => setMobileOpen(!mobileOpen)} className="w-9 h-9 rounded-lg bg-[var(--esl-bg-card)] border border-[var(--esl-border)] flex items-center justify-center text-[var(--esl-text-muted)] cursor-pointer">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 12h18M3 6h18M3 18h18" /></svg>
        </button>
        <span className="ml-3"><EsellerWordmark size={24} /></span>
      </div>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 bg-black/50 z-40" onClick={() => setMobileOpen(false)} />
      )}

      {/* Sidebar — hidden on mobile, slide-in when open */}
      <div className={`md:block ${mobileOpen ? 'block' : 'hidden'}`}>
        <Sidebar sections={sections} storeInfo={storeInfo} mobileOpen={mobileOpen} onNavigate={() => setMobileOpen(false)} />
      </div>

      <main className={`dashboard-main min-w-0 ml-0 md:ml-[260px] min-h-screen transition-all duration-300 p-4 pt-20 md:pt-6 md:p-6 lg:p-8 pb-24 md:pb-6`}>
        {isSellerRole && ownerStores.length > 0 && (
          <ShopSwitcher stores={ownerStores} allowance={allowance} />
        )}
        {children}
      </main>

      {/* Гар утасны доод цэс — бүх төрлийн хэрэглэгчид гол 4 ажил + бүх цэс */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 border-t border-[var(--esl-border)] bg-[var(--esl-bg-section)] pb-[env(safe-area-inset-bottom,0px)]">
        {(isAdminRole ? [
          { href: '/dashboard/admin', icon: '🏠', label: 'Самбар' },
          { href: '/dashboard/admin/affiliates', icon: '🤝', label: 'Өргөдөл' },
          { href: '/dashboard/admin/products', icon: '📦', label: 'Бараа' },
          { href: '/dashboard/admin/users', icon: '👥', label: 'Хүмүүс' },
        ] : role === 'delivery' ? [
          { href: '/dashboard/delivery', icon: '🚚', label: 'Авах' },
          { href: '/dashboard/delivery/active', icon: '📦', label: 'Миний' },
          { href: '/dashboard/delivery/history', icon: '📋', label: 'Түүх' },
          { href: '/dashboard/orders', icon: '🛍️', label: 'Авалт' },
        ] : role === 'affiliate' ? [
          { href: '/dashboard/affiliate', icon: '🏠', label: 'Самбар' },
          { href: '/dashboard/affiliate/products', icon: '🛍️', label: 'Бараа' },
          { href: '/dashboard/affiliate/commissions', icon: '📈', label: 'Комисс' },
          { href: '/dashboard/affiliate/wallet', icon: '💰', label: 'Шимтгэл' },
        ] : isSellerRole ? [
          { href: '/dashboard/store', icon: '🏠', label: 'Самбар' },
          { href: '/dashboard/store/orders', icon: '📋', label: 'Захиалга' },
          shopType === 'service'
            ? { href: '/dashboard/store/services', icon: '🛎️', label: 'Үйлчилгээ' }
            : { href: '/dashboard/store/products', icon: '📦', label: 'Бараа' },
          { href: '/dashboard/store/money', icon: '💰', label: 'Мөнгө' },
        ] : [
          { href: '/dashboard', icon: '🏠', label: 'Самбар' },
          { href: '/dashboard/orders', icon: '📦', label: 'Захиалга' },
          { href: '/dashboard/wishlist', icon: '❤️', label: 'Хүсэлт' },
          { href: '/dashboard/chat', icon: '💬', label: 'Чат' },
        ]).map((item) => {
          const isRoot = ['/dashboard', '/dashboard/store', '/dashboard/affiliate', '/dashboard/delivery', '/dashboard/admin'].includes(item.href);
          const active = pathname === item.href || (!isRoot && pathname?.startsWith(item.href));
          return (
            <Link key={item.href} href={item.href} prefetch={false}
              className={`relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold no-underline ${active ? 'text-[#E8242C]' : 'text-[var(--esl-text-muted)]'}`}>
              <span className="text-lg leading-none">{item.icon}</span>{item.label}
              {isAdminRole && adminCounts[item.href] > 0 && (
                <span className="absolute right-[calc(50%-20px)] top-1 min-w-[16px] rounded-full bg-[#E8242C] px-1 text-center text-[9px] font-bold leading-4 text-white">{adminCounts[item.href]}</span>
              )}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMobileOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-semibold border-none bg-transparent cursor-pointer text-[var(--esl-text-muted)]">
          <span className="text-lg leading-none">☰</span>Цэс
        </button>
      </nav>
    </div>
  );
}

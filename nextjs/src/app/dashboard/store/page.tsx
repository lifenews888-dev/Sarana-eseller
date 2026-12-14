'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { SellerProductsAPI as ProductsAPI, OrdersAPI, Product, Order } from '@/lib/api';
import { formatPrice, getInitials } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import {
  getCurrentPlan,
  getRemainingDays,

} from '@/lib/subscription';
import { LocationCoordReminder } from '@/components/seller/LocationCoordReminder';
import VatStatusWidget from '@/components/store/VatStatusWidget';
import StoreSetupChecklist from '@/components/store/StoreSetupChecklist';
import {
  DashboardPage,
  DashboardHeader,
  DashboardStatGrid,
  DashboardQuickLinks,
  DashboardPrimaryButton,
  DashboardSecondaryButton,
  timeGreeting,
} from '@/components/dashboard/DashboardShell';
import {
  Wallet, ClipboardList, Package, TrendingUp, BarChart3,
  CheckCircle, Trophy, Link as LinkIcon, FolderOpen, Palette,
  LineChart, Building2, Car, Home, MessageCircle, Zap,
} from 'lucide-react';

type AnalyticsData = {
  daily?: Array<{ revenue: number }>;
};

function getEntityActions(entityType?: string) {
  if (entityType === 'agent') {
    return {
      primaryLabel: 'Зар нэмэх',
      primaryHref: '/dashboard/store/listings/new?entityType=agent',
      links: [
        { icon: Home, label: 'Зар нэмэх', desc: 'Шинэ зар', href: '/dashboard/store/listings/new?entityType=agent', color: '#2563EB' },
        { icon: FolderOpen, label: 'Миний зарууд', desc: 'Жагсаалт', href: '/dashboard/store/listings', color: '#0891B2' },
      ],
    };
  }
  if (entityType === 'company') {
    return {
      primaryLabel: 'Төсөл нэмэх',
      primaryHref: '/dashboard/store/listings/new?entityType=company',
      links: [
        { icon: Building2, label: 'Төсөл нэмэх', desc: 'Шинэ төсөл', href: '/dashboard/store/listings/new?entityType=company', color: '#0891B2' },
        { icon: FolderOpen, label: 'Төслүүд', desc: 'Жагсаалт', href: '/dashboard/store/projects', color: '#2563EB' },
      ],
    };
  }
  if (entityType === 'auto_dealer') {
    return {
      primaryLabel: 'Машин нэмэх',
      primaryHref: '/dashboard/store/listings/new?entityType=auto_dealer',
      links: [
        { icon: Car, label: 'Машин нэмэх', desc: 'Каталог', href: '/dashboard/store/listings/new?entityType=auto_dealer', color: '#16A34A' },
        { icon: FolderOpen, label: 'Машины жагсаалт', desc: 'Бүгд', href: '/dashboard/store/vehicles', color: '#0891B2' },
      ],
    };
  }
  return {
    primaryLabel: 'Бараа нэмэх',
    primaryHref: '/dashboard/store/products/new',
    links: [
      { icon: Package, label: 'Бараа нэмэх', desc: 'Каталог', href: '/dashboard/store/products/new', color: '#E8242C' },
      { icon: FolderOpen, label: 'Ангилал', desc: 'Зохион байгуулалт', href: '/dashboard/store/categories', color: '#2563EB' },
    ],
  };
}

const WEEK_DAYS = ['Да', 'Мя', 'Лх', 'Пү', 'Ба', 'Бя', 'Ня'];

// ── Status badge for light theme ──
const LIGHT_STATUS: Record<string, [string, string]> = {
  pending: ['bg-amber-100 text-amber-700', 'Хүлээгдэж буй'],
  confirmed: ['bg-green-100 text-green-700', 'Баталгаажсан'],
  shipped: ['bg-blue-100 text-blue-700', 'Явсан'],
  delivered: ['bg-emerald-100 text-emerald-700', 'Хүргэгдсэн'],
  cancelled: ['bg-red-100 text-red-700', 'Цуцлагдсан'],
};

export default function SellerDashboardPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [analyticsPeriod] = useState('7d');

  useEffect(() => {
    let mounted = true;
    const token = localStorage.getItem('token');
    const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};
    // Самбарыг бараа ирмэгц харуулна. Захиалга, аналитик (2–4 сек) тус тусдаа ирж нөхөгдөнө —
    // өмнө нь бүгдийг хүлээж 6–8 сек хоосон саарал хайрцаг харагддаг байв.
    ProductsAPI.list()
      .then((res) => { if (mounted) setProducts(res.products || []); })
      .catch(() => {})
      .finally(() => { if (mounted) setLoading(false); });
    OrdersAPI.list()
      .then((res) => { if (mounted) setOrders(res.orders || []); })
      .catch(() => {})
      .finally(() => { if (mounted) setOrdersLoading(false); });
    fetch(`/api/seller/analytics?period=${analyticsPeriod}`, { headers: authHeaders })
      .then((r) => r.json())
      .then((res) => { if (mounted && res?.data) setAnalytics(res.data as AnalyticsData); })
      .catch(() => {});
    return () => { mounted = false; };
  }, [analyticsPeriod]);

  // ── Computed values ──
  const plan = getCurrentPlan();
  const daysLeft = getRemainingDays();

  // Зөвхөн төлбөр нь баталгаажсан захиалгыг борлуулалтад тоолно (хүлээгдэж буй, цуцлагдсаныг биш)
  const isPaidOrder = (o: Order) => o.status !== 'cancelled' && (o.paymentMethod === 'direct' ? Boolean(o.paymentConfirmedAt) : o.status !== 'pending');
  const monthRevenue = orders.reduce((sum, o) => {
    const d = new Date(o.createdAt);
    const now = new Date();
    if (isPaidOrder(o) && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()) {
      return sum + (o.total || 0);
    }
    return sum;
  }, 0);

  const totalOrders = orders.length;
  const activeProducts = products.filter((p) => (p.stock ?? 0) > 0).length;
  // Зочны тоо хэмжигддэггүй тул хиймэл хөрвүүлэлтийн хувь (захиалга / захиалга×8) харуулахгүй
  const pendingPayment = orders.filter((o) => o.paymentMethod === 'direct' && o.status === 'pending').length;

  const activeOrders = orders
    .filter((o) => o.status !== 'delivered' && o.status !== 'cancelled')
    .slice(0, 5);

  const lowStockProducts = products.filter((p) => (p.stock ?? 0) < 5).slice(0, 5);

  // Top products by revenue from orders
  const productRevenue: Record<string, { name: string; emoji: string; units: number; revenue: number }> = {};
  orders.forEach((o) => {
    (o.items || []).forEach((item) => {
      const id = item.product?._id || item.name || 'unknown';
      const name = item.product?.name || item.name || 'Бараа';
      const emoji = item.product?.emoji || '';
      if (!productRevenue[id]) productRevenue[id] = { name, emoji, units: 0, revenue: 0 };
      productRevenue[id].units += item.quantity || 1;
      productRevenue[id].revenue += (item.price || 0) * (item.quantity || 1);
    });
  });
  const topProducts = Object.values(productRevenue)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);

  // Date
  const today = new Date();
  // Хөтөч mn-MN локалийг дэмждэггүй тул англиар ("Monday, December 14") гарч байсан
  const MN_WEEKDAYS = ['Ням', 'Даваа', 'Мягмар', 'Лхагва', 'Пүрэв', 'Баасан', 'Бямба'];
  const dateStr = `${today.getFullYear()} оны ${today.getMonth() + 1}-р сарын ${today.getDate()}, ${MN_WEEKDAYS[today.getDay()]}`;

  const storeName = user?.store?.name || 'Миний дэлгүүр';
  const storeSlug = user?.store?.slug || user?.username || 'mystore';
  const entityActions = getEntityActions(user?.entityType);

  // Багцын ашиглалт — зөвхөн бодит тоо (өмнө нь localStorage-ийн хуурамч "Ажилчид 100%" гэх мэт харагддаг байв)
  const productLimit = plan.limits.maxProducts;
  const productPct = productLimit > 0 ? Math.min(100, Math.round((products.length / productLimit) * 100)) : -1;

  const weeklySales: number[] = analytics?.daily?.map((d) => d.revenue) || [0, 0, 0, 0, 0, 0, 0];
  const weeklyTotal = weeklySales.reduce((a: number, b: number) => a + b, 0);
  const maxWeekly = Math.max(...weeklySales, 1);

  const quickLinks = [
    ...entityActions.links,
    { icon: MessageCircle, label: 'Чат', desc: 'Хэрэглэгч', href: '/dashboard/store/chat', color: '#7C3AED' },
    { icon: ClipboardList, label: 'Захиалга', desc: 'Удирдлага', href: '/dashboard/store/orders', color: '#D97706' },
    { icon: Palette, label: 'AI Постер', desc: 'Маркетинг', href: '/dashboard/store/ai-poster', color: '#DB2777' },
    { icon: LineChart, label: 'Аналитик', desc: 'Тайлан', href: '/dashboard/store/analytics', color: '#2563EB' },
  ];

  const firstName = user?.name?.split(' ')[0] || user?.name || 'Худалдагч';

  // ── Loading skeleton ──
  if (loading) {
    return (
      <DashboardPage>
        <div className="space-y-4">
          <div className="h-28 animate-pulse rounded-2xl bg-[var(--esl-bg-section)]" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-[var(--esl-bg-section)]" />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="h-64 animate-pulse rounded-2xl bg-[var(--esl-bg-section)]" />
            <div className="h-64 animate-pulse rounded-2xl bg-[var(--esl-bg-section)]" />
          </div>
        </div>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <div className="space-y-5 sm:space-y-6 pb-24 lg:pb-0">
        <LocationCoordReminder />
        <VatStatusWidget />

        <DashboardHeader
          badge="Дэлгүүрийн самбар"
          title={`${timeGreeting()}, ${firstName}!`}
          subtitle={`${storeName} · ${dateStr}`}
          actions={
            <>
              <DashboardPrimaryButton href={entityActions.primaryHref}>
                + {entityActions.primaryLabel}
              </DashboardPrimaryButton>
              <DashboardSecondaryButton href={`/s/${storeSlug}`}>
                <LinkIcon className="h-4 w-4" /> Дэлгүүр харах
              </DashboardSecondaryButton>
            </>
          }
        />

        <StoreSetupChecklist products={products} loading={loading} shopUrl={`https://eseller.mn/s/${storeSlug}`} />

        <DashboardStatGrid
          items={[
            { icon: Wallet, label: 'Энэ сарын борлуулалт', value: formatPrice(monthRevenue), tone: 'primary' },
            { icon: ClipboardList, label: 'Нийт захиалга', value: totalOrders, sub: `${activeOrders.length} идэвхтэй`, tone: 'success' },
            { icon: Package, label: 'Идэвхтэй бараа', value: activeProducts, sub: `${products.length} нийт`, tone: 'info' },
            { icon: TrendingUp, label: 'Төлбөр шалгах', value: pendingPayment, sub: 'Шууд төлбөртэй, хүлээгдэж буй', tone: 'warning' },
          ]}
        />

        <DashboardQuickLinks items={quickLinks} />

        {/* ═══ Row 2 — Sales Chart + Active Orders ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Sales Bar Chart */}
          <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-[var(--esl-text-primary)]">Борлуулалтын график</h2>
              <span className="text-sm font-medium text-[#E8242C]">
                {formatPrice(weeklyTotal)}
              </span>
            </div>
            {totalOrders === 0 ? (
              <div className="flex flex-col items-center justify-center h-40 text-[var(--esl-text-muted)]">
                <BarChart3 className="w-8 h-8 mb-2" />
                <p className="text-sm font-medium">Анхны захиалга ирэхэд график энд гарна</p>
              </div>
            ) : (
              <div className="flex items-end gap-2 h-40">
                {weeklySales.map((val: number, i: number) => {
                  const h = Math.max(8, (val / maxWeekly) * 100);
                  return (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                      <span className="text-[10px] text-[var(--esl-text-muted)] font-medium">
                        {formatPrice(val)}
                      </span>
                      <div
                        className="w-full rounded-lg transition-all duration-500 bg-[#E8242C] hover:bg-[#C41E25]"
                        style={{ height: `${h}%` }}
                      />
                      <span className="text-[11px] text-[var(--esl-text-secondary)] font-medium mt-1">
                        {WEEK_DAYS[i].slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Active Orders */}
          <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-[var(--esl-text-primary)]">Идэвхтэй захиалгууд</h2>
              <Link prefetch={false}
                href="/dashboard/store/orders"
                className="text-sm text-[#E8242C] hover:text-[#C41E25] font-medium"
              >
                Бүгдийг харах →
              </Link>
            </div>
            {ordersLoading ? (
              <div className="space-y-3">
                {[0, 1, 2].map((i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-[var(--esl-bg-section)]" />)}
              </div>
            ) : activeOrders.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[var(--esl-text-muted)]">
                <ClipboardList className="w-8 h-8 mb-2" />
                <p className="text-sm">Идэвхтэй захиалга байхгүй</p>
              </div>
            ) : (
              <div className="space-y-3">
                {activeOrders.map((order) => {
                  const [cls, lbl] = LIGHT_STATUS[order.status] || LIGHT_STATUS.pending;
                  const buyerName = order.buyer?.name || order.user?.name || 'Худалдан авагч';
                  return (
                    <div
                      key={order._id}
                      className="flex items-center justify-between py-3 px-4 rounded-xl bg-[var(--esl-bg-section)] hover:bg-[var(--esl-bg-section)] transition-colors"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-full bg-[rgba(232,36,44,0.1)] text-[#E8242C] flex items-center justify-center text-xs font-bold shrink-0">
                          {getInitials(buyerName)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--esl-text-primary)] truncate">
                            {order.orderNumber || `#${order._id.slice(-6)}`}
                          </p>
                          <p className="text-xs text-[var(--esl-text-secondary)] truncate">{buyerName}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-sm font-semibold text-[var(--esl-text-primary)]">
                          {formatPrice(order.total)}
                        </span>
                        <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-medium ${cls}`}>
                          {lbl}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* ═══ Row 3 — Low Stock + Top Products ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

          {/* Low Stock */}
          <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6">
            <h2 className="text-lg font-semibold text-[var(--esl-text-primary)] mb-5">Үлдэгдэл багассан бараа</h2>
            {lowStockProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[var(--esl-text-muted)]">
                <CheckCircle className="w-8 h-8 mb-2" />
                <p className="text-sm">Бүх барааны үлдэгдэл хангалттай</p>
              </div>
            ) : (
              <div className="space-y-3">
                {lowStockProducts.map((p) => {
                  const stock = p.stock ?? 0;
                  const isZero = stock === 0;
                  return (
                    <div
                      key={p._id}
                      className="flex items-center justify-between py-3 px-4 rounded-xl bg-[var(--esl-bg-section)]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="text-xl shrink-0">{p.emoji || <Package className="w-5 h-5 text-[#CBD5E1]" />}</span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[var(--esl-text-primary)] truncate">{p.name}</p>
                          <p className="text-xs text-[var(--esl-text-secondary)]">{formatPrice(p.price)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ${
                            isZero
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                          }`}
                        >
                          {isZero ? 'Дууссан' : `${stock} ширхэг`}
                        </span>
                        <button className="text-xs font-medium text-[#E8242C] hover:text-[#C41E25] whitespace-nowrap">
                          Нөөц нэмэх
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Top Products */}
          <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6">
            <h2 className="text-lg font-semibold text-[var(--esl-text-primary)] mb-5">Шилдэг бараанууд</h2>
            {topProducts.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 text-[var(--esl-text-muted)]">
                <Trophy className="w-8 h-8 mb-2" />
                <p className="text-sm">Захиалгын дата хүлээж байна</p>
              </div>
            ) : (
              <div className="space-y-3">
                {topProducts.map((tp, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between py-3 px-4 rounded-xl bg-[var(--esl-bg-section)]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-lg w-7 text-center shrink-0">
                        {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : tp.emoji || <Package className="w-5 h-5 text-[#CBD5E1]" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--esl-text-primary)] truncate">{tp.name}</p>
                        <p className="text-xs text-[var(--esl-text-secondary)]">{tp.units} ширхэг зарагдсан</p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold text-[var(--esl-text-primary)] shrink-0">
                      {formatPrice(tp.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* ═══ Row 4 — Subscription Info ═══ */}
        <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
            <div className="flex items-center gap-3">
              <h2 className="text-lg font-semibold text-[var(--esl-text-primary)]">Миний багц</h2>
              <span
                className="inline-flex px-3 py-1 rounded-full text-xs font-bold text-white"
                style={{ backgroundColor: plan.color }}
              >
                {plan.name}
              </span>
              {plan.badge && (
                <span className="text-xs text-[var(--esl-text-secondary)]">{plan.badge}</span>
              )}
            </div>
            <div className="flex items-center gap-4">
              {plan.id !== 'free' && (
                <span className="text-sm text-[var(--esl-text-secondary)]">
                  {daysLeft > 0 ? `${daysLeft} хоног үлдсэн` : 'Хугацаа дууссан'}
                </span>
              )}
              <Link prefetch={false}
                href="/dashboard/store/package"
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#E8242C] text-white text-sm font-bold rounded-xl hover:bg-[#C41E25] transition-colors no-underline"
              >
                <Zap className="w-4 h-4" /> Багц сайжруулах
              </Link>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-[var(--esl-text-secondary)]">Бараа</span>
              <span className="text-sm font-semibold text-[var(--esl-text-primary)]">
                {productLimit > 0 ? `${products.length} / ${productLimit}` : `${products.length} · хязгааргүй`}
              </span>
            </div>
            {productPct >= 0 && (
              <div className="h-2 bg-[var(--esl-bg-section)] rounded-full overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-700 ${productPct >= 90 ? 'bg-[#E8242C]' : 'bg-[#16A34A]'}`}
                  style={{ width: `${Math.max(productPct, 2)}%` }} />
              </div>
            )}
            {productPct >= 90 && (
              <p className="m-0 text-xs text-[#E8242C]">Барааны хязгаар дүүрэх дөхлөө — багцаа сайжруулбал илүү бараа нэмнэ.</p>
            )}
          </div>
        </div>

      </div>
    </DashboardPage>
  );
}

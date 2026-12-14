'use client';

import { useEffect, useState } from 'react';
import { ShoppingCart, TrendingUp, Trophy, Users, Wallet } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { DashboardPage, DashboardHeader, DashboardStatGrid, DashboardPanel } from '@/components/dashboard/DashboardShell';

/*
 * Тайлан — зөвхөн бодит захиалгын өгөгдөл.
 * Өмнө нь "хандалт = захиалга × 15", хандалтын эх үүсвэр (Facebook 38% …) зэрэг зохиомол тоо харуулж,
 * API-ийн { success, data } бүтцийг буруу уншдаг тул бодит орлого 0 харагддаг байв.
 */

type Period = '7d' | '30d';

interface Stats {
  totalRevenue: number;
  totalOrders: number;
  avgOrderValue: number;
  revenueGrowth: number;
  daily: { date: string; revenue: number; orders: number }[];
  topProducts: { id: string; name: string; sold: number; revenue: number }[];
  segments?: { new: number; returning: number };
}

const EMPTY: Stats = { totalRevenue: 0, totalOrders: 0, avgOrderValue: 0, revenueGrowth: 0, daily: [], topProducts: [] };

export default function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>('7d');
  const [stats, setStats] = useState<Stats>(EMPTY);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const token = localStorage.getItem('token');
    const t = window.setTimeout(() => {
      setLoading(true);
      fetch(`/api/seller/analytics?period=${period}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then((r) => r.json())
        .then((j) => { if (alive) setStats({ ...EMPTY, ...(j?.data || {}) }); })
        .catch(() => { if (alive) setStats(EMPTY); })
        .finally(() => { if (alive) setLoading(false); });
    }, 0);
    return () => { alive = false; window.clearTimeout(t); };
  }, [period]);

  const days = period === '7d' ? stats.daily.slice(-7) : stats.daily.slice(-30);
  const max = Math.max(...days.map((d) => d.revenue), 1);
  const v = (x: string | number) => (loading ? '…' : x);

  return (
    <DashboardPage>
      <DashboardHeader badge="Маркетинг & өсөлт" title="Борлуулалтын тайлан" subtitle="Төлбөр баталгаажсан захиалгуудаар тооцно." />

      <div className="mb-4 flex gap-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-1 w-fit">
        {([['7d', '7 хоног'], ['30d', '30 хоног']] as [Period, string][]).map(([k, label]) => (
          <button key={k} type="button" onClick={() => setPeriod(k)}
            className={`cursor-pointer rounded-lg border-none px-4 py-2 text-xs font-bold ${period === k ? 'bg-[#E8242C] text-white' : 'bg-transparent text-[var(--esl-text-muted)]'}`}>
            {label}
          </button>
        ))}
      </div>

      <DashboardStatGrid
        cols={4}
        items={[
          { icon: Wallet, label: 'Орлого', value: v(formatPrice(stats.totalRevenue)), tone: 'success' },
          { icon: ShoppingCart, label: 'Захиалга', value: v(stats.totalOrders), tone: 'info' },
          { icon: TrendingUp, label: 'Дундаж захиалга', value: v(formatPrice(stats.avgOrderValue)), tone: 'warning' },
          { icon: Users, label: 'Шинэ / давтан худалдан авагч', value: v(`${stats.segments?.new ?? 0} / ${stats.segments?.returning ?? 0}`), tone: 'neutral' },
        ]}
      />

      <div className="grid gap-5 lg:grid-cols-2">
        <DashboardPanel title="Өдөр бүрийн орлого">
          {days.every((d) => !d.revenue) ? (
            <p className="m-0 py-10 text-center text-sm text-[var(--esl-text-muted)]">Энэ хугацаанд борлуулалт алга</p>
          ) : (
            <div className="flex h-44 items-end gap-1">
              {days.map((d) => (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-1" title={`${d.date}: ${formatPrice(d.revenue)} · ${d.orders} захиалга`}>
                  <div className="w-full rounded-t-md bg-[#E8242C]" style={{ height: `${Math.max(2, (d.revenue / max) * 100)}%` }} />
                  {period === '7d' && <span className="text-[10px] text-[var(--esl-text-muted)]">{d.date.slice(5)}</span>}
                </div>
              ))}
            </div>
          )}
        </DashboardPanel>

        <DashboardPanel title="Шилдэг бараа (орлогоор)">
          {stats.topProducts.length === 0 ? (
            <p className="m-0 py-10 text-center text-sm text-[var(--esl-text-muted)]">Мэдээлэл алга</p>
          ) : (
            <ol className="m-0 list-none space-y-2 p-0">
              {stats.topProducts.map((p, i) => (
                <li key={p.id} className="flex items-center gap-3 rounded-xl bg-[var(--esl-bg-section)] px-3 py-2.5">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8242C]/10 text-xs font-bold text-[#E8242C]">
                    {i === 0 ? <Trophy className="h-3.5 w-3.5" /> : i + 1}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-[var(--esl-text-primary)]">{p.name}</span>
                  <span className="text-xs text-[var(--esl-text-muted)]">{p.sold} ш</span>
                  <span className="text-sm font-bold text-[var(--esl-text-primary)]">{formatPrice(p.revenue)}</span>
                </li>
              ))}
            </ol>
          )}
        </DashboardPanel>
      </div>
    </DashboardPage>
  );
}

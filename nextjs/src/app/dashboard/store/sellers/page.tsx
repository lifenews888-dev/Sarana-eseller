'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BadgeCheck, Check, Clock, Loader2, MousePointerClick, Search, ShoppingBag, Users, Wallet, X } from 'lucide-react';
import { formatPrice } from '@/lib/utils';
import { useToast } from '@/components/shared/Toast';
import { DashboardPage, DashboardHeader, DashboardStatGrid } from '@/components/dashboard/DashboardShell';

interface SellerRow {
  id: string;
  name: string;
  username: string;
  avatar?: string | null;
  isVerified: boolean;
  links: number;
  clicks: number;
  orders: number;
  sales: number;
  owed: number;
  paid: number;
  pending: number;
  requests: { id: string; productName: string; isApproved: boolean; createdAt: string }[];
}

function authHeaders(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { 'Content-Type': 'application/json', ...(t ? { Authorization: `Bearer ${t}` } : {}) };
}

/**
 * Борлуулагчид — энэ дэлгүүрийн бараагаар зарж буй хүмүүс (холбоос, товшилт, захиалга, комисс)
 * ба "дэлгүүртээ нэмэх" хүсэлтүүд.
 */
export default function SellersPage() {
  const toast = useToast();
  const [rows, setRows] = useState<SellerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [acting, setActing] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/store/sellers', { headers: authHeaders() });
      const j = await res.json();
      if (!res.ok || j.success === false) throw new Error(j.error || 'Ачаалж чадсангүй');
      setRows(Array.isArray(j.data) ? j.data : []);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Ачаалж чадсангүй', 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    const t = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  async function decide(requestId: string, action: 'approve' | 'reject') {
    setActing(requestId);
    try {
      const res = await fetch(`/api/store/sellers/${requestId}`, { method: 'POST', headers: authHeaders(), body: JSON.stringify({ action }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || j.success === false) throw new Error(j.error || 'Алдаа гарлаа');
      toast.show(action === 'approve' ? 'Зөвшөөрлөө' : 'Татгалзлаа', 'ok');
      void load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
    } finally {
      setActing(null);
    }
  }

  const q = search.trim().toLowerCase();
  const visible = rows.filter((r) => !q || r.name.toLowerCase().includes(q) || r.username.toLowerCase().includes(q));
  const pendingRequests = rows.flatMap((r) => r.requests.filter((x) => !x.isApproved).map((x) => ({ ...x, seller: r })));
  const totalSales = rows.reduce((s, r) => s + r.sales, 0);
  const totalOwed = rows.reduce((s, r) => s + r.owed, 0);
  const totalPaid = rows.reduce((s, r) => s + r.paid, 0);

  return (
    <DashboardPage>
      <DashboardHeader
        badge="Дэлгүүр"
        title="Борлуулагчид"
        subtitle="Таны барааг холбоос, QR-ээр зарж буй хүмүүс. Комисс зөвхөн зарагдсан захиалгаас бодогдоно."
      />

      <DashboardStatGrid
        cols={4}
        items={[
          { icon: Users, label: 'Борлуулагч', value: rows.length, tone: 'info' },
          { icon: ShoppingBag, label: 'Тэдний борлуулалт', value: formatPrice(totalSales), tone: 'success' },
          { icon: Clock, label: 'Төлөх комисс', value: formatPrice(totalOwed), tone: 'warning' },
          { icon: Wallet, label: 'Төлсөн комисс', value: formatPrice(totalPaid), tone: 'neutral' },
        ]}
      />

      {pendingRequests.length > 0 && (
        <section className="mb-5 rounded-2xl border border-amber-500/30 bg-amber-500/5 p-4">
          <h2 className="m-0 mb-1 text-sm font-bold text-[var(--esl-text-primary)]">Дэлгүүртээ нэмэх хүсэлт ({pendingRequests.length})</h2>
          <p className="m-0 mb-3 text-xs text-[var(--esl-text-muted)]">Борлуулагч таны барааг өөрийн хуудсанд байршуулахыг хүсч байна.</p>
          <ul className="m-0 list-none space-y-2 p-0">
            {pendingRequests.map((r) => (
              <li key={r.id} className="flex flex-col gap-2 rounded-xl bg-[var(--esl-bg-card)] p-3 sm:flex-row sm:items-center sm:justify-between">
                <span className="text-sm text-[var(--esl-text-primary)]"><b>{r.seller.name}</b> — {r.productName}</span>
                <span className="flex gap-2">
                  <button type="button" disabled={acting === r.id} onClick={() => void decide(r.id, 'approve')}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border-none bg-emerald-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-60 sm:flex-none">
                    <Check className="h-3.5 w-3.5" /> Зөвшөөрөх
                  </button>
                  <button type="button" disabled={acting === r.id} onClick={() => void decide(r.id, 'reject')}
                    className="flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-2 text-xs font-bold text-[var(--esl-text-secondary)] disabled:opacity-60 sm:flex-none">
                    <X className="h-3.5 w-3.5" /> Татгалзах
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3">
        <Search className="h-4 w-4 text-[var(--esl-text-muted)]" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Борлуулагч хайх…"
          className="w-full border-none bg-transparent py-3 text-sm text-[var(--esl-text-primary)] outline-none" />
      </div>

      {loading ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-8 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-[var(--esl-text-muted)]" />
          <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{rows.length ? 'Хайлтад тохирох борлуулагч алга' : 'Одоогоор борлуулагч алга'}</p>
          {!rows.length && (
            <p className="m-0 mx-auto mt-1 max-w-md text-xs text-[var(--esl-text-muted)]">
              Бараандаа борлуулагчийн комисс тохируулбал eseller-ийн борлуулагчид таны барааг олж хуваалцана.{' '}
              <Link href="/dashboard/store/products" className="font-bold text-[#E8242C] no-underline">Бараа руу очих →</Link>
            </p>
          )}
        </div>
      ) : (
        <ul className="m-0 grid list-none gap-3 p-0 lg:grid-cols-2">
          {visible.map((r) => (
            <li key={r.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E8242C]/10 text-sm font-bold text-[#E8242C]">
                  {r.avatar ? <img src={r.avatar} alt="" className="h-full w-full object-cover" /> : (r.name || '?').slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1 text-sm font-bold text-[var(--esl-text-primary)]">
                    <span className="truncate">{r.name}</span>
                    {r.isVerified && <BadgeCheck className="h-4 w-4 shrink-0 text-blue-500" />}
                  </div>
                  <div className="text-xs text-[var(--esl-text-muted)]">@{r.username}</div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-4 gap-2 text-center">
                {[
                  { icon: MousePointerClick, label: 'Товшилт', value: r.clicks.toLocaleString() },
                  { icon: ShoppingBag, label: 'Захиалга', value: r.orders.toLocaleString() },
                  { icon: Clock, label: 'Төлөх', value: formatPrice(r.owed + r.pending) },
                  { icon: Wallet, label: 'Төлсөн', value: formatPrice(r.paid) },
                ].map((m) => (
                  <div key={m.label} className="rounded-xl bg-[var(--esl-bg-section)] px-1 py-2">
                    <div className="text-sm font-black text-[var(--esl-text-primary)]">{m.value}</div>
                    <div className="text-[10px] text-[var(--esl-text-muted)]">{m.label}</div>
                  </div>
                ))}
              </div>
              {r.owed > 0 && (
                <Link href="/dashboard/store/commissions" className="mt-3 block rounded-xl bg-amber-500/10 px-3 py-2 text-xs font-semibold text-amber-600 no-underline">
                  {formatPrice(r.owed)} комисс төлөх хугацаа болсон → Комисс хэсэгт «Төлсөн» гэж тэмдэглэнэ үү
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </DashboardPage>
  );
}

'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CheckCircle, Clock, Lock, MapPin, Package, Phone, RefreshCw, ShieldCheck, Store, Truck } from 'lucide-react';
import { formatPrice, cn } from '@/lib/utils';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import {
  DashboardPage, DashboardHeader, DashboardStatGrid, DashboardPanel, timeGreeting,
} from '@/components/dashboard/DashboardShell';
import { confirmDialog } from '@/lib/confirm-dialog';

/*
 * Жолоочийн самбар.
 * Өмнө нь /api/orders (жолоочийн ӨӨРИЙН худалдан авалт)-ыг "хүргэлт" гэж харуулж, системд байхгүй
 * 'shipped' төлөв рүү шилжүүлэх товчтой, захиалгын дүнгийн 10%-ийг "орлого" гэж зохиодог байв.
 * Одоо: авах боломжтой (бэлэн, жолоочгүй) → Миний хүргэлт → Түүх, бодит тоо.
 */

export type DriverTab = 'available' | 'mine' | 'history';

interface DriverOrder {
  id: string;
  orderNumber?: string | null;
  status?: string;
  total?: number | null;
  items?: { name?: string; quantity?: number }[];
  deliveryAddress?: string | null;
  delivery?: { phone?: string | null; note?: string | null; address?: { district?: string | null; street?: string | null; building?: string | null } | null } | null;
  createdAt?: string;
  updatedAt?: string;
  buyer?: { name?: string | null; phone?: string | null } | null;
  shop?: { name?: string | null; address?: string | null; phone?: string | null } | null;
  needsCode?: boolean;
  pay?: { fee: number; commission: number; net: number; fromShop: boolean; status: string | null } | null;
}

interface Stats { todayDelivered: number; monthDelivered: number; totalDelivered: number; active: number; monthEarned?: number; balance?: number; pending?: number }

const TABS: { id: DriverTab; label: string; href: string }[] = [
  { id: 'available', label: 'Авах боломжтой', href: '/dashboard/delivery' },
  { id: 'mine', label: 'Миний хүргэлт', href: '/dashboard/delivery/active' },
  { id: 'history', label: 'Түүх', href: '/dashboard/delivery/history' },
];

function authHeaders(): Record<string, string> {
  const t = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function addressOf(o: DriverOrder): string {
  const a = o.delivery?.address;
  const parts = a ? [a.district, a.street, a.building].filter(Boolean) : [];
  return parts.length ? parts.join(', ') : (o.deliveryAddress || '');
}

function telHref(phone?: string | null): string | null {
  const d = (phone || '').replace(/[^\d+]/g, '');
  return d.length >= 8 ? `tel:${d}` : null;
}

export default function DriverDashboard({ tab }: { tab: DriverTab }) {
  const { user } = useAuth();
  const toast = useToast();
  const [orders, setOrders] = useState<DriverOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Stats | null>(null);
  const [availableCount, setAvailableCount] = useState<number | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [codes, setCodes] = useState<Record<string, string>>({});
  // Админаар батлагдаагүй жолооч — захиалга харахгүй, өргөдөл рүү чиглүүлнэ
  const [gate, setGate] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const type = tab === 'available' ? 'available' : tab === 'mine' ? 'mine' : 'history';
      const [list, st] = await Promise.all([
        fetch(`/api/driver/orders?type=${type}`, { headers: authHeaders() }).then((r) => r.json()).catch(() => null),
        fetch('/api/driver/revenue', { headers: authHeaders() }).then((r) => r.json()).catch(() => null),
      ]);
      if (list?.code === 'driver_not_approved') { setGate(list.error || 'Жолоочийн бүртгэл баталгаажаагүй'); setOrders([]); return; }
      setGate(null);
      const rows: DriverOrder[] = list?.data?.orders || list?.orders || [];
      setOrders(rows);
      if (tab === 'available') setAvailableCount(rows.length);
      if (st?.data) setStats(st.data as Stats);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    // Хуудас нээгдэхэд ачаална; эхний render-ийг хоосон state-ээр хийнэ
    const t = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  useEffect(() => {
    if (tab === 'available') return;
    fetch('/api/driver/orders?type=available', { headers: authHeaders() })
      .then((r) => r.json())
      .then((j) => setAvailableCount((j?.data?.orders || j?.orders || []).length))
      .catch(() => {});
  }, [tab]);

  async function act(o: DriverOrder, action: 'accept' | 'deliver') {
    const code = (codes[o.id] || '').trim();
    if (action === 'deliver' && o.needsCode && code.length !== 4) { toast.show('Худалдан авагчаас 4 тэмдэгт кодыг асууж оруулна уу', 'error'); return; }
    if (action === 'deliver' && !o.needsCode && !await confirmDialog(`#${o.orderNumber || o.id.slice(-6)} захиалгыг хүлээлгэн өгсөн үү?`)) return;
    setBusyId(o.id);
    try {
      const res = await fetch(`/api/driver/orders/${o.id}/${action}`, {
        method: 'POST',
        headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(action === 'deliver' ? { code } : {}),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j?.error || 'Алдаа гарлаа');
      toast.show(action === 'accept' ? 'Захиалгыг авлаа — «Миний хүргэлт»-д орлоо' : 'Хүргэгдсэн гэж тэмдэглэлээ', 'ok');
      setOrders((prev) => prev.filter((x) => x.id !== o.id));
      void fetch('/api/driver/revenue', { headers: authHeaders() }).then((r) => r.json()).then((st) => st?.data && setStats(st.data)).catch(() => {});
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
      void load();
    } finally {
      setBusyId(null);
    }
  }

  const firstName = user?.name?.split(' ')[0] || 'жолооч';
  const emptyText = tab === 'available'
    ? ['Одоогоор авах захиалга алга', 'Дэлгүүр захиалгаа «Бэлэн» болгомогц энд гарч ирнэ.']
    : tab === 'mine'
      ? ['Идэвхтэй хүргэлт алга', '«Авах боломжтой» хэсгээс захиалга аваарай.']
      : ['Хүргэсэн захиалга алга', 'Хүргэсэн захиалгууд энд хадгалагдана.'];

  if (gate) {
    return (
      <DashboardPage>
        <DashboardHeader badge="Жолоочийн самбар" title={`Сайн байна уу, ${firstName}!`} subtitle="Захиалга авахын өмнө жолоочийн бүртгэлээ баталгаажуулна." />
        <DashboardPanel title="Жолоочийн баталгаажуулалт">
          <div className="py-6 text-center">
            <ShieldCheck className="mx-auto mb-3 h-10 w-10 text-[#E8242C]" />
            <p className="m-0 text-sm font-semibold text-[var(--esl-text-primary)]">{gate}</p>
            <p className="m-0 mx-auto mt-1 max-w-md text-xs text-[var(--esl-text-muted)]">
              Худалдан авагчдын утас, хаяг зөвхөн шалгагдсан жолоочид харагдана. Утас, овог нэр, регистр, жолооны үнэмлэх, улсын дугаараа бөглөнө — админ хянаж батална.
            </p>
            <Link href="/become-driver" className="mt-4 inline-flex h-11 items-center rounded-xl bg-[#E8242C] px-5 text-sm font-bold text-white no-underline">Өргөдөл бөглөх / төлөв харах</Link>
          </div>
        </DashboardPanel>
      </DashboardPage>
    );
  }

  return (
    <DashboardPage>
      <DashboardHeader
        badge="Жолоочийн самбар"
        title={`${timeGreeting()}, ${firstName}!`}
        subtitle="Бэлэн захиалгыг авч, хүргээд «Хүргэсэн» дарна."
      />

      <DashboardStatGrid
        cols={4}
        items={[
          { icon: Package, label: 'Авах боломжтой', value: availableCount ?? '—', tone: 'warning' },
          { icon: Truck, label: 'Миний хүргэлт', value: stats?.active ?? '—', tone: 'info' },
          { icon: CheckCircle, label: 'Өнөөдөр хүргэсэн', value: stats?.todayDelivered ?? '—', tone: 'success' },
          { icon: Clock, label: 'Энэ сарын хөлс', value: stats?.monthEarned != null ? formatPrice(stats.monthEarned) : '—', tone: 'neutral' },
        ]}
      />

      {stats && (stats.balance != null) && (
        <div className={cn('mb-4 rounded-xl border px-4 py-3 text-sm', (stats.balance ?? 0) < 0 ? 'border-amber-500/40 bg-amber-500/10' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)]')}>
          <span className="font-bold text-[var(--esl-text-primary)]">Хэтэвч: {formatPrice(stats.balance ?? 0)}</span>
          {(stats.pending ?? 0) > 0 && <span className="text-[var(--esl-text-muted)]"> · хүлээгдэж буй {formatPrice(stats.pending ?? 0)}</span>}
          {(stats.balance ?? 0) < 0 && <span className="block text-xs text-amber-700">Хасах үлдэгдэл = дэлгүүрээс бэлнээр авсан хүргэлтийн платформын шимтгэл. QPay захиалгын хөлснөөс автоматаар суутгагдана.</span>}
        </div>
      )}

      <div className="mb-4 flex items-center gap-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-1 sm:flex sm:flex-none">
          {TABS.map((t) => (
            <Link key={t.id} href={t.href} prefetch={false}
              className={cn(
                'whitespace-nowrap rounded-lg px-1 py-2 text-center text-[11px] font-bold no-underline transition-all sm:px-4 sm:text-xs',
                tab === t.id ? 'bg-[#E8242C] text-white' : 'text-[var(--esl-text-muted)] hover:text-[var(--esl-text-primary)]',
              )}>
              {t.label}
            </Link>
          ))}
        </div>
        <button type="button" onClick={() => void load()} aria-label="Шинэчлэх"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] text-[var(--esl-text-muted)]">
          <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
        </button>
      </div>

      <DashboardPanel title={TABS.find((t) => t.id === tab)?.label || ''}>
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-[var(--esl-bg-section)]" />)}
          </div>
        ) : orders.length === 0 ? (
          <div className="py-10 text-center">
            <Package className="mx-auto mb-3 h-10 w-10 text-[var(--esl-text-muted)]" />
            <p className="m-0 text-sm font-semibold text-[var(--esl-text-primary)]">{emptyText[0]}</p>
            <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">{emptyText[1]}</p>
          </div>
        ) : (
          <ul className="m-0 list-none space-y-3 p-0">
            {orders.map((o) => {
              const addr = addressOf(o);
              const phone = o.delivery?.phone || o.buyer?.phone || null;
              const tel = telHref(phone);
              const shopTel = telHref(o.shop?.phone);
              const itemCount = (o.items || []).reduce((s, i) => s + (Number(i.quantity) || 1), 0);
              return (
                <li key={o.id} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-mono text-xs font-bold text-[#E8242C]">#{o.orderNumber || o.id.slice(-6).toUpperCase()}</div>
                      <div className="mt-0.5 text-sm font-bold text-[var(--esl-text-primary)]">{o.buyer?.name || 'Худалдан авагч'}</div>
                      <div className="text-xs text-[var(--esl-text-muted)]">{itemCount} бараа</div>
                    </div>
                    <div className="shrink-0 text-right text-sm font-black text-[var(--esl-text-primary)]">{formatPrice(o.total || 0)}</div>
                  </div>

                  {o.shop && (
                    <div className="mt-3 flex items-start gap-2 text-xs text-[var(--esl-text-secondary)]">
                      <Store className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0">
                        <b>Авах:</b> {o.shop.name}{o.shop.address ? ` — ${o.shop.address}` : ''}
                        {shopTel && <> · <a href={shopTel} className="text-blue-500 no-underline">{o.shop.phone}</a></>}
                      </span>
                    </div>
                  )}
                  {addr && (
                    <a href={`https://maps.google.com/?q=${encodeURIComponent(`${addr}, Улаанбаатар`)}`} target="_blank" rel="noopener noreferrer"
                      className="mt-2 flex items-start gap-2 text-xs text-blue-500 no-underline">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span><b>Хүргэх:</b> {addr}</span>
                    </a>
                  )}
                  {o.pay && (
                    <div className="mt-2 rounded-lg bg-emerald-500/10 px-2.5 py-1.5 text-xs text-[var(--esl-text-primary)]">
                      <b>Хөлс: {formatPrice(o.pay.net)}</b> <span className="text-[var(--esl-text-muted)]">(хүргэлт {formatPrice(o.pay.fee)} − шимтгэл {formatPrice(o.pay.commission)})</span>
                      <span className="block text-[11px] text-[var(--esl-text-secondary)]">
                        {o.pay.fromShop
                          ? `Хүргэлтийн ${formatPrice(o.pay.fee)}-ийг дэлгүүрээс барааг авахдаа авна; шимтгэл хэтэвчнээс суутгагдана.`
                          : o.pay.status === 'escrow_paid' ? 'Хэтэвчид орсон.' : o.pay.status === 'escrow_void' ? 'Захиалга буцаагдсан тул цуцлагдсан.' : 'Худалдан авагч хүлээн авмагц (72 цагт) хэтэвчид автоматаар орно.'}
                      </span>
                    </div>
                  )}
                  {tab === 'available' && (
                    <p className="m-0 mt-2 flex items-center gap-1.5 text-[11px] text-[var(--esl-text-muted)]"><Lock className="h-3 w-3" /> Утас, бүтэн хаяг захиалгыг авсны дараа харагдана</p>
                  )}
                  {o.delivery?.note && (
                    <p className="m-0 mt-2 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-600">📝 {o.delivery.note}</p>
                  )}

                  {tab === 'mine' && o.needsCode && (
                    <label className="mt-3 block text-xs font-semibold text-[var(--esl-text-secondary)]">
                      Худалдан авагчийн хүргэлтийн код
                      <input value={codes[o.id] || ''} onChange={(e) => setCodes((c) => ({ ...c, [o.id]: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4) }))}
                        inputMode="text" autoCapitalize="characters" autoComplete="off" placeholder="XXXX"
                        className="mt-1 w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-2.5 text-center font-mono text-lg font-black tracking-[0.4em] text-[var(--esl-text-primary)] outline-none focus:border-emerald-600" />
                      <span className="mt-1 block font-normal text-[var(--esl-text-muted)]">Барааг өгөхдөө худалдан авагчаас асууна. Код зөв орсон үед л хүргэсэн болно.</span>
                    </label>
                  )}
                  {tab !== 'history' && (
                    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                      {tab === 'mine' && tel && (
                        <a href={tel} className="flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] py-2.5 text-sm font-bold text-[var(--esl-text-primary)] no-underline">
                          <Phone className="h-4 w-4" /> Залгах {phone}
                        </a>
                      )}
                      <button type="button" disabled={busyId === o.id} onClick={() => void act(o, tab === 'available' ? 'accept' : 'deliver')}
                        className={cn(
                          'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-none py-2.5 text-sm font-bold text-white disabled:opacity-60',
                          tab === 'available' ? 'bg-[#E8242C]' : 'bg-emerald-600',
                        )}>
                        {tab === 'available' ? <><Truck className="h-4 w-4" /> Захиалга авах</> : <><CheckCircle className="h-4 w-4" /> Хүргэсэн</>}
                      </button>
                    </div>
                  )}
                  {tab === 'history' && o.updatedAt && (
                    <p className="m-0 mt-2 text-[11px] text-[var(--esl-text-muted)]">Хүргэсэн: {new Date(o.updatedAt).toLocaleString('en-GB', { timeZone: 'Asia/Ulaanbaatar' })}</p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </DashboardPanel>
    </DashboardPage>
  );
}

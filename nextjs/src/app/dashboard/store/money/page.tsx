'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Wallet, Clock, HandCoins, CheckCircle2, ArrowRight, Info } from 'lucide-react';
import { OrdersAPI, type Order } from '@/lib/api';
import { formatPrice } from '@/lib/utils';
import ShopPaymentSettings from '@/components/store/ShopPaymentSettings';
import WalletWithdrawPanel from '@/components/shared/WalletWithdrawPanel';

type Commission = {
  id: string;
  orderId: string;
  sellerName: string;
  commissionAmount: number;
  status: 'pending' | 'confirmed' | 'paid' | 'cancelled';
  createdAt: string;
};

// Төлбөр бодитоор дэлгүүрт орсон эсэх: шууд төлбөрт дэлгүүр баталгаажуулсан, бусад нь баталгаажсан төлөвт орсон
function isPaid(o: Order): boolean {
  if (o.status === 'cancelled') return false;
  if (o.paymentMethod === 'direct') return Boolean(o.paymentConfirmedAt);
  return o.status !== 'pending';
}

function sameMonth(iso: string): boolean {
  const d = new Date(iso);
  const n = new Date();
  return d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth();
}

/**
 * Мөнгө & комисс — дэлгүүрт орсон мөнгө, шалгах төлбөр, борлуулагчид төлөх комисс, хүлээн авах данс нэг дор.
 * Төлбөр дэлгүүрт шууд ордог тул платформ мөнгө барихгүй; комиссыг дэлгүүр өөрөө шилжүүлнэ.
 */
export default function StoreMoneyPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [commissions, setCommissions] = useState<Commission[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const token = localStorage.getItem('token');
    Promise.allSettled([
      OrdersAPI.list({ limit: '200' }),
      fetch('/api/store/commissions', { headers: token ? { Authorization: `Bearer ${token}` } : {} }).then((r) => r.json()),
    ]).then(([o, c]) => {
      if (!alive) return;
      if (o.status === 'fulfilled') setOrders(o.value.orders || []);
      if (c.status === 'fulfilled' && c.value?.success) setCommissions(c.value.data?.commissions || []);
      setLoading(false);
    });
    return () => { alive = false; };
  }, []);

  const stats = useMemo(() => {
    const paid = orders.filter(isPaid);
    const monthIn = paid.filter((o) => sameMonth(o.createdAt)).reduce((s, o) => s + (o.total || 0), 0);
    const totalIn = paid.reduce((s, o) => s + (o.total || 0), 0);
    // Платформын жолооч хүргэсэн: хүргэлтийн мөнгө жолоочид (QPay-д дундын данснаас, шууд төлбөрт та барааг өгөхдөө жолоочид өгнө)
    const driverMonth = paid.filter((o) => sameMonth(o.createdAt) && (o.driverFee || 0) > 0).reduce((s, o) => s + (o.driverFee || 0), 0);
    const awaiting = orders.filter((o) => o.paymentMethod === 'direct' && o.status === 'pending' && o.buyerPaidAt && !o.paymentConfirmedAt);
    const owe = commissions.filter((c) => c.status === 'confirmed');
    const upcoming = commissions.filter((c) => c.status === 'pending');
    const paidOut = commissions.filter((c) => c.status === 'paid');
    const sum = (list: Commission[]) => list.reduce((s, c) => s + c.commissionAmount, 0);
    return {
      monthIn, totalIn, paidCount: paid.length, driverMonth,
      awaiting, awaitingSum: awaiting.reduce((s, o) => s + (o.total || 0), 0),
      owe, oweSum: sum(owe), upcomingSum: sum(upcoming), paidOutSum: sum(paidOut),
    };
  }, [orders, commissions]);

  const cards = [
    { icon: Wallet, label: 'Энэ сард орсон', value: formatPrice(stats.monthIn), sub: `Нийт ${formatPrice(stats.totalIn)} · ${stats.paidCount} захиалга${stats.driverMonth ? ` · үүнээс жолоочийн хүргэлт ${formatPrice(stats.driverMonth)}` : ''}`, color: '#16A34A' },
    { icon: Clock, label: 'Шалгах төлбөр', value: formatPrice(stats.awaitingSum), sub: `${stats.awaiting.length} худалдан авагч "төлсөн" гэсэн`, color: '#D97706' },
    { icon: HandCoins, label: 'Борлуулагчид төлөх', value: formatPrice(stats.oweSum), sub: `Хүргэгдээгүй: ${formatPrice(stats.upcomingSum)}`, color: '#E8242C' },
    { icon: CheckCircle2, label: 'Төлсөн комисс', value: formatPrice(stats.paidOutSum), sub: 'Борлуулагчдад шилжүүлсэн', color: '#2563EB' },
  ];

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-black text-[var(--esl-text-primary)] m-0">Мөнгө & комисс</h1>
        <p className="text-sm text-[var(--esl-text-muted)] mt-1 mb-0">
          Захиалгын төлбөр таны дансанд шууд ордог. Борлуулагчийн комиссыг захиалга хүргэгдсэний дараа та өөрөө шилжүүлнэ.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center mb-3" style={{ background: `${c.color}1A`, color: c.color }}>
              <c.icon className="w-[18px] h-[18px]" />
            </div>
            <div className="text-lg md:text-xl font-black text-[var(--esl-text-primary)]">{loading ? '…' : c.value}</div>
            <div className="text-xs font-semibold text-[var(--esl-text-secondary)] mt-0.5">{c.label}</div>
            <div className="text-[11px] text-[var(--esl-text-muted)] mt-1 leading-snug">{loading ? '' : c.sub}</div>
          </div>
        ))}
      </div>

      {stats.awaiting.length > 0 && (
        <section className="rounded-2xl border border-[#D97706]/40 bg-[#D97706]/5 p-4">
          <div className="flex items-center justify-between gap-3 mb-3">
            <h2 className="text-sm font-bold text-[var(--esl-text-primary)] m-0">Дансаа шалгаад баталгаажуулна уу</h2>
            <Link href="/dashboard/store/orders" prefetch={false} className="text-xs font-bold text-[#D97706] no-underline inline-flex items-center gap-1">Захиалга руу <ArrowRight className="w-3.5 h-3.5" /></Link>
          </div>
          <ul className="m-0 p-0 list-none space-y-2">
            {stats.awaiting.slice(0, 5).map((o) => (
              <li key={o._id} className="flex items-center justify-between text-sm">
                <span className="text-[var(--esl-text-secondary)]">#{o.orderNumber || o._id.slice(-6)}</span>
                <span className="font-bold text-[var(--esl-text-primary)]">{formatPrice(o.total || 0)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 md:p-5">
        <div className="flex items-center justify-between gap-3 mb-3">
          <h2 className="text-base font-bold text-[var(--esl-text-primary)] m-0">Борлуулагчид төлөх комисс</h2>
          <Link href="/dashboard/store/commissions" prefetch={false} className="text-xs font-bold text-[#E8242C] no-underline inline-flex items-center gap-1">Бүгд <ArrowRight className="w-3.5 h-3.5" /></Link>
        </div>
        {loading ? (
          <p className="text-sm text-[var(--esl-text-muted)] m-0">Ачааллаж байна…</p>
        ) : stats.owe.length === 0 ? (
          <p className="text-sm text-[var(--esl-text-muted)] m-0 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            Одоогоор төлөх комисс алга. Борлуулагчийн холбоосоор орсон захиалга хүргэгдмэгц энд гарна.
          </p>
        ) : (
          <ul className="m-0 p-0 list-none divide-y divide-[var(--esl-border)]">
            {stats.owe.slice(0, 8).map((c) => (
              <li key={c.id} className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-[var(--esl-text-primary)] font-semibold">{c.sellerName}</span>
                <span className="font-black text-[#E8242C]">{formatPrice(c.commissionAmount)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Худалдан авагч мөнгөө шилжүүлэх данс — шууд төлбөрт заавал хэрэгтэй */}
      <ShopPaymentSettings />

      {/* QPay-ээр (дундын данс) төлөгдсөн захиалгын орлого энд орно — банк руу татна */}
      <div className="mt-5"><WalletWithdrawPanel title="eseller хэтэвч (QPay дундын данснаас орсон орлого)" /></div>
    </div>
  );
}

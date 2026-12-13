'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Link2, Phone, RefreshCw, Store } from 'lucide-react';

type AffiliateStage = 'joined' | 'requested' | 'approved' | 'clicked' | 'sold';
type StoreStage = 'joined' | 'shop' | 'products' | 'orders';

interface AffiliateRow {
  id: string; name: string; email: string; phone: string | null; isActive: boolean; createdAt: string;
  username: string | null; requested: number; approved: number; pending: number; clicks: number; orders: number;
  totalEarned: number; stage: AffiliateStage;
}

interface StoreRow {
  id: string; name: string; email: string; phone: string | null; isActive: boolean; createdAt: string;
  shop: { name: string; slug: string; isBlocked: boolean } | null;
  products: number; orders: number; pendingAffiliateRequests: number; stage: StoreStage;
}

interface PartnerStatus {
  liveProducts: number;
  affiliates: AffiliateRow[];
  stores: StoreRow[];
  summary: {
    affiliates: Record<AffiliateStage | 'total' | 'noPhone' | 'pendingRequests', number>;
    stores: Record<StoreStage | 'total' | 'noPhone', number>;
  };
}

const AFFILIATE_STAGES: { key: AffiliateStage; label: string; next: string; color: string }[] = [
  { key: 'joined', label: 'Бүртгүүлсэн', next: 'Бараа сонгоогүй', color: '#EF4444' },
  { key: 'requested', label: 'Бараа сонгосон', next: 'Дэлгүүрийн зөвшөөрөл хүлээж байна', color: '#F59E0B' },
  { key: 'approved', label: 'Зөвшөөрөгдсөн', next: 'Линкээ тараагаагүй', color: '#EAB308' },
  { key: 'clicked', label: 'Хандалт авсан', next: 'Борлуулалт хийгээгүй', color: '#3B82F6' },
  { key: 'sold', label: 'Борлуулсан', next: 'Идэвхтэй', color: '#22C55E' },
];

const STORE_STAGES: { key: StoreStage; label: string; next: string; color: string }[] = [
  { key: 'joined', label: 'Бүртгүүлсэн', next: 'Дэлгүүр нээгээгүй', color: '#EF4444' },
  { key: 'shop', label: 'Дэлгүүр нээсэн', next: 'Бараа оруулаагүй', color: '#F59E0B' },
  { key: 'products', label: 'Бараатай', next: 'Захиалга аваагүй', color: '#3B82F6' },
  { key: 'orders', label: 'Захиалга авсан', next: 'Идэвхтэй', color: '#22C55E' },
];

function daysSince(iso: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
}

function Funnel<K extends string>({ stages, counts, total }: {
  stages: { key: K; label: string; color: string }[];
  counts: Record<string, number>;
  total: number;
}) {
  return (
    <div className="flex gap-1.5">
      {stages.map((s) => {
        const n = counts[s.key] || 0;
        return (
          <div key={s.key} className="flex-1 min-w-0 rounded-xl border border-dash-border bg-white/[.02] p-3">
            <div className="text-xl font-black" style={{ color: n ? s.color : 'rgba(255,255,255,.25)' }}>{n}</div>
            <div className="text-[10px] text-white/45 leading-tight mt-0.5">{s.label}</div>
            <div className="h-1 rounded-full bg-white/[.06] mt-2 overflow-hidden">
              <div className="h-full rounded-full" style={{ width: total ? `${(n / total) * 100}%` : 0, background: s.color }} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

function StageBadge({ label, color }: { label: string; color: string }) {
  return (
    <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg whitespace-nowrap" style={{ background: color + '1F', color }}>
      {label}
    </span>
  );
}

function Contact({ phone, email }: { phone: string | null; email: string }) {
  return phone
    ? <a href={`tel:${phone}`} className="text-white/60 text-xs no-underline hover:text-white flex items-center gap-1"><Phone size={11} />{phone}</a>
    : <span className="text-red-400/80 text-[11px]" title={email}>Утасгүй</span>;
}

export default function PartnerStatusPanel() {
  const [data, setData] = useState<PartnerStatus | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/admin/partner-status', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ачааллахад алдаа гарлаа');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(load, 0);
    return () => window.clearTimeout(t);
  }, [load]);

  if (loading && !data) {
    return <div className="bg-dash-card border border-dash-border rounded-2xl p-6 text-white/30 text-sm">Борлуулагч, дэлгүүрийн төлөв ачааллаж байна...</div>;
  }
  if (error && !data) {
    return (
      <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3">
        <AlertTriangle size={18} className="text-red-400 shrink-0" />
        <p className="text-red-400 text-sm">Төлөв ачааллахад алдаа: {error}</p>
        <button onClick={load} className="ml-auto text-red-400 text-xs font-bold bg-red-500/10 px-3 py-1.5 rounded-lg border-none cursor-pointer">Дахин</button>
      </div>
    );
  }
  if (!data) return null;

  const a = data.summary.affiliates;
  const s = data.summary.stores;
  const stuckAffiliates = a.total - a.sold;
  const alerts: string[] = [];
  if (a.total > 0 && data.liveProducts < a.total * 3) {
    alerts.push(`${a.total} борлуулагчид зарах идэвхтэй бараа ердөө ${data.liveProducts} байна — дэлгүүр, бараа нэмэхгүй бол борлуулагчид гарна.`);
  }
  if (a.joined > 0) alerts.push(`${a.joined} борлуулагч бүртгүүлээд бараа сонгоогүй — эхний алхмыг зааж өгөх хэрэгтэй.`);
  if (a.pendingRequests > 0) alerts.push(`Борлуулагчдын ${a.pendingRequests} барааны хүсэлт дэлгүүрийн зөвшөөрөл хүлээж байна.`);
  if (s.joined + s.shop > 0) alerts.push(`${s.joined + s.shop} дэлгүүр эзэн бараагүй байна (${s.joined} нь дэлгүүрээ ч нээгээгүй).`);
  if (a.noPhone + s.noPhone > 0) alerts.push(`${a.noPhone + s.noPhone} хүн утасгүй бүртгэлтэй — зөвхөн и-мэйлээр холбогдоно.`);

  const affiliateStage = new Map(AFFILIATE_STAGES.map((x) => [x.key, x]));
  const storeStage = new Map(STORE_STAGES.map((x) => [x.key, x]));
  // Хамгийн доод шатанд, хамгийн удаан гацсан нь эхэнд.
  const affiliateRows = [...data.affiliates].sort((x, y) =>
    AFFILIATE_STAGES.findIndex((st) => st.key === x.stage) - AFFILIATE_STAGES.findIndex((st) => st.key === y.stage) ||
    daysSince(y.createdAt) - daysSince(x.createdAt));
  const storeRows = [...data.stores].sort((x, y) =>
    STORE_STAGES.findIndex((st) => st.key === x.stage) - STORE_STAGES.findIndex((st) => st.key === y.stage) ||
    daysSince(y.createdAt) - daysSince(x.createdAt));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-white text-base font-black m-0">Борлуулагч, дэлгүүрийн төлөв</h2>
          <p className="text-white/35 text-xs mt-0.5">
            {a.total} борлуулагчаас {stuckAffiliates} нь борлуулалт хийгээгүй · {s.total} дэлгүүр эзнээс {s.total - s.orders} нь захиалга аваагүй · Зарах идэвхтэй бараа: {data.liveProducts}
          </p>
        </div>
        <button onClick={load} disabled={loading} className="p-2 rounded-lg bg-white/[.05] border border-white/10 text-white/50 hover:text-white transition cursor-pointer disabled:opacity-40">
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {alerts.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-1.5">
          {alerts.map((t) => (
            <p key={t} className="text-amber-300 text-xs m-0 flex gap-2"><AlertTriangle size={14} className="shrink-0 mt-px" />{t}</p>
          ))}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-dash-card border border-dash-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-white text-sm font-bold"><Link2 size={16} className="text-[#F59E0B]" />Борлуулагчид ({a.total})</div>
          <Funnel stages={AFFILIATE_STAGES} counts={a} total={a.total} />
          <table className="w-full text-xs">
            <thead>
              <tr>{['Нэр', 'Шат', 'Дараагийн алхам', 'Бараа', 'Хандалт', 'Холбоо', 'Хоног'].map((h) => (
                <th key={h} className="text-left py-2 pr-2 text-[10px] font-bold text-white/35 uppercase tracking-wider border-b border-dash-border">{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {affiliateRows.length === 0 ? (
                <tr><td colSpan={7} className="py-6 text-center text-white/30">Борлуулагч алга</td></tr>
              ) : affiliateRows.map((r) => {
                const st = affiliateStage.get(r.stage)!;
                return (
                  <tr key={r.id} className="border-b border-white/[.04]">
                    <td className="py-2 pr-2 text-white font-semibold max-w-[140px] truncate" title={r.email}>{r.name}</td>
                    <td className="py-2 pr-2"><StageBadge label={st.label} color={st.color} /></td>
                    <td className="py-2 pr-2 text-white/50">{st.next}</td>
                    <td className="py-2 pr-2 text-white/60">{r.approved}/{r.requested}</td>
                    <td className="py-2 pr-2 text-white/60">{r.clicks}{r.orders ? ` · ${r.orders} захиалга` : ''}</td>
                    <td className="py-2 pr-2"><Contact phone={r.phone} email={r.email} /></td>
                    <td className="py-2 text-white/40">{daysSince(r.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="bg-dash-card border border-dash-border rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-white text-sm font-bold"><Store size={16} className="text-[#22C55E]" />Дэлгүүр эзэд ({s.total})</div>
          <Funnel stages={STORE_STAGES} counts={s} total={s.total} />
          <table className="w-full text-xs">
            <thead>
              <tr>{['Нэр', 'Шат', 'Дараагийн алхам', 'Бараа', 'Захиалга', 'Холбоо', 'Хоног'].map((h) => (
                <th key={h} className="text-left py-2 pr-2 text-[10px] font-bold text-white/35 uppercase tracking-wider border-b border-dash-border">{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {storeRows.length === 0 ? (
                <tr><td colSpan={7} className="py-6 text-center text-white/30">Дэлгүүр эзэн алга</td></tr>
              ) : storeRows.map((r) => {
                const st = storeStage.get(r.stage)!;
                return (
                  <tr key={r.id} className="border-b border-white/[.04]">
                    <td className="py-2 pr-2 text-white font-semibold max-w-[140px] truncate" title={r.email}>
                      {r.shop ? <a href={`/${r.shop.slug}`} target="_blank" rel="noopener noreferrer" className="text-white no-underline hover:underline">{r.shop.name}</a> : r.name}
                    </td>
                    <td className="py-2 pr-2"><StageBadge label={st.label} color={st.color} /></td>
                    <td className="py-2 pr-2 text-white/50">
                      {st.next}{r.pendingAffiliateRequests ? ` · ${r.pendingAffiliateRequests} хүсэлт хүлээж буй` : ''}
                    </td>
                    <td className="py-2 pr-2 text-white/60">{r.products}</td>
                    <td className="py-2 pr-2 text-white/60">{r.orders}</td>
                    <td className="py-2 pr-2"><Contact phone={r.phone} email={r.email} /></td>
                    <td className="py-2 text-white/40">{daysSince(r.createdAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

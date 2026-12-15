'use client'
import Link from 'next/link'

import { useState, useEffect } from 'react'
import { cn } from '@/lib/utils'
import { landedCost, LANDED_DEFAULTS, type LandedInput } from '@/lib/landed-cost'
import {
  Search, Plus, RefreshCw, ExternalLink, TrendingUp, Package,
} from 'lucide-react'

type SupplierProduct = { supplierId: string; supplierName?: string; name: string; supplierPrice: number; supplierCurrency?: string; images?: string[]; supplierUrl?: string; supplierStock?: number | null; orders: number; shipping?: string; shippingDays?: number; rating?: number }
type MyDropship = { id: string; supplierPrice: number; supplierCurrency?: string; supplierUrl?: string; syncStatus?: string; supplierData?: { costMnt?: number; landed?: unknown } | null; product?: { name?: string; price?: number; images?: string[] } | null }

const SOURCES = [
  { id: 'aliexpress', label: 'AliExpress', flag: '🇨🇳', color: '#E8242C' },
  { id: 'cj', label: 'CJ Dropship', flag: '📦', color: '#FF6B00' },
]

type Settings = Omit<LandedInput, 'supplierPrice' | 'usdRate'>
const SETTINGS_KEY = 'eseller_dropship_landed'
const FIELDS: { key: keyof Settings; label: string; unit: string; step: number; hint: string }[] = [
  { key: 'cargoPerKg', label: 'Карго', unit: '₮/кг', step: 100, hint: 'Таны каргоны үнэ (Эрээн/Бээжин → УБ)' },
  { key: 'weightKg', label: 'Жин (анхдагч)', unit: 'кг', step: 0.1, hint: 'Нэг ширхэг, сав баглаатай. Бараа бүр дээр өөрчилж болно' },
  { key: 'supplierShippingUsd', label: 'Нийлүүлэгчийн тээвэр', unit: '$', step: 0.5, hint: 'Нийлүүлэгчээс карго хүртэл төлөх тээвэр' },
  { key: 'dutyPct', label: 'Гаалийн татвар', unit: '%', step: 1, hint: 'Ерөнхий хувь 5%. Барааны төрлөөс хамаарч өөр байж болно' },
  { key: 'vatPct', label: 'НӨАТ', unit: '%', step: 1, hint: 'Гаалийн үнэ + татвар дээр 10%' },
  { key: 'fxBufferPct', label: 'Ханшийн нөөц', unit: '%', step: 1, hint: 'Ханш өсөх эрсдэлд' },
  { key: 'marginPct', label: 'Цэвэр ашиг', unit: '%', step: 5, hint: 'Буух өртөг дээр' },
  { key: 'affiliatePct', label: 'Борлуулагчийн шимтгэл', unit: '%', step: 1, hint: '0 бол борлуулагчдад нээхгүй' },
]

// Нэвтрэлтийн токен (cookie байхгүй үед ч API зөвшөөрнө)
function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  let token: string | null = null
  try { token = localStorage.getItem('token') } catch {}
  return token ? { ...extra, Authorization: `Bearer ${token}` } : extra
}

export default function DropshipPage() {
  const [tab, setTab] = useState<'search' | 'my'>('search')
  const [source, setSource] = useState('aliexpress')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SupplierProduct[]>([])
  const [myProducts, setMyProducts] = useState<MyDropship[]>([])
  const [loading, setLoading] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [importing, setImporting] = useState<string | null>(null)
  const [settings, setSettings] = useState<Settings>(LANDED_DEFAULTS)
  const [usdRate, setUsdRate] = useState<number | null>(null)
  const [feePct, setFeePct] = useState<number>(2)
  const [weights, setWeights] = useState<Record<string, number>>({})
  const [showCalc, setShowCalc] = useState(true)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
      if (saved && typeof saved === 'object') {
        const t = window.setTimeout(() => setSettings((s) => ({ ...s, ...saved })), 0)
        return () => window.clearTimeout(t)
      }
    } catch {}
  }, [])
  useEffect(() => {
    fetch('/api/dropship/rate').then((r) => r.json()).then((d) => { if (d.usdRate) setUsdRate(d.usdRate); if (Number.isFinite(d.platformFeePct)) setFeePct(d.platformFeePct) }).catch(() => {})
  }, [])
  const setField = (k: keyof Settings, v: number) => {
    setSettings((s) => {
      const next = { ...s, [k]: Number.isFinite(v) ? v : 0 }
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)) } catch {}
      return next
    })
  }
  const paramsFor = (p: SupplierProduct): Settings => ({ ...settings, weightKg: weights[p.supplierId] ?? settings.weightKg })
  const [msg, setMsg] = useState('')


  const search = async () => {
    if (!query.trim()) return
    setLoading(true)
    setMsg('')
    try {
      const r = await fetch(`/api/dropship/search?q=${encodeURIComponent(query)}&source=${source}`, { headers: authHeaders() })
      const d = await r.json()
      setResults(d.products || [])
      if (!r.ok) setMsg(d.error || 'Хайлт амжилтгүй')
    } catch {
      setMsg('Сүлжээний алдаа')
    }
    setLoading(false)
  }

  const importProduct = async (p: SupplierProduct) => {
    setImporting(p.supplierId)
    try {
      const r = await fetch('/api/dropship/import', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ...p, landed: paramsFor(p) }),
      })
      const d = await r.json()
      if (d.success) {
        setMsg(`"${p.name.slice(0, 30)}..." нэмэгдлээ — ${d.sellPrice?.toLocaleString()}₮ (буух өртөг ${d.costMnt?.toLocaleString()}₮, ашиг ${d.breakdown?.profit?.toLocaleString()}₮) · "Захиалгаар, ${d.days} хоногт ирнэ"`)
      } else {
        setMsg(d.error || 'Алдаа')
      }
    } catch {
      setMsg('Сүлжээний алдаа')
    }
    setImporting(null)
  }

  const fetchMyProducts = async () => {
    try {
      const r = await fetch('/api/dropship/sync', { headers: authHeaders() })
      const d = await r.json()
      setMyProducts(d.products || [])
    } catch {}
  }

  useEffect(() => {
    const deferred = window.setTimeout(() => {
      if (tab === 'my') fetchMyProducts()
    }, 0);
    return () => window.clearTimeout(deferred);
  }, [tab])

  const syncAll = async () => {
    setSyncing(true)
    setMsg('')
    try {
      const r = await fetch('/api/dropship/sync', { method: 'POST', headers: authHeaders() })
      const d = await r.json()
      setMsg(r.ok ? `${d.synced} барааны үнэ шинэчлэгдлээ${d.liveSupplierPrices ? ' (AliExpress-ийн одоогийн үнээр)' : ''} — $1 = ${d.usdRate?.toLocaleString()}₮${d.paused ? ` · ${d.paused} бараа нийлүүлэгч дээр дууссан тул түр нуугдлаа` : ''}` : (d.error || 'Шинэчилж чадсангүй'))
    } catch {
      setMsg('Sync алдаа')
    }
    setSyncing(false)
    fetchMyProducts()
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-extrabold text-[var(--esl-text-primary)]">Dropshipping</h1>
        <p className="text-sm text-[var(--esl-text-secondary)]">AliExpress, CJ-с бараа хайж дэлгүүртээ нэмэх</p>
        <div className="mt-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-xs leading-relaxed text-[var(--esl-text-secondary)]">
          <b className="text-[var(--esl-text-primary)]">Анхаар:</b> нэмсэн бараа <b>«Захиалгаар»</b> төрлөөр, нийлүүлэгчийн бодит хүргэх хоногтой харагдана.
          Хугацаа хэтэрвэл худалдан авагч цуцалж мөнгөө буцааж авна. Зарах үнэ нь <b>Монголд буух өртөг</b> (карго, гааль, НӨАТ орсон) дээр тооцогдоно — каргоны үнэ, жингээ үнэн зөв оруулна уу.
          Брэндийн нэрээр зарагдах (Nike, Apple…) болон хуулбар бараа импортлох боломжгүй.
          <br />Захиалга орж төлбөр баталгаажмагц <Link href="/dashboard/store/cargo" className="font-bold text-[var(--esl-brand)]">Карго</Link> хэсэгт ачаа үүснэ: нийлүүлэгчид Хятадын хүлээн авах хаяг руу ESL-кодтой захиална, eseller багцлан авчирч жолоочоор хүргэнэ.
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[var(--esl-border)] pb-0">
        {([
          { key: 'search', label: 'Бараа хайх', icon: <Search className="w-4 h-4" /> },
          { key: 'my', label: `Миний бараа (${myProducts.length})`, icon: <Package className="w-4 h-4" /> },
        ] as const).map(t => (
          <button key={t.key} onClick={() => setTab(t.key)}
            className={cn('flex items-center gap-2 px-4 py-3 text-sm font-semibold border-b-2 -mb-px transition cursor-pointer bg-transparent border-x-0 border-t-0',
              tab === t.key
                ? 'border-b-[#E8242C] text-[#E8242C]'
                : 'border-b-transparent text-[var(--esl-text-muted)] hover:text-[var(--esl-text-secondary)]')}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {/* ── SEARCH ── */}
      {tab === 'search' && (
        <div className="space-y-4">
          {/* Source buttons */}
          <div className="flex gap-2">
            {SOURCES.map(s => (
              <button key={s.id} onClick={() => setSource(s.id)}
                className={cn('px-4 py-2 rounded-xl text-sm font-semibold border-2 cursor-pointer transition',
                  source === s.id ? 'text-white' : 'bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)] border-[var(--esl-border)]')}
                style={source === s.id ? { background: s.color, borderColor: s.color } : undefined}>
                {s.flag} {s.label}
              </button>
            ))}
          </div>

          {/* Search bar + margin */}
          <div className="flex gap-2 flex-wrap">
            <input value={query} onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && search()}
              placeholder="Жишээ: ноосон ороолт, утасны тавиур, гал тогооны хэрэгсэл..."
              className="flex-1 min-w-[200px] bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-lg px-3.5 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none" />
            <button type="button" onClick={() => setShowCalc((v) => !v)}
              className="flex items-center gap-1.5 bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-lg px-3 py-2 text-xs font-semibold text-[var(--esl-text-secondary)] cursor-pointer">
              <TrendingUp size={14} className="text-green-600" /> Буух үнийн тохиргоо
            </button>
            <button onClick={search} disabled={loading}
              className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#E8242C] text-white border-none cursor-pointer hover:bg-[#c41e25] transition disabled:opacity-50">
              <Search size={15} /> {loading ? 'Хайж байна...' : 'Хайх'}
            </button>
          </div>

          {showCalc && (
            <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Монголд буух үнэ — тооцооны тохиргоо</p>
                <p className="m-0 text-xs text-[var(--esl-text-muted)]">
                  Өнөөдрийн ханш: {usdRate ? <b className="text-[var(--esl-text-primary)]">$1 = {usdRate.toLocaleString('en-US', { maximumFractionDigits: 0 })}₮</b> : 'ачаалж байна…'}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {FIELDS.map((f) => (
                  <label key={f.key} className="block" title={f.hint}>
                    <span className="mb-1 block text-[11px] font-semibold text-[var(--esl-text-muted)]">{f.label}</span>
                    <span className="flex items-center gap-1 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-2.5 py-1.5">
                      <input type="number" min={0} step={f.step} value={settings[f.key]}
                        onChange={(e) => setField(f.key, parseFloat(e.target.value))}
                        className="w-full min-w-0 border-none bg-transparent text-sm font-bold text-[var(--esl-text-primary)] outline-none" />
                      <span className="text-xs text-[var(--esl-text-muted)]">{f.unit}</span>
                    </span>
                  </label>
                ))}
              </div>
              {settings.cargoPerKg === 0 && (
                <p className="m-0 mt-2 text-xs font-semibold text-amber-600">Каргоны үнээ (₮/кг) оруулна уу — 0 байвал тээврийн зардал үнэд орохгүй.</p>
              )}
              <p className="m-0 mt-2 text-[11px] leading-relaxed text-[var(--esl-text-muted)]">
                Томьёо: (бараа + тээвэр) × ханш(+нөөц) → + гаалийн татвар → + НӨАТ = <b>буух өртөг</b>. Зарах үнээс платформын {feePct}% ба борлуулагчийн шимтгэл хасагдсаны дараа цэвэр ашиг үлдэнэ.
                Гаалийн эцсийн дүнг гааль тогтооно — энэ нь тооцоолол.
              </p>
            </div>
          )}

          {msg && (
            <p className={cn('text-sm', msg.includes('нэмэгдлээ') ? 'text-green-600' : msg.includes('шинэчлэгдлээ') ? 'text-green-600' : 'text-red-600')}>
              {msg}
            </p>
          )}

          {/* Results grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map(p => {
              const c = usdRate ? landedCost({ ...paramsFor(p), supplierPrice: p.supplierPrice, usdRate, platformFeePct: feePct }) : null
              const src = SOURCES.find(s => s.id === p.supplierName)

              return (
                <div key={p.supplierId} className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl overflow-hidden hover:shadow-sm transition">
                  {/* Image */}
                  <div className="relative">
                    <img src={p.images?.[0]} alt={p.name}
                      className="w-full h-44 object-cover"
                      onError={e => { (e.target as HTMLImageElement).src = 'https://placehold.co/300x180?text=No+Image' }} />
                    <span className="absolute top-2 left-2 text-[10px] font-bold text-white px-2 py-0.5 rounded"
                      style={{ background: src?.color || '#666' }}>
                      {src?.flag} {p.supplierName?.toUpperCase()}
                    </span>
                  </div>

                  <div className="p-3.5">
                    <p className="text-[13px] font-medium text-[var(--esl-text-primary)] leading-snug line-clamp-2 mb-2.5 min-h-[36px]">
                      {p.name}
                    </p>

                    {/* Price breakdown — Монголд буух үнэ */}
                    <div className="bg-[var(--esl-bg-section)] rounded-lg p-2.5 mb-2.5 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-[var(--esl-text-muted)]">Нийлүүлэгч:</span>
                        <span className="text-[var(--esl-text-primary)] font-semibold">${p.supplierPrice}{c ? ` ≈ ${c.goods.toLocaleString()}₮` : ''}</span>
                      </div>
                      {c && <>
                        <div className="flex justify-between text-[var(--esl-text-muted)]"><span>Тээвэр/карго</span><span>+{c.freight.toLocaleString()}₮</span></div>
                        <div className="flex justify-between text-[var(--esl-text-muted)]"><span>Гааль + НӨАТ</span><span>+{(c.duty + c.vat).toLocaleString()}₮</span></div>
                        <div className="flex justify-between border-t border-[var(--esl-border)] pt-1"><span className="font-semibold text-[var(--esl-text-secondary)]">Буух өртөг</span><span className="font-bold text-[var(--esl-text-primary)]">{c.landed.toLocaleString()}₮</span></div>
                        <div className="flex justify-between"><span className="text-[var(--esl-text-muted)]">Зарах үнэ:</span><span className="text-[#E8242C] font-extrabold">{c.sellPrice.toLocaleString()}₮</span></div>
                        <div className="flex justify-between text-[var(--esl-text-muted)]"><span>Шимтгэл ({feePct}%{paramsFor(p).affiliatePct ? ` + борлуулагч ${paramsFor(p).affiliatePct}%` : ''})</span><span>−{(c.platformFee + c.affiliate).toLocaleString()}₮</span></div>
                        <div className="flex justify-between"><span className="text-[var(--esl-text-muted)]">Цэвэр ашиг:</span><span className="text-green-600 font-bold">+{c.profit.toLocaleString()}₮</span></div>
                      </>}
                      <label className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[var(--esl-text-muted)]">Жин:</span>
                        <span className="flex items-center gap-1">
                          <input type="number" min={0} step={0.1} value={weights[p.supplierId] ?? settings.weightKg}
                            onChange={(e) => setWeights((w) => ({ ...w, [p.supplierId]: parseFloat(e.target.value) || 0 }))}
                            className="w-16 rounded border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-1.5 py-0.5 text-right text-xs text-[var(--esl-text-primary)] outline-none" />
                          <span className="text-[var(--esl-text-muted)]">кг</span>
                        </span>
                      </label>
                    </div>

                    <div className="flex gap-1.5 text-[11px] text-[var(--esl-text-muted)] mb-3">
                      {typeof p.supplierStock === 'number' && <><span>📦 {p.supplierStock}</span><span>&middot;</span></>}
                      <span>🚚 {p.shipping}{p.shippingDays ? ` → ${p.shippingDays} хоног гэж амлагдана` : ''}</span>
                      {p.orders > 0 && <><span>&middot;</span><span>🛒 {p.orders}+</span></>}
                    </div>

                    <div className="flex gap-1.5">
                      <button onClick={() => importProduct(p)} disabled={importing === p.supplierId || !usdRate}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold bg-[#E8242C] text-white border-none cursor-pointer hover:bg-[#c41e25] transition disabled:opacity-50">
                        <Plus size={13} /> {importing === p.supplierId ? 'Нэмж байна...' : 'Нэмэх'}
                      </button>
                      <a href={p.supplierUrl} target="_blank" rel="noopener noreferrer"
                        className="flex items-center justify-center w-9 py-2 rounded-lg bg-[#E8242C] text-white hover:bg-[#C41E25] transition no-underline">
                        <ExternalLink size={13} />
                      </a>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          {!loading && results.length === 0 && query && (
            <div className="text-center py-16 text-[var(--esl-text-muted)]">
              <p className="text-4xl mb-3">🔍</p>
              <p>Бараа олдсонгүй</p>
            </div>
          )}
        </div>
      )}

      {/* ── MY PRODUCTS ── */}
      {tab === 'my' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[var(--esl-text-muted)]">{myProducts.length} dropship бараа</p>
            <button onClick={syncAll} disabled={syncing}
              className="flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#E8242C] text-white border-none cursor-pointer hover:bg-[#C41E25] transition disabled:opacity-50">
              <RefreshCw size={14} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Sync хийж байна...' : 'Бүгдийг sync хийх'}
            </button>
          </div>

          {msg && <p className="text-sm text-green-600">{msg}</p>}

          {myProducts.length === 0 ? (
            <div className="text-center py-20 text-[var(--esl-text-muted)]">
              <p className="text-5xl mb-3">📦</p>
              <p className="text-base">Dropship бараа байхгүй байна</p>
              <p className="text-sm mt-1">Хайлт хийж бараа нэмээрэй</p>
              <button onClick={() => setTab('search')}
                className="mt-4 inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#E8242C] text-white border-none cursor-pointer hover:bg-[#c41e25] transition">
                Бараа хайх →
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {myProducts.map((d) => {
                // Импортлох/шинэчлэх үед хадгалсан буух өртөг; хуучин импортод — өнөөдрийн ханшаар барааны үнэ л
                const costMnt = d.supplierData?.landed && d.supplierData.costMnt
                  ? d.supplierData.costMnt
                  : Math.round(d.supplierPrice * (d.supplierCurrency === 'USD' ? (usdRate || 0) : 1))
                const profit = Math.round((d.product?.price || 0) * 0.98) - costMnt
                const pctMargin = costMnt > 0 ? Math.round((profit / costMnt) * 100) : 0

                return (
                  <div key={d.id} className="flex items-center gap-3 bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-xl p-3.5">
                    <img src={d.product?.images?.[0]} alt=""
                      className="w-16 h-16 rounded-lg object-cover shrink-0"
                      onError={e => { (e.target as HTMLImageElement).src = 'https://placehold.co/64' }} />

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--esl-text-primary)] truncate">{d.product?.name}</p>
                      <div className="flex gap-3 mt-1 flex-wrap text-xs">
                        <span className="text-[var(--esl-text-muted)]">{d.supplierData?.landed ? 'Буух өртөг' : 'Барааны өртөг (карго, гааль ороогүй)'}: {costMnt.toLocaleString()}₮</span>
                        <span className="text-[#E8242C] font-bold">Зарах: {d.product?.price?.toLocaleString()}₮</span>
                        <span className={cn('font-bold', profit >= 0 ? 'text-green-600' : 'text-red-600')}>{profit >= 0 ? '+' : ''}{profit.toLocaleString()}₮ ({pctMargin}%)</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className={cn('px-2.5 py-0.5 rounded-full text-[11px] font-semibold',
                        d.syncStatus === 'success' ? 'bg-green-50 text-green-700' :
                        d.syncStatus === 'error' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600')}>
                        {d.syncStatus === 'success' ? 'Sync' : d.syncStatus === 'error' ? 'Алдаа' : 'Хүлээж байна'}
                      </span>
                      <a href={d.supplierUrl} target="_blank" rel="noopener noreferrer"
                        className="text-[var(--esl-text-muted)] hover:text-[var(--esl-text-primary)] transition">
                        <ExternalLink size={15} />
                      </a>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

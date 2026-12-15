'use client';

import { useState, useEffect, useMemo } from 'react';
import { SellerProductsAPI as ProductsAPI, Product } from '@/lib/api';
import { formatPrice, CATEGORIES, cn } from '@/lib/utils';
import { useToast } from '@/components/shared/Toast';
import {
  DashboardPage,
  DashboardHeader,
  DashboardStatGrid,
  DashboardEmpty,
  DashboardSecondaryButton,
} from '@/components/dashboard/DashboardShell';
import {
  Plus, Search, Edit3, Trash2, X, Package, Image as ImageIcon,
  FileText, DollarSign, Settings, Upload, GripVertical, Star,
  ToggleLeft, ToggleRight, Eye, AlertTriangle, Wallet,
} from 'lucide-react';
import CategorySelector from '@/components/shared/CategorySelector';
import { MediaUploader } from '@/components/shared/MediaUploader';
import TryOnEditor from '@/components/seller/TryOnEditor';
import DigitalFileInput, { type DigitalFile } from '@/components/seller/DigitalFileInput';
import { productKindOf, readPreorder, type ProductKind } from '@/lib/product-kind';
import { confirmDialog } from '@/lib/confirm-dialog';

/* ═══ Types ═══ */
interface ProductForm {
  name: string; description: string; price: string; salePrice: string;
  category: string; stock: string; commission: string; emoji: string;
  images: string[]; videoUrl: string;
  specs: { key: string; value: string }[];
  /** Барааны хуудсанд нээгддэг нэмэлт хэсгүүд: хэрэглэх заавар, анхааруулга гэх мэт */
  sections: { title: string; body: string }[];
  deliveryFee: string; estimatedMins: string;
  /** Борлуулагчид нээх эсэх — commission нь борлуулагчийн комисс (%) */
  allowAffiliate: boolean;
  /** Барааны төрөл: бэлэн / захиалгаар ирэх / дижитал файл */
  kind: ProductKind;
  preorderDays: string;
  preorderFrom: string;
  digital: DigitalFile | null;
  maxDownloads: string;
}

const EMPTY_FORM: ProductForm = {
  name: '', description: '', price: '', salePrice: '', category: '',
  stock: '10', commission: '10', emoji: '📦', images: [], videoUrl: '',
  specs: [], sections: [], deliveryFee: '', estimatedMins: '', allowAffiliate: true,
  kind: 'STORE', preorderDays: '', preorderFrom: '', digital: null, maxDownloads: '5',
};

const EMOJIS = ['📦', '👕', '👟', '🧢', '👜', '🍕', '🍔', '📱', '🎧', '💄', '✨', '🌿', '🧘', '⚽', '🎮', '📚', '🎁', '🧸', '🖨️', '🔧', '💇', '🎨'];
type ModalTab = 'info' | 'media' | 'desc' | 'price' | 'settings';

const TABS: { key: ModalTab; label: string; icon: React.ElementType }[] = [
  { key: 'info', label: 'Нэр & Үнэ', icon: Package },
  { key: 'media', label: 'Медиа', icon: ImageIcon },
  { key: 'desc', label: 'Тайлбар', icon: FileText },
  { key: 'price', label: 'Нөөц & Комисс', icon: DollarSign },
  { key: 'settings', label: 'Тохиргоо', icon: Settings },
];

/* ═══ Page ═══ */
export default function ProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(EMPTY_FORM);
  const [modalTab, setModalTab] = useState<ModalTab>('info');
  const [aiWriting, setAiWriting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tryonFor, setTryonFor] = useState<Product | null>(null);
  const toast = useToast();

  useEffect(() => { loadProducts(); }, []);
  async function loadProducts() {
    setLoading(true);
    try { const res = await ProductsAPI.list(); setProducts(res.products || []); }
    catch { setProducts([]); }
    finally { setLoading(false); }
  }

  const filtered = useMemo(() => {
    if (!search.trim()) return products;
    const q = search.toLowerCase();
    return products.filter((p) => p.name.toLowerCase().includes(q) || p.category?.toLowerCase().includes(q));
  }, [products, search]);

  const stats = useMemo(() => ({
    total: products.length,
    lowStock: products.filter((p) => (p.stock || 0) < 5).length,
    totalValue: products.reduce((s, p) => s + (p.salePrice || p.price) * (p.stock || 0), 0),
  }), [products]);

  function openAdd() { setForm(EMPTY_FORM); setEditingId(null); setModalTab('info'); setShowModal(true); }
  // «Бараа нэмэх» холбоос (/products/new → ?add=1) — шууд нэмэх цонх нээнэ
  useEffect(() => {
    if (typeof window === 'undefined' || new URLSearchParams(window.location.search).get('add') !== '1') return;
    const t = window.setTimeout(() => {
      setForm(EMPTY_FORM); setEditingId(null); setModalTab('info'); setShowModal(true);
      window.history.replaceState(null, '', window.location.pathname);
    }, 0);
    return () => window.clearTimeout(t);
  }, []);
  function openEdit(p: Product) {
    setForm({
      name: p.name, description: p.description || '', price: String(p.price),
      salePrice: p.salePrice ? String(p.salePrice) : '', category: p.category || 'other',
      stock: String(p.stock || 0),
      commission: String(p.affiliateCommission ?? 10),
      allowAffiliate: Boolean(p.allowAffiliate),
      emoji: p.emoji || '📦', images: p.images || [],
      videoUrl: String((p as { metadata?: { videoUrl?: unknown } }).metadata?.videoUrl || ''),
      specs: Array.isArray((p as { metadata?: { specs?: unknown } }).metadata?.specs)
        ? ((p as { metadata?: { specs?: { key: string; value: string }[] } }).metadata!.specs!)
        : [],
      sections: Array.isArray((p as { metadata?: { sections?: unknown } }).metadata?.sections)
        ? ((p as { metadata?: { sections?: { title: string; body: string }[] } }).metadata!.sections!)
        : [],
      deliveryFee: p.deliveryFee ? String(p.deliveryFee) : '',
      estimatedMins: p.estimatedMins ? String(p.estimatedMins) : '',
      kind: productKindOf(p as { entityType?: string | null }),
      preorderDays: String(readPreorder((p as { metadata?: unknown }).metadata)?.days || ''),
      preorderFrom: readPreorder((p as { metadata?: unknown }).metadata)?.from || '',
      digital: null,
      maxDownloads: '5',
    });
    setEditingId(p._id); setModalTab('info'); setShowModal(true);
    // Дижитал бараа бол одоо байгаа файлын мэдээллийг ачаална
    if (productKindOf(p as { entityType?: string | null }) === 'DIGITAL') {
      const token = localStorage.getItem('token');
      fetch(`/api/digital/upload?productId=${p._id}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
        .then((r) => r.json())
        .then((b) => {
          const d = b?.data;
          if (d?.fileUrl) setForm((f) => ({ ...f, digital: { url: d.fileUrl, type: d.fileType, size: d.fileSize, name: decodeURIComponent(String(d.fileUrl).split('/').pop() || 'Файл') }, maxDownloads: String(d.maxDownloads || 5) }));
        })
        .catch(() => {});
    }
  }

  async function handleSave() {
    if (!form.name || !form.price) { toast.show('Нэр, үнэ заавал', 'warn'); return; }
    // Ангилалгүй бараа ангиллаар хайхад, нүүрний ангилалд огт гарахгүй
    if (!form.category || form.category === 'other') {
      toast.show('Ангилал сонгоно уу — худалдан авагч ангиллаар хайж олно', 'warn');
      setModalTab('info');
      return;
    }
    if (form.kind === 'PRE_ORDER' && !(Number(form.preorderDays) >= 1)) {
      toast.show('Захиалгаар ирэх хугацааг (хоног) оруулна уу', 'warn'); setModalTab('price'); return;
    }
    if (form.kind === 'DIGITAL' && !form.digital) {
      toast.show('Зарах файлаа оруулна уу', 'warn'); setModalTab('price'); return;
    }
    if (!editingId && form.kind === 'STORE' && !(Number(form.stock) > 0)) {
      toast.show('Бэлэн барааны нөөцийг (ширхэг) оруулна уу — нөөцгүй бараа худалдаалагдахгүй', 'warn'); setModalTab('price'); return;
    }
    setSaving(true);
    const listPrice = Number(form.price) || 0;
    const rawSale = form.salePrice === '' || form.salePrice == null ? null : Number(form.salePrice);
    // salePrice 0 or >= list = no discount (store as null so cart never treats 0 as “free”)
    const salePrice =
      rawSale != null && Number.isFinite(rawSale) && rawSale > 0 && rawSale < listPrice
        ? rawSale
        : null;
    const data: Partial<Product> = {
      name: form.name, description: form.description, price: listPrice,
      salePrice: salePrice ?? undefined,
      category: form.category, stock: form.kind === 'STORE' ? Number(form.stock) : (null as unknown as number),
      emoji: form.emoji, images: form.images.length ? form.images : undefined,
      // Борлуулагчийн комисс — шимтгэл яг энэ хувиар бодогдоно
      allowAffiliate: form.allowAffiliate,
      affiliateCommission: Math.min(50, Math.max(0, Number(form.commission) || 0)),
      deliveryFee: form.deliveryFee === '' ? 0 : Number(form.deliveryFee),
      estimatedMins: form.estimatedMins === '' ? undefined : Number(form.estimatedMins),
    };
    const specs = form.specs.filter((sp) => sp.key.trim() && sp.value.trim());
    const sections = form.sections
      .map((x) => ({ title: x.title.trim().slice(0, 60), body: x.body.trim().slice(0, 3000) }))
      .filter((x) => x.title && x.body)
      .slice(0, 8);
    (data as Partial<Product> & { metadata?: unknown }).metadata = {
      specs, sections, videoUrl: form.videoUrl.trim() || null,
      preorder: form.kind === 'PRE_ORDER' ? { days: Number(form.preorderDays), from: form.preorderFrom.trim() || null } : null,
    };
    (data as Partial<Product> & { entityType?: string }).entityType = form.kind;
    try {
      let savedId = editingId;
      if (editingId) {
        const updated = await ProductsAPI.update(editingId, data);
        setProducts((prev) => prev.map((p) => (p._id === editingId ? { ...p, ...updated } : p)));
      } else {
        const created = await ProductsAPI.create(data);
        savedId = created?._id || (created as { id?: string })?.id || null;
        setProducts((prev) => [created, ...prev]);
      }
      // Дижитал файлыг бараатай холбоно (татах эрх зөвхөн төлбөр баталгаажсаны дараа)
      if (form.kind === 'DIGITAL' && form.digital && savedId) {
        const token = localStorage.getItem('token');
        const res = await fetch('/api/digital/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
          body: JSON.stringify({ productId: savedId, fileUrl: form.digital.url, fileType: form.digital.type, fileSize: form.digital.size, maxDownloads: Math.min(50, Math.max(1, Number(form.maxDownloads) || 5)) }),
        });
        if (!res.ok) throw new Error((await res.json().catch(() => null))?.error || 'Файлыг бараатай холбож чадсангүй');
      }
      toast.show(editingId ? 'Шинэчлэгдлээ' : 'Нэмэгдлээ', 'ok');
      setShowModal(false);
    } catch (err) {
      // Өмнө нь алдааг нууж "Нэмэгдлээ" гэж хуурамч бараа харуулдаг байсан — хадгалагдаагүй бараа
      // дэлгэц дээр л харагдаж, хуудас сэргээхэд алга болдог байв.
      const message = (err as { message?: string })?.message || 'Хадгалж чадсангүй';
      toast.show(message, 'error');
    } finally { setSaving(false); }
  }

  async function handleDelete(id: string) {
    if (!await confirmDialog('Устгах уу?')) return;
    try {
      await ProductsAPI.delete(id);
    } catch (err) {
      toast.show((err as { message?: string })?.message || 'Устгаж чадсангүй', 'error');
      return;
    }
    setProducts((prev) => prev.filter((p) => p._id !== id));
    toast.show('Устгагдлаа', 'ok');
  }

  const addImageUrl = () => {
    const url = prompt('Зургийн URL оруулна уу:');
    if (url) setForm((prev) => ({ ...prev, images: [...prev.images, url] }));
  };

  const removeImage = (idx: number) => setForm((prev) => ({ ...prev, images: prev.images.filter((_, i) => i !== idx) }));
  async function generateDescription() {
    if (!form.name.trim()) { toast.show('Эхлээд барааны нэрээ бичнэ үү', 'warn'); setModalTab('info'); return; }
    setAiWriting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/ai/product-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          name: form.name, category: form.category, price: Number(form.salePrice) || Number(form.price) || 0,
          notes: form.description, imageUrls: form.images.slice(0, 3),
          existingSections: form.sections.map((x) => x.title.trim()).filter(Boolean),
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !j?.description) throw new Error(j?.error || 'AI тайлбар бичиж чадсангүй');
      const aiSpecs: { key: string; value: string }[] = Array.isArray(j.specs) ? j.specs : [];
      const aiSections: { title: string; body: string }[] = Array.isArray(j.sections) ? j.sections : [];
      setForm((prev) => {
        // Эзний оруулсныг дарж бичихгүй — байхгүй үзүүлэлт, хэсгийг л нэмнэ
        const haveKeys = new Set(prev.specs.filter((x) => x.key.trim()).map((x) => x.key.trim().toLowerCase()));
        const haveTitles = new Set(prev.sections.map((x) => x.title.trim().toLowerCase()));
        return {
          ...prev,
          description: j.description,
          specs: [...prev.specs.filter((x) => x.key.trim() || x.value.trim()), ...aiSpecs.filter((x) => !haveKeys.has(x.key.toLowerCase()))].slice(0, 20),
          sections: [...prev.sections, ...aiSections.filter((x) => !haveTitles.has(x.title.toLowerCase()))].slice(0, 8),
        };
      });
      const extra = [aiSpecs.length ? `${aiSpecs.length} үзүүлэлт` : '', aiSections.length ? `${aiSections.length} нэмэлт хэсэг` : ''].filter(Boolean).join(', ');
      toast.show(`AI бөглөлөө${extra ? ` (тайлбар, ${extra})` : ''} — шалгаад засаарай`, 'ok');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
    } finally { setAiWriting(false); }
  }

  const addSpec = () => setForm((prev) => ({ ...prev, specs: [...prev.specs, { key: '', value: '' }] }));
  const updateSpec = (idx: number, field: 'key' | 'value', val: string) => setForm((prev) => ({ ...prev, specs: prev.specs.map((s, i) => i === idx ? { ...s, [field]: val } : s) }));
  const removeSpec = (idx: number) => setForm((prev) => ({ ...prev, specs: prev.specs.filter((_, i) => i !== idx) }));
  const addSection = (title = '') => setForm((prev) => ({ ...prev, sections: [...prev.sections, { title, body: '' }] }));
  const updateSection = (idx: number, field: 'title' | 'body', val: string) => setForm((prev) => ({ ...prev, sections: prev.sections.map((x, i) => i === idx ? { ...x, [field]: val } : x) }));
  const removeSection = (idx: number) => setForm((prev) => ({ ...prev, sections: prev.sections.filter((_, i) => i !== idx) }));

  return (
    <DashboardPage className="space-y-5 sm:space-y-6">
      <DashboardHeader
        badge="Дэлгүүр"
        title="Бүтээгдэхүүн"
        subtitle={`${products.length} бараа · нөөц, үнэ, ангилал`}
        actions={
          <>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none bg-[#E8242C] px-4 text-sm font-bold text-white hover:bg-[#C41E25]"
            >
              <Plus className="h-4 w-4" /> Бараа нэмэх
            </button>
            <DashboardSecondaryButton href="/dashboard/store">Самбар</DashboardSecondaryButton>
          </>
        }
      />

      <DashboardStatGrid
        cols={3}
        items={[
          { icon: Package, label: 'Нийт бараа', value: stats.total, tone: 'info' },
          { icon: AlertTriangle, label: 'Үлдэгдэл бага', value: stats.lowStock, tone: 'warning' },
          { icon: Wallet, label: 'Нийт үнэ (нөөц)', value: formatPrice(stats.totalValue), tone: 'success' },
        ]}
      />

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--esl-text-muted)]" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Бараа хайх..."
          className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] py-2.5 pl-10 pr-4 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] focus:ring-2 focus:ring-[#E8242C]/20"
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-56 animate-pulse rounded-xl bg-[var(--esl-bg-section)]" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <DashboardEmpty
          icon={Package}
          title="Бараа байхгүй"
          description="Эхний бараагаа нэмж каталогоо бүрдүүлээрэй."
          action={
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl border-none bg-[#E8242C] px-4 text-sm font-bold text-white"
            >
              <Plus className="h-4 w-4" /> Бараа нэмэх
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((p) => (
            <div key={p._id} className="bg-[var(--esl-bg-card)] rounded-xl border border-[var(--esl-border)] overflow-hidden hover:shadow-md transition group">
              <div className="h-32 bg-[var(--esl-bg-section)] flex items-center justify-center relative">
                {p.images?.[0] ? <img loading="lazy" src={p.images[0]} alt="" className="w-full h-full object-cover" /> : <span className="text-4xl">{p.emoji || '📦'}</span>}
                <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition">
                  <button onClick={() => openEdit(p)} className="w-7 h-7 rounded-lg bg-[var(--esl-bg-card)] shadow border border-[var(--esl-border)] flex items-center justify-center cursor-pointer text-[var(--esl-text-muted)] hover:text-[#C41E25]"><Edit3 className="w-3.5 h-3.5" /></button>
                  <button onClick={() => handleDelete(p._id)} className="w-7 h-7 rounded-lg bg-[var(--esl-bg-card)] shadow border border-[var(--esl-border)] flex items-center justify-center cursor-pointer text-[var(--esl-text-muted)] hover:text-red-500"><Trash2 className="w-3.5 h-3.5" /></button>
                </div>
                {p.salePrice && p.salePrice < p.price && <span className="absolute top-2 left-2 bg-red-500 text-white text-[10px] font-bold px-2 py-0.5 rounded">SALE</span>}
              </div>
              <div className="p-3">
                <button type="button" onClick={() => setTryonFor(p)} className="mb-2 w-full h-8 rounded-lg border border-[var(--esl-border)] bg-transparent text-xs font-bold text-[var(--esl-text-primary)] cursor-pointer hover:border-[#E8242C] hover:text-[#E8242C]">3D шоурум · өмсөж үзэх</button>
                <h3 className="text-sm font-bold text-[var(--esl-text-primary)] truncate">{p.name}</h3>
                {(p as Product & { adminBlocked?: boolean; adminBlockReason?: string | null }).adminBlocked && (
                  <p className="m-0 mt-0.5 text-[11px] font-semibold text-red-600">Админ хориглосон: {(p as Product & { adminBlockReason?: string | null }).adminBlockReason || 'журам зөрчсөн'}</p>
                )}
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-base font-extrabold text-[#E8242C]">{formatPrice(p.salePrice || p.price)}</span>
                  {p.salePrice && <span className="text-xs text-[var(--esl-text-muted)] line-through">{formatPrice(p.price)}</span>}
                </div>
                <div className="flex items-center justify-between mt-2 text-xs text-[var(--esl-text-muted)]">
                  <span>Үлдэгдэл: {p.stock || 0}</span>
                  {p.images && p.images.length > 1 && <span>{p.images.length} зураг</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ═══ MODAL — 5 Tab Product Form ═══ */}
      {showModal && (
        <>
          <div className="fixed inset-0 bg-black/40 z-[998]" onClick={() => setShowModal(false)} />
          <div className="fixed inset-4 md:inset-auto md:top-1/2 md:left-1/2 md:-translate-x-1/2 md:-translate-y-1/2 md:w-full md:max-w-2xl bg-[var(--esl-bg-card)] rounded-2xl z-[999] flex flex-col max-h-[90vh] shadow-xl overflow-hidden">
            {/* Modal header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--esl-border)] shrink-0">
              <h3 className="text-lg font-bold text-[var(--esl-text-primary)]">{editingId ? 'Бараа засах' : 'Шинэ бараа'}</h3>
              <button onClick={() => setShowModal(false)} className="w-8 h-8 rounded-lg hover:bg-[var(--esl-bg-section)] flex items-center justify-center cursor-pointer border-none bg-transparent"><X className="w-4 h-4 text-[var(--esl-text-muted)]" /></button>
            </div>

            {/* Tabs */}
            <div className="flex overflow-x-auto border-b border-[var(--esl-border)] px-4 sm:px-6 shrink-0">
              {TABS.map((t) => (
                <button key={t.key} onClick={() => setModalTab(t.key)}
                  className={cn('flex shrink-0 items-center gap-1.5 whitespace-nowrap px-3 py-2.5 text-xs font-semibold border-b-2 transition cursor-pointer bg-transparent border-none -mb-px',
                    modalTab === t.key ? 'border-b-indigo-600 text-[#E8242C]' : 'border-transparent text-[var(--esl-text-muted)] hover:text-[var(--esl-text-secondary)]')}>
                  <t.icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {/* Tab 1: Info */}
              {modalTab === 'info' && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Нэр *</label>
                    <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Бүтээгдэхүүний нэр"
                      className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                  </div>
                  <div>
                    <CategorySelector
                      entityType="STORE"
                      value={form.category}
                      onChange={(_id, slug) => setForm({ ...form, category: slug })}
                      label="Ангилал"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Үнэ (₮) *</label>
                      <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="0"
                        className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Хямдрал үнэ (₮)</label>
                      <input type="number" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} placeholder="Хоосон = хямдралгүй"
                        className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                    </div>
                  </div>
                  {form.salePrice && Number(form.salePrice) < Number(form.price) && (
                    <div className="bg-green-50 rounded-lg p-3 text-sm text-green-700">
                      -{Math.round((1 - Number(form.salePrice) / Number(form.price)) * 100)}% хямдрал · Хэмнэлт: {formatPrice(Number(form.price) - Number(form.salePrice))}
                    </div>
                  )}
                  <details>
                    <summary className="cursor-pointer text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5">Зураггүй үед харагдах дүрс: {form.emoji}</summary>
                    <div className="flex flex-wrap gap-1.5">
                      {EMOJIS.map((e) => (
                        <button key={e} onClick={() => setForm({ ...form, emoji: e })}
                          className={cn('w-9 h-9 rounded-lg text-lg flex items-center justify-center cursor-pointer border transition',
                            form.emoji === e ? 'bg-[var(--esl-brand-bg)] ring-2 ring-[#E8242C]/40 border-transparent' : 'bg-[var(--esl-bg-section)] border-[var(--esl-border)] hover:bg-[var(--esl-bg-section)]')}>
                          {e}
                        </button>
                      ))}
                    </div>
                  </details>
                </>
              )}

              {/* Tab 2: Media */}
              {modalTab === 'media' && (
                <>
                  <div>
                    <MediaUploader
                      context="product"
                      value={form.images}
                      onChange={(urls) => setForm(prev => ({ ...prev, images: urls }))}
                      maxFiles={10}
                      label={`Зурагнууд (${form.images.length}/10)`}
                    />
                  </div>

                  {/* Зураг орсны дараа: AI-аар тайлбар, үзүүлэлт, заавар бөглөх */}
                  {form.images.length > 0 && form.name.trim() && (
                    <div className="flex items-center gap-3 rounded-xl border border-[#7C3AED]/30 bg-[#7C3AED]/5 p-3">
                      <p className="m-0 flex-1 text-xs text-[var(--esl-text-secondary)]">AI зураг (савлагааны бичиг), нэрээс тайлбар, үзүүлэлт, хэрэглэх заавар зэргийг бөглөнө. Та дараа нь шалгаж засна.</p>
                      <button type="button" disabled={aiWriting}
                        onClick={async () => { await generateDescription(); setModalTab('desc'); }}
                        className="shrink-0 cursor-pointer rounded-lg border-none bg-[#7C3AED] px-3 py-2 text-xs font-bold text-white disabled:opacity-60">
                        {aiWriting ? 'Бөглөж байна…' : '✨ AI-аар бөглөх'}
                      </button>
                    </div>
                  )}

                  {/* Video */}
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Видео (заавал биш)</label>
                    <input type="url" value={form.videoUrl} onChange={(e) => setForm({ ...form, videoUrl: e.target.value })} placeholder="https://youtube.com/watch?v=..."
                      className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                  </div>
                </>
              )}

              {/* Tab 3: Description + Specs */}
              {modalTab === 'desc' && (
                <>
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] block">Тайлбар</label>
                      <button type="button" onClick={generateDescription} disabled={aiWriting}
                        className="inline-flex items-center gap-1 rounded-lg border-none bg-[#7C3AED] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60">
                        {aiWriting ? 'Бөглөж байна…' : '✨ AI-аар бөглөх'}
                      </button>
                    </div>
                    <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={6}
                      placeholder="Бүтээгдэхүүний дэлгэрэнгүй тайлбар... «AI-аар бөглөх» дарвал нэр, зураг (савлагааны бичиг), тэмдэглэлээс тайлбар, үзүүлэлт, хэрэглэх заавар зэргийг бөглөнө"
                      className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40 resize-none" />
                    <div className="text-[10px] text-[var(--esl-text-muted)] text-right">{form.description.length} тэмдэгт</div>
                  </div>

                  {/* Specs */}
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Үзүүлэлтүүд</label>
                    <div className="space-y-2">
                      {form.specs.map((spec, i) => (
                        <div key={i} className="flex gap-2">
                          <input placeholder="Нэр (жш: Жин)" value={spec.key} onChange={(e) => updateSpec(i, 'key', e.target.value)}
                            className="flex-1 px-3 py-2 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-[#E8242C]/40" />
                          <input placeholder="Утга (жш: 0.5 кг)" value={spec.value} onChange={(e) => updateSpec(i, 'value', e.target.value)}
                            className="flex-1 px-3 py-2 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-1 focus:ring-[#E8242C]/40" />
                          <button onClick={() => removeSpec(i)} className="text-red-400 hover:text-red-600 bg-transparent border-none cursor-pointer px-2">✕</button>
                        </div>
                      ))}
                      <button onClick={addSpec} className="text-sm text-[#E8242C] font-semibold bg-transparent border-none cursor-pointer hover:underline">
                        + Үзүүлэлт нэмэх
                      </button>
                    </div>
                  </div>

                  {/* Нэмэлт мэдээллийн хэсгүүд — барааны хуудсанд нээгддэг жагсаалтаар гарна */}
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-0.5 block">Нэмэлт мэдээлэл</label>
                    <p className="m-0 mb-2 text-[11px] text-[var(--esl-text-muted)]">Барааны хуудсанд тус бүр нээгддэг хэсэг болж гарна</p>
                    <div className="space-y-3">
                      {form.sections.map((sec, i) => (
                        <div key={i} className="space-y-2 rounded-xl border border-[var(--esl-border)] p-3">
                          <div className="flex gap-2">
                            <input placeholder="Гарчиг (жш: Хэрэглэх заавар)" value={sec.title} maxLength={60} onChange={(e) => updateSection(i, 'title', e.target.value)}
                              className="flex-1 px-3 py-2 border border-[var(--esl-border)] rounded-lg text-sm font-semibold focus:outline-none focus:ring-1 focus:ring-[#E8242C]/40" />
                            <button onClick={() => removeSection(i)} aria-label="Хасах" className="text-red-400 hover:text-red-600 bg-transparent border-none cursor-pointer px-2">✕</button>
                          </div>
                          <textarea placeholder="Агуулга" value={sec.body} rows={3} maxLength={3000} onChange={(e) => updateSection(i, 'body', e.target.value)}
                            className="w-full px-3 py-2 border border-[var(--esl-border)] rounded-lg text-sm resize-y focus:outline-none focus:ring-1 focus:ring-[#E8242C]/40" />
                        </div>
                      ))}
                      {form.sections.length < 8 && (
                        <div className="flex flex-wrap gap-2">
                          {['Хэрэглэх заавар', 'Найрлага', 'Хадгалах нөхцөл', 'Анхааруулга', 'Баталгаа'].filter((t) => !form.sections.some((x) => x.title === t)).map((t) => (
                            <button key={t} type="button" onClick={() => addSection(t)}
                              className="rounded-full border border-[var(--esl-border)] bg-transparent px-3 py-1 text-xs font-semibold text-[var(--esl-text-secondary)] cursor-pointer hover:border-[#E8242C]/50">
                              + {t}
                            </button>
                          ))}
                          <button type="button" onClick={() => addSection()} className="rounded-full border border-dashed border-[var(--esl-border)] bg-transparent px-3 py-1 text-xs font-semibold text-[#E8242C] cursor-pointer">
                            + Өөр хэсэг
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </>
              )}

              {/* Tab 4: Price & Stock */}
              {modalTab === 'price' && (
                <>
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Барааны төрөл</label>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        { k: 'STORE', t: 'Бэлэн бараа', d: 'Нөөцөөс хүргэнэ' },
                        { k: 'PRE_ORDER', t: 'Захиалгаар', d: 'Ирэх хугацаатай' },
                        { k: 'DIGITAL', t: 'Дижитал файл', d: 'Татаж авна' },
                      ] as const).map((o) => (
                        <button key={o.k} type="button" onClick={() => setForm({ ...form, kind: o.k })}
                          className={`cursor-pointer rounded-lg border px-2 py-2 text-left text-xs ${form.kind === o.k ? 'border-[#E8242C] bg-[#E8242C]/8 font-bold text-[var(--esl-text-primary)]' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)]'}`}>
                          {o.t}<span className="block font-normal text-[10px] text-[var(--esl-text-muted)]">{o.d}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                  {form.kind === 'STORE' && (
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Нөөц (ширхэг)</label>
                      <input type="number" min={0} value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })}
                        className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                      <p className="m-0 mt-1 text-[11px] text-[var(--esl-text-muted)]">Захиалга төлөгдөх бүрт автоматаар хасагдана. 0 бол &quot;Дууссан&quot;.</p>
                    </div>
                  )}
                  {form.kind === 'PRE_ORDER' && (
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Ирэх хугацаа (хоног)</label>
                        <input type="number" min={1} max={180} value={form.preorderDays} onChange={(e) => setForm({ ...form, preorderDays: e.target.value })} placeholder="14"
                          className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Хаанаас</label>
                        <input value={form.preorderFrom} onChange={(e) => setForm({ ...form, preorderFrom: e.target.value })} placeholder="Солонгос"
                          className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                      </div>
                      <p className="col-span-2 m-0 text-[11px] leading-relaxed text-[var(--esl-text-muted)]">
                        Худалдан авагч бүтэн үнээр төлнө, мөнгө бараа хүргэгдэх хүртэл дундын дансанд хадгалагдана. Ирэх хугацаа + хүргэлтийн хоногоос хэтэрвэл худалдан авагч цуцалж буцаалт авна.
                      </p>
                    </div>
                  )}
                  {form.kind === 'DIGITAL' && (
                    <div className="space-y-2">
                      <DigitalFileInput value={form.digital} onChange={(digital) => setForm({ ...form, digital })} />
                      <div className="flex items-center gap-2 text-xs text-[var(--esl-text-secondary)]">
                        Нэг худалдан авагч
                        <input type="number" min={1} max={50} value={form.maxDownloads} onChange={(e) => setForm({ ...form, maxDownloads: e.target.value })}
                          className="w-16 px-2 py-1.5 border border-[var(--esl-border)] rounded-lg text-sm" />
                        удаа татах боломжтой
                      </div>
                    </div>
                  )}
                  {/* Борлуулагчид нээх — шимтгэл зөвхөн энд тохируулсан хувиар бодогдоно */}
                  <div className="rounded-xl border border-[var(--esl-border)] p-4 space-y-3">
                    <label className="flex items-start gap-3 cursor-pointer">
                      <input type="checkbox" checked={form.allowAffiliate} onChange={(e) => setForm({ ...form, allowAffiliate: e.target.checked })}
                        className="mt-0.5 w-4 h-4 accent-[#E8242C]" />
                      <span>
                        <span className="block text-sm font-bold text-[var(--esl-text-primary)]">Борлуулагчид нээх</span>
                        <span className="block text-xs text-[var(--esl-text-muted)] mt-0.5">Борлуулагчид энэ барааг хуваалцаж, зарсан тохиолдолд л доорх комиссыг авна.</span>
                      </span>
                    </label>
                    {form.allowAffiliate && (
                      <div className="flex items-center gap-3">
                        <div className="relative w-28">
                          <input type="number" value={form.commission} min="1" max="50"
                            onChange={(e) => setForm({ ...form, commission: e.target.value })}
                            className="w-full pl-3 pr-7 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-[var(--esl-text-muted)]">%</span>
                        </div>
                        <p className="m-0 text-xs text-[var(--esl-text-secondary)]">
                          {(() => {
                            const base = Number(form.salePrice) > 0 && Number(form.salePrice) < Number(form.price) ? Number(form.salePrice) : Number(form.price);
                            const pct = Math.min(50, Math.max(0, Number(form.commission) || 0));
                            return base > 0 ? `Нэг ширхэг зарагдахад борлуулагч ${formatPrice(Math.round(base * pct / 100))} авна` : 'Үнээ оруулахад комиссын дүн харагдана';
                          })()}
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Tab 5: Settings */}
              {modalTab === 'settings' && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Хүргэлтийн төлбөр (₮)</label>
                      <input type="number" value={form.deliveryFee} onChange={(e) => setForm({ ...form, deliveryFee: e.target.value })} placeholder="0 = үнэгүй"
                        className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-secondary)] mb-1.5 block">Хүргэлтийн хугацаа (мин)</label>
                      <input type="number" value={form.estimatedMins} onChange={(e) => setForm({ ...form, estimatedMins: e.target.value })} placeholder="30"
                        className="w-full px-3 py-2.5 border border-[var(--esl-border)] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#E8242C]/40" />
                    </div>
                  </div>
                  <div className="bg-[var(--esl-brand-bg)] rounded-xl p-4">
                    <h4 className="text-xs font-bold text-[#E8242C] mb-2">Модификатор & Нэмэлт</h4>
                    <p className="text-xs text-[#E8242C]">Бараа хадгалсны дараа Modifier бүлэг, Add-on нэмж болно. Бараагаа засах товч дарж нэмнэ үү.</p>
                  </div>
                </>
              )}
            </div>

            {/* Footer */}
            <div className="flex items-center justify-between px-6 py-4 border-t border-[var(--esl-border)] shrink-0">
              <div className="text-[10px] text-[var(--esl-text-muted)]">{modalTab === 'info' ? '1/5' : modalTab === 'media' ? '2/5' : modalTab === 'desc' ? '3/5' : modalTab === 'price' ? '4/5' : '5/5'}</div>
              <div className="flex gap-2">
                <button onClick={() => setShowModal(false)} className="px-4 py-2.5 text-sm font-semibold text-[var(--esl-text-primary)] bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-lg hover:bg-[var(--esl-bg-section)] cursor-pointer transition">Болих</button>
                {modalTab !== 'settings' && (
                  <button type="button" onClick={() => { const i = TABS.findIndex((t) => t.key === modalTab); setModalTab(TABS[Math.min(i + 1, TABS.length - 1)].key); }}
                    className="px-4 py-2.5 text-sm font-semibold text-[var(--esl-text-primary)] bg-[var(--esl-bg-section)] border border-[var(--esl-border)] rounded-lg cursor-pointer transition">
                    Дараах →
                  </button>
                )}
                <button onClick={handleSave} disabled={saving || !form.name || !form.price}
                  className={cn('px-5 py-2.5 text-sm font-semibold text-white rounded-lg border-none cursor-pointer transition',
                    !form.name || !form.price ? 'bg-gray-300 cursor-not-allowed' : 'bg-[#E8242C] hover:bg-[#C41E25]')}>
                  {saving ? 'Хадгалж байна...' : editingId ? 'Хадгалах' : 'Нэмэх'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
      {tryonFor && (
        <TryOnEditor
          product={tryonFor}
          onClose={() => setTryonFor(null)}
          onSaved={(msg) => toast.show(msg, 'ok')}
        />
      )}
    </DashboardPage>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, FileText, Loader2, Pencil, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { confirmDialog } from '@/lib/confirm-dialog';
import { DashboardPage, DashboardHeader } from '@/components/dashboard/DashboardShell';
import ImageUpload from '@/components/shared/ImageUpload';
import SafeImage from '@/components/ui/SafeImage';

type Post = {
  id: string;
  title: string;
  excerpt: string | null;
  coverImage: string | null;
  content: string;
  productIds: string[];
  published: boolean;
  publishedAt: string | null;
  views: number;
  updatedAt: string;
};
type MiniProduct = { id: string; name: string; image: string | null };
type Form = { title: string; excerpt: string; coverImage: string; content: string; productIds: string[]; published: boolean };

const EMPTY: Form = { title: '', excerpt: '', coverImage: '', content: '', productIds: [], published: false };

function headers(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

function dateLabel(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Дэлгүүрийн нийтлэл (блог). Нийтэлсэн нийтлэл дэлгүүрийн вэбсайтын "Нийтлэл" хэсэгт, нүүрэнд гарна.
 * Өмнө нь энд зохиомол жишээ нийтлэлүүд харагдаж, юу ч хадгалагддаггүй байв.
 */
export default function ShopBlogPage() {
  const toast = useToast();
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [products, setProducts] = useState<MiniProduct[]>([]);
  const [slug, setSlug] = useState('');
  const [editing, setEditing] = useState<string | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [aiTopic, setAiTopic] = useState('');
  const [aiBusy, setAiBusy] = useState(false);

  const load = useCallback(async () => {
    const r = await fetch('/api/store/posts', { headers: headers() });
    const d = await r.json().catch(() => ({}));
    setPosts(Array.isArray(d.data) ? d.data : []);
  }, []);

  useEffect(() => {
    void load();
    fetch('/api/store/products', { headers: headers() })
      .then((r) => r.json())
      .then((d) => {
        const list = (d.data?.products || d.products || []) as { id?: string; _id?: string; name: string; images?: string[] }[];
        setProducts(list.map((p) => ({ id: p.id || p._id || '', name: p.name, image: p.images?.[0] || null })).filter((p) => p.id));
      })
      .catch(() => {});
    fetch('/api/store/storefront', { headers: headers() })
      .then((r) => r.json())
      .then((d) => setSlug(d.slug || ''))
      .catch(() => {});
  }, [load]);

  const openNew = () => { setForm(EMPTY); setAiTopic(''); setEditing('new'); };
  const openEdit = (p: Post) => {
    setForm({ title: p.title, excerpt: p.excerpt || '', coverImage: p.coverImage || '', content: p.content, productIds: p.productIds || [], published: p.published });
    setAiTopic('');
    setEditing(p.id);
  };

  async function save(publish?: boolean) {
    const payload = { ...form, published: publish ?? form.published };
    if (!payload.title.trim() || !payload.content.trim()) { toast.show('Гарчиг, агуулга оруулна уу', 'warn'); return; }
    setSaving(true);
    try {
      const isNew = editing === 'new';
      const r = await fetch(isNew ? '/api/store/posts' : `/api/store/posts/${editing}`, {
        method: isNew ? 'POST' : 'PUT', headers: headers(), body: JSON.stringify(payload),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Хадгалж чадсангүй');
      toast.show(payload.published ? 'Нийтлэгдлээ' : 'Ноорог хадгалагдлаа', 'ok');
      setEditing(null);
      await load();
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Хадгалж чадсангүй', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function remove(p: Post) {
    if (!(await confirmDialog(`"${p.title}" нийтлэлийг бүр мөсөн устгах уу?`, { okText: 'Устгах', danger: true }))) return;
    const r = await fetch(`/api/store/posts/${p.id}`, { method: 'DELETE', headers: headers() });
    if (r.ok) { toast.show('Устгагдлаа', 'ok'); await load(); } else toast.show('Устгаж чадсангүй', 'error');
  }

  async function aiDraft() {
    if (!aiTopic.trim() && form.productIds.length === 0) { toast.show('Сэдэв бичих эсвэл бараа сонгоно уу', 'warn'); return; }
    setAiBusy(true);
    try {
      const r = await fetch('/api/ai/shop-post', { method: 'POST', headers: headers(), body: JSON.stringify({ topic: aiTopic, productIds: form.productIds }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.draft) throw new Error(d.error || 'AI ноорог бичиж чадсангүй');
      setForm((f) => ({ ...f, title: d.draft.title, excerpt: d.draft.excerpt || '', content: d.draft.content }));
      toast.show('Ноорог бэлэн — уншиж засаад нийтлээрэй', 'ok');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'AI алдаа', 'error');
    } finally {
      setAiBusy(false);
    }
  }

  const toggleProduct = (id: string) => setForm((f) => ({
    ...f,
    productIds: f.productIds.includes(id) ? f.productIds.filter((x) => x !== id) : [...f.productIds, id].slice(0, 6),
  }));

  const stats = useMemo(() => ({
    published: posts?.filter((p) => p.published).length || 0,
    drafts: posts?.filter((p) => !p.published).length || 0,
    views: posts?.reduce((n, p) => n + (p.views || 0), 0) || 0,
  }), [posts]);

  const siteBlog = slug ? `/s/${slug}/blog` : null;
  const input = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3.5 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]';

  return (
    <DashboardPage>
      <DashboardHeader
        badge="Дэлгүүрийн тохиргоо"
        title="Нийтлэл"
        subtitle="Мэдээ, зөвлөгөө, шинэ барааны танилцуулга — таны сайтын «Нийтлэл» хэсэгт гарна, Google-ээс хандалт авчирна."
        actions={
          <button type="button" onClick={openNew} className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border-0 bg-[#E8242C] px-4 py-2.5 text-sm font-bold text-white">
            <Plus className="h-4 w-4" /> Шинэ нийтлэл
          </button>
        }
      />

      <div className="mb-5 grid grid-cols-3 gap-3">
        {[
          { label: 'Нийтэлсэн', value: stats.published },
          { label: 'Ноорог', value: stats.drafts },
          { label: 'Нийт уншсан', value: stats.views },
        ].map((s) => (
          <div key={s.label} className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
            <p className="m-0 text-xs text-[var(--esl-text-muted)]">{s.label}</p>
            <p className="m-0 mt-1 text-2xl font-black text-[var(--esl-text-primary)]">{s.value}</p>
          </div>
        ))}
      </div>

      {posts === null ? (
        <div className="flex h-40 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : posts.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--esl-border)] px-6 py-14 text-center">
          <FileText className="mx-auto mb-3 h-10 w-10 text-[var(--esl-text-muted)]" />
          <p className="m-0 text-base font-bold text-[var(--esl-text-primary)]">Анхны нийтлэлээ бичээрэй</p>
          <p className="mx-auto mt-1 max-w-md text-sm text-[var(--esl-text-muted)]">Жишээ: «Өвлийн арьс арчилгааны 5 зөвлөгөө», «Шинэ бараа ирлээ». AI-аар ноорог бичүүлж болно.</p>
          <button type="button" onClick={openNew} className="mt-4 cursor-pointer rounded-xl border-0 bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white">Нийтлэл бичих</button>
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3 sm:p-4">
              <div className="h-16 w-20 shrink-0 overflow-hidden rounded-xl bg-[var(--esl-bg-section)]">
                {p.coverImage ? <SafeImage src={p.coverImage} alt="" className="h-full w-full object-cover" /> : <FileText className="m-auto mt-5 h-6 w-6 text-[var(--esl-text-muted)]" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="m-0 truncate text-sm font-bold text-[var(--esl-text-primary)]">{p.title}</p>
                <p className="m-0 mt-1 flex flex-wrap items-center gap-2 text-xs text-[var(--esl-text-muted)]">
                  <span className={`rounded-full px-2 py-0.5 font-bold ${p.published ? 'bg-emerald-500/15 text-emerald-600' : 'bg-amber-500/15 text-amber-600'}`}>{p.published ? 'Нийтэлсэн' : 'Ноорог'}</span>
                  {p.published && <span>{dateLabel(p.publishedAt)}</span>}
                  <span>{p.views} уншсан</span>
                </p>
              </div>
              {p.published && siteBlog && (
                <a href={`${siteBlog}/${p.id}`} target="_blank" rel="noopener noreferrer" aria-label="Сайт дээр харах" className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--esl-text-secondary)] hover:bg-[var(--esl-bg-section)]"><ExternalLink className="h-4 w-4" /></a>
              )}
              <button type="button" onClick={() => openEdit(p)} aria-label="Засах" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[var(--esl-text-secondary)] hover:bg-[var(--esl-bg-section)]"><Pencil className="h-4 w-4" /></button>
              <button type="button" onClick={() => void remove(p)} aria-label="Устгах" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-red-500 hover:bg-red-500/10"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-[10050] flex items-end justify-center bg-black/50 sm:items-center sm:p-4" onClick={() => !saving && setEditing(null)}>
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--esl-bg-card)] p-5 sm:rounded-3xl sm:p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="m-0 text-lg font-black text-[var(--esl-text-primary)]">{editing === 'new' ? 'Шинэ нийтлэл' : 'Нийтлэл засах'}</h2>
              <button type="button" onClick={() => setEditing(null)} aria-label="Хаах" className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent text-[var(--esl-text-secondary)]"><X className="h-5 w-5" /></button>
            </div>

            <div className="space-y-4">
              {/* AI ноорог */}
              <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-3.5">
                <p className="m-0 mb-2 flex items-center gap-1.5 text-xs font-bold text-[var(--esl-text-secondary)]"><Sparkles className="h-3.5 w-3.5 text-[#E8242C]" /> AI-аар ноорог бичүүлэх</p>
                <div className="flex gap-2">
                  <input value={aiTopic} onChange={(e) => setAiTopic(e.target.value)} maxLength={200} placeholder="Сэдэв (жш: Өвөл арьсаа хэрхэн арчлах вэ)" className={input} />
                  <button type="button" onClick={() => void aiDraft()} disabled={aiBusy}
                    className="shrink-0 cursor-pointer rounded-xl border-0 bg-[#E8242C] px-4 text-sm font-bold text-white disabled:opacity-60">
                    {aiBusy ? 'Бичиж байна…' : 'Бичүүлэх'}
                  </button>
                </div>
                <p className="m-0 mt-1.5 text-[11px] text-[var(--esl-text-muted)]">Доороос бараа сонговол тэдгээрийн тухай бичнэ. Гарсан текстийг заавал уншиж засаарай.</p>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--esl-text-secondary)]">Гарчиг</label>
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={120} className={input} placeholder="Нийтлэлийн гарчиг" />
              </div>
              <ImageUpload label="Нүүр зураг" hint="1200×630 px — жагсаалт, Facebook-т хуваалцахад" value={form.coverImage}
                onUpload={(url) => setForm((f) => ({ ...f, coverImage: url }))} onRemove={() => setForm((f) => ({ ...f, coverImage: '' }))} />
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--esl-text-secondary)]">Товч тайлбар</label>
                <textarea value={form.excerpt} onChange={(e) => setForm({ ...form, excerpt: e.target.value })} maxLength={300} rows={2} className={`${input} resize-none`} placeholder="Жагсаалт, Google-ийн хайлтад харагдах 1–2 өгүүлбэр" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-[var(--esl-text-secondary)]">Агуулга</label>
                <textarea value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} maxLength={20000} rows={12} className={`${input} resize-y leading-relaxed`} placeholder={'Нийтлэлээ бичнэ үү.\n\n## гэж эхэлсэн мөр дэд гарчиг болно.'} />
              </div>

              {products.length > 0 && (
                <div>
                  <label className="mb-1 block text-xs font-bold text-[var(--esl-text-secondary)]">Нийтлэлд гарах бараа ({form.productIds.length}/6)</label>
                  <div className="flex max-h-48 flex-wrap gap-2 overflow-y-auto">
                    {products.map((p) => {
                      const on = form.productIds.includes(p.id);
                      return (
                        <button key={p.id} type="button" onClick={() => toggleProduct(p.id)}
                          className="flex cursor-pointer items-center gap-2 rounded-xl border bg-transparent py-1 pl-1 pr-3 text-xs font-semibold"
                          style={{ borderColor: on ? '#E8242C' : 'var(--esl-border)', color: on ? '#E8242C' : 'var(--esl-text-secondary)' }}>
                          <span className="h-7 w-7 overflow-hidden rounded-lg bg-[var(--esl-bg-section)]">{p.image && <SafeImage src={p.image} alt="" className="h-full w-full object-cover" />}</span>
                          <span className="max-w-[160px] truncate">{p.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 border-t border-[var(--esl-border)] pt-4 sm:flex-row sm:justify-end">
                <button type="button" onClick={() => void save(false)} disabled={saving}
                  className="cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-5 py-2.5 text-sm font-bold text-[var(--esl-text-primary)] disabled:opacity-60">
                  Ноорог хадгалах
                </button>
                <button type="button" onClick={() => void save(true)} disabled={saving}
                  className="cursor-pointer rounded-xl border-0 bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
                  {saving ? 'Хадгалж байна…' : form.published && editing !== 'new' ? 'Хадгалах' : 'Нийтлэх'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </DashboardPage>
  );
}

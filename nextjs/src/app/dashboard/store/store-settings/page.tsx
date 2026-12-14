'use client';

import { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import ImageUpload from '@/components/shared/ImageUpload';
import SafeImage from '@/components/ui/SafeImage';
import {
  Palette, Store, Smartphone, Search, Image as ImageIcon, Megaphone, HelpCircle, Sparkles,
  Phone, Save,
} from 'lucide-react';

interface StoreConfig {
  storeName: string;
  storeDescription: string;
  logo: string;
  banner: string;
  primaryColor: string;
  heroTitle: string;
  heroSubtitle: string;
  heroCTA: string;
  announcement: string;
  showAnnouncement: boolean;
  featuredCategories: string[];
  socialFacebook: string;
  socialInstagram: string;
  socialTiktok: string;
  phone: string;
  email: string;
  address: string;
  footerText: string;
  metaTitle: string;
  metaDescription: string;
  siteTheme: 'light' | 'brand';
  heroMode: 'auto' | 'products' | 'cover';
  policyDelivery: string;
  policyPayment: string;
  policyService: string;
  faqs: { q: string; a: string }[];
}

type ServerConfig = Record<string, unknown> & {
  socialLinks?: Record<string, string>;
  contactInfo?: Record<string, string>;
};

function authHeaders(): Record<string, string> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');

const DEFAULT_CONFIG: StoreConfig = {
  storeName: '',
  storeDescription: '',
  logo: '',
  banner: '',
  primaryColor: '#CC0000',
  heroTitle: '',
  heroSubtitle: '',
  heroCTA: '',
  announcement: '',
  showAnnouncement: false,
  featuredCategories: ['fashion', 'electronics', 'beauty'],
  socialFacebook: '',
  socialInstagram: '',
  socialTiktok: '',
  phone: '',
  email: '',
  address: '',
  footerText: '',
  metaTitle: '',
  metaDescription: '',
  siteTheme: 'light',
  heroMode: 'auto',
  policyDelivery: '',
  policyPayment: '',
  policyService: '',
  faqs: [],
};


const COLOR_PRESETS = ['#CC0000', '#6366F1', '#059669', '#D97706', '#EC4899', '#0891B2', '#7C3AED', '#0F172A'];

export default function StoreSettingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [config, setConfig] = useState<StoreConfig>(DEFAULT_CONFIG);
  const [activeTab, setActiveTab] = useState<'general' | 'storefront' | 'terms' | 'social' | 'seo'>('storefront');

  const [slug, setSlug] = useState('');
  const [saving, setSaving] = useState(false);
  // Сервероос уншиж дуусахаас өмнө хадгалбал хоосон утгаар дарж бичихээс сэргийлнэ
  const [loaded, setLoaded] = useState(false);

  // Тохиргоог серверээс уншина — өмнө нь зөвхөн энэ хөтчийн localStorage-д хадгалагдаж,
  // дэлгүүрийн хуудас, дэлгүүрүүдийн жагсаалт, апп-д огт харагддаггүй байв.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/store/storefront', { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { config?: ServerConfig | null; slug?: string; shop?: { name?: string; logo?: string | null; phone?: string | null; address?: string | null } } | null) => {
        if (cancelled || !d) return;
        const c = (d.config || {}) as ServerConfig;
        const social = c.socialLinks || {};
        const contact = c.contactInfo || {};
        setSlug(d.slug || '');
        setConfig({
          ...DEFAULT_CONFIG,
          storeName: str(c.storeName) || d.shop?.name || user?.store?.name || '',
          storeDescription: str(c.description),
          logo: str(c.logoUrl) || d.shop?.logo || '',
          banner: str(c.coverImage) || str(c.banner),
          primaryColor: str(c.primaryColor) || DEFAULT_CONFIG.primaryColor,
          heroTitle: str(c.heroTitle),
          heroSubtitle: str(c.heroSubtitle),
          heroCTA: str(c.ctaText),
          announcement: str(c.announcement),
          showAnnouncement: c.showAnnouncement === true,
          featuredCategories: Array.isArray(c.featuredCategories) ? (c.featuredCategories as string[]) : DEFAULT_CONFIG.featuredCategories,
          socialFacebook: social.facebook || '',
          socialInstagram: social.instagram || '',
          socialTiktok: social.tiktok || '',
          phone: contact.phone || d.shop?.phone || '',
          email: contact.email || '',
          address: contact.address || d.shop?.address || '',
          footerText: str(c.footerText),
          metaTitle: str(c.metaTitle),
          metaDescription: str(c.metaDescription),
          siteTheme: c.siteTheme === 'brand' ? 'brand' : 'light',
          heroMode: c.heroMode === 'products' || c.heroMode === 'cover' ? c.heroMode : 'auto',
          policyDelivery: str((c.policies as Record<string, unknown> | undefined)?.delivery),
          policyPayment: str((c.policies as Record<string, unknown> | undefined)?.payment),
          policyService: str((c.policies as Record<string, unknown> | undefined)?.service),
          faqs: Array.isArray(c.faqs) ? (c.faqs as { q?: unknown; a?: unknown }[]).map((f) => ({ q: str(f?.q), a: str(f?.a) })) : [],
        });
        setLoaded(true);
      })
      .catch(() => { /* сүлжээний алдаа — анхны утгаар үлдэнэ */ });
    return () => { cancelled = true; };
  }, [user]);

  const save = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/store/storefront', {
        method: 'PUT',
        headers: authHeaders(),
        body: JSON.stringify({
          config: {
            storeName: config.storeName,
            description: config.storeDescription,
            logoUrl: config.logo || null,
            coverImage: config.banner || null,
            primaryColor: config.primaryColor,
            heroTitle: config.heroTitle,
            heroSubtitle: config.heroSubtitle,
            ctaText: config.heroCTA,
            announcement: config.announcement,
            showAnnouncement: config.showAnnouncement,
            socialLinks: { facebook: config.socialFacebook, instagram: config.socialInstagram, tiktok: config.socialTiktok },
            contactInfo: { phone: config.phone, email: config.email, address: config.address },
            footerText: config.footerText,
            metaTitle: config.metaTitle,
            metaDescription: config.metaDescription,
            siteTheme: config.siteTheme,
            heroMode: config.heroMode === 'auto' ? null : config.heroMode,
            policies: { delivery: config.policyDelivery.trim(), payment: config.policyPayment.trim(), service: config.policyService.trim() },
            faqs: config.faqs.map((f) => ({ q: f.q.trim(), a: f.a.trim() })).filter((f) => f.q && f.a).slice(0, 12),
          },
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || 'Хадгалахад алдаа гарлаа');
      toast.show('✅ Тохиргоо хадгалагдлаа');
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Хадгалахад алдаа гарлаа', 'error');
    } finally {
      setSaving(false);
    }
  };

  const update = <K extends keyof StoreConfig>(key: K, value: StoreConfig[K]) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
  };

  // ── AI-аар сайтын дизайн санал болгох ──
  type Suggestion = { heroTitle: string; heroSubtitle: string; description: string; announcement: string; ctaText: string; primaryColor: string | null; faqs: { q: string; a: string }[] };
  const [aiBrief, setAiBrief] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiSug, setAiSug] = useState<Suggestion | null>(null);
  const [aiPick, setAiPick] = useState<Record<string, boolean>>({});
  const runAiDesign = async () => {
    setAiBusy(true);
    try {
      const r = await fetch('/api/ai/site-design', { method: 'POST', headers: authHeaders(), body: JSON.stringify({ brief: aiBrief }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.suggestion) throw new Error(d.error || 'AI санал гаргаж чадсангүй');
      const sug = d.suggestion as Suggestion;
      setAiSug(sug);
      setAiPick({ heroTitle: !!sug.heroTitle, heroSubtitle: !!sug.heroSubtitle, description: !!sug.description, announcement: !!sug.announcement, ctaText: !!sug.ctaText, primaryColor: !!sug.primaryColor, faqs: sug.faqs.length > 0 });
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'AI алдаа', 'error');
    } finally {
      setAiBusy(false);
    }
  };
  const applyAi = () => {
    if (!aiSug) return;
    setConfig((prev) => ({
      ...prev,
      ...(aiPick.heroTitle ? { heroTitle: aiSug.heroTitle } : {}),
      ...(aiPick.heroSubtitle ? { heroSubtitle: aiSug.heroSubtitle } : {}),
      ...(aiPick.description ? { storeDescription: aiSug.description } : {}),
      ...(aiPick.announcement ? { announcement: aiSug.announcement, showAnnouncement: true } : {}),
      ...(aiPick.ctaText ? { heroCTA: aiSug.ctaText } : {}),
      ...(aiPick.primaryColor && aiSug.primaryColor ? { primaryColor: aiSug.primaryColor } : {}),
      ...(aiPick.faqs ? { faqs: aiSug.faqs } : {}),
    }));
    setAiSug(null);
    toast.show('Хэрэгжүүллээ — урьдчилан харалтыг шалгаад «Хадгалах» дарна уу', 'ok');
  };

  const tabs = [
    { id: 'storefront' as const, label: 'Сайтын нүүр', icon: <Palette className="w-4 h-4 inline" /> },
    { id: 'general' as const, label: 'Мэдээлэл', icon: <Store className="w-4 h-4 inline" /> },
    { id: 'terms' as const, label: 'Нөхцөл & Асуулт', icon: <HelpCircle className="w-4 h-4 inline" /> },
    { id: 'social' as const, label: 'Сошиал & Холбоо', icon: <Smartphone className="w-4 h-4 inline" /> },
    { id: 'seo' as const, label: 'SEO', icon: <Search className="w-4 h-4 inline" /> },
  ];

  const storeUrl = slug ? `eseller.mn/s/${slug}` : '';
  const storePreviewUrl = slug ? `/s/${slug}` : '/dashboard/store';

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="bg-[var(--esl-bg-card)] border-b border-[var(--esl-border)] px-4 py-4 sm:px-8 sm:py-5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black text-[var(--esl-text-primary)] flex items-center gap-2"><Palette className="w-5 h-5" /> Дэлгүүрийн тохиргоо</h1>
            <p className="hidden sm:block text-sm text-[var(--esl-text-muted)] mt-0.5">Дэлгүүрийн нүүр хуудас, мэдээлэл, дизайныг тохируулна</p>
          </div>
          <button
            onClick={save}
            disabled={saving || !loaded}
            className="shrink-0 bg-brand text-white px-4 sm:px-6 py-2.5 rounded-xl text-sm font-bold border-none cursor-pointer hover:bg-brand-dark transition-all shadow-sm disabled:opacity-60"
          >
            <Save className="w-4 h-4 inline" /> Хадгалах
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-[var(--esl-bg-card)] border-b border-[var(--esl-border)] px-2 sm:px-8">
        <div className="flex gap-0 overflow-x-auto">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`shrink-0 whitespace-nowrap px-3 py-3 text-sm font-semibold border-b-2 transition-all cursor-pointer bg-transparent sm:px-5 ${
                activeTab === tab.id
                  ? 'border-brand text-brand'
                  : 'border-transparent text-[var(--esl-text-muted)] hover:text-[var(--esl-text-secondary)]'
              }`}
            >
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 sm:p-8 max-w-4xl">
        {/* ═══ САЙТЫН НҮҮР ═══ — талбар бүр сайт дээр хаана гарахыг тайлбартай */}
        {activeTab === 'storefront' && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-[var(--esl-border)] p-5 sm:p-6" style={{ background: `linear-gradient(135deg, color-mix(in srgb, ${config.primaryColor} 10%, var(--esl-bg-card)), var(--esl-bg-card))` }}>
              <h3 className="m-0 mb-1 flex items-center gap-2 text-base font-bold text-[var(--esl-text-primary)]"><Sparkles className="w-4 h-4 text-brand" /> AI-аар сайтаа тохируулах</h3>
              <p className="m-0 mb-3 text-xs text-[var(--esl-text-muted)]">Дэлгүүрээ товч тайлбарлавал AI таны бодит бараанд тулгуурлан гарчиг, танилцуулга, «Бидний тухай», зарлал, өнгө, түгээмэл асуулт санал болгоно. Та шалгаад сонгосноо хэрэгжүүлнэ.</p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea value={aiBrief} onChange={(e) => setAiBrief(e.target.value)} rows={2} maxLength={500}
                  placeholder="Жишээ: Солонгосоос шууд оруулж ирдэг гоо сайхны дэлгүүр, залуу эмэгтэйчүүдэд зориулсан"
                  className="min-w-0 flex-1 resize-none rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3.5 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none focus:border-brand" />
                <button type="button" onClick={() => void runAiDesign()} disabled={aiBusy}
                  className="shrink-0 cursor-pointer rounded-xl border-0 bg-brand px-5 py-2.5 text-sm font-bold text-white disabled:opacity-60">
                  {aiBusy ? 'Бодож байна…' : 'Санал гаргах'}
                </button>
              </div>
              {aiSug && (
                <div className="mt-4 space-y-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-3.5">
                  <p className="m-0 mb-1 text-xs font-bold text-[var(--esl-text-secondary)]">Хэрэгжүүлэхээ сонгоно уу</p>
                  {([
                    ['heroTitle', 'Том гарчиг', aiSug.heroTitle],
                    ['heroSubtitle', 'Товч танилцуулга', aiSug.heroSubtitle],
                    ['ctaText', 'Гол товч', aiSug.ctaText],
                    ['announcement', 'Зарлал', aiSug.announcement],
                    ['description', 'Бидний тухай', aiSug.description],
                  ] as const).filter(([, , v]) => v).map(([k, label, v]) => (
                    <label key={k} className="flex cursor-pointer gap-2.5 rounded-lg p-2 hover:bg-[var(--esl-bg-section)]">
                      <input type="checkbox" checked={!!aiPick[k]} onChange={(e) => setAiPick((p) => ({ ...p, [k]: e.target.checked }))} className="mt-1 h-4 w-4 accent-brand" />
                      <span className="min-w-0"><span className="block text-[11px] font-bold text-[var(--esl-text-muted)]">{label}</span><span className="block whitespace-pre-line text-sm text-[var(--esl-text-primary)]">{v}</span></span>
                    </label>
                  ))}
                  {aiSug.primaryColor && (
                    <label className="flex cursor-pointer items-center gap-2.5 rounded-lg p-2 hover:bg-[var(--esl-bg-section)]">
                      <input type="checkbox" checked={!!aiPick.primaryColor} onChange={(e) => setAiPick((p) => ({ ...p, primaryColor: e.target.checked }))} className="h-4 w-4 accent-brand" />
                      <span className="h-6 w-6 rounded-md" style={{ background: aiSug.primaryColor }} />
                      <span className="text-sm text-[var(--esl-text-primary)]">Брэндийн өнгө {aiSug.primaryColor}</span>
                    </label>
                  )}
                  {aiSug.faqs.length > 0 && (
                    <label className="flex cursor-pointer gap-2.5 rounded-lg p-2 hover:bg-[var(--esl-bg-section)]">
                      <input type="checkbox" checked={!!aiPick.faqs} onChange={(e) => setAiPick((p) => ({ ...p, faqs: e.target.checked }))} className="mt-1 h-4 w-4 accent-brand" />
                      <span className="min-w-0"><span className="block text-[11px] font-bold text-[var(--esl-text-muted)]">Түгээмэл асуулт ({aiSug.faqs.length}) — одоогийнхыг солино</span>
                        {aiSug.faqs.map((f, i) => <span key={i} className="block text-sm text-[var(--esl-text-primary)]">• {f.q}</span>)}
                      </span>
                    </label>
                  )}
                  <div className="flex justify-end gap-2 pt-1">
                    <button type="button" onClick={() => setAiSug(null)} className="cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-4 py-2 text-sm font-semibold text-[var(--esl-text-secondary)]">Болих</button>
                    <button type="button" onClick={applyAi} className="cursor-pointer rounded-xl border-0 bg-brand px-4 py-2 text-sm font-bold text-white">Сонгосныг хэрэгжүүлэх</button>
                  </div>
                </div>
              )}
            </div>

            {/* Бодит сайтын нүүртэй ижил урьдчилан харах */}
            <div className="overflow-hidden rounded-2xl border border-[var(--esl-border)]">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-4 py-2.5">
                <span className="text-xs font-bold text-[var(--esl-text-secondary)]">{config.heroMode === 'products' ? 'Нүүр зураг сонгосон үеийн харагдац (одоо: онцлох бараа)' : 'Таны сайтын нүүр ингэж харагдана'}</span>
                <a href={storePreviewUrl} target="_blank" rel="noopener noreferrer" className="text-xs font-bold text-brand no-underline">Сайтаа нээх ↗</a>
              </div>
              <div className="relative overflow-hidden" style={{ background: config.banner ? '#111' : `linear-gradient(135deg, color-mix(in srgb, ${config.primaryColor} 88%, #000) 0%, color-mix(in srgb, ${config.primaryColor} 45%, #000) 55%, #0b0b0f 100%)` }}>
                {config.banner && (
                  <>
                    <SafeImage src={config.banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    <div className="absolute inset-0 bg-gradient-to-r from-black/80 via-black/55 to-black/20" />
                  </>
                )}
                <div className="relative px-5 py-8 sm:px-8 sm:py-10">
                  <div className="mb-3 flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl ring-2 ring-white/25" style={{ background: config.logo ? '#fff' : 'rgba(255,255,255,.15)' }}>
                      {config.logo ? <SafeImage src={config.logo} alt="" className="h-full w-full object-cover" /> : <span className="text-lg font-black text-white">{(config.storeName || 'Д').charAt(0).toUpperCase()}</span>}
                    </span>
                    <span className="text-xs font-bold text-white">{config.storeName || 'Миний дэлгүүр'}</span>
                  </div>
                  <p className="m-0 text-2xl font-black leading-tight text-white sm:text-3xl">{config.heroTitle || config.storeName || 'Миний дэлгүүр'}</p>
                  <p className="m-0 mt-2 max-w-md text-sm text-white/80">{config.heroSubtitle || config.storeDescription || 'Энд юу зардгаа 1-2 өгүүлбэрээр бичнэ'}</p>
                  <div className="mt-4 flex gap-2">
                    <span className="rounded-lg bg-white px-4 py-2 text-xs font-bold text-[#111]">{config.heroCTA || 'Бараа үзэх'}</span>
                    <span className="rounded-lg border border-white/40 px-4 py-2 text-xs font-bold text-white">Чатлах</span>
                  </div>
                </div>
              </div>
              {config.showAnnouncement && config.announcement && (
                <div className="px-4 py-2 text-center text-xs font-semibold text-white" style={{ background: config.primaryColor }}>{config.announcement}</div>
              )}
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-4 text-base font-bold text-[var(--esl-text-primary)]">Сайтын загвар</h3>
              <p className="m-0 mb-2 text-xs font-bold text-[var(--esl-text-secondary)]">Өнгө</p>
              <div className="mb-5 grid gap-2 sm:grid-cols-2">
                {([
                  { v: 'light', t: 'Цагаан, цэвэр', d: 'Ихэнх онлайн дэлгүүрийн хэв маяг — бараа тод харагдана' },
                  { v: 'brand', t: 'Брэндийн өнгөтэй бараан', d: 'Бүх сайт таны брэндийн өнгөөр будагдана' },
                ] as const).map((o) => (
                  <button key={o.v} type="button" onClick={() => update('siteTheme', o.v)}
                    className="cursor-pointer rounded-xl border-2 bg-transparent p-3 text-left transition"
                    style={{ borderColor: config.siteTheme === o.v ? config.primaryColor : 'var(--esl-border)' }}>
                    <span className="mb-2 block h-8 rounded-lg" style={{ background: o.v === 'light' ? '#fff' : `color-mix(in srgb, ${config.primaryColor} 26%, #111)`, border: '1px solid var(--esl-border)' }} />
                    <span className="block text-sm font-bold text-[var(--esl-text-primary)]">{o.t}</span>
                    <span className="block text-[11px] text-[var(--esl-text-muted)]">{o.d}</span>
                  </button>
                ))}
              </div>
              <p className="m-0 mb-2 text-xs font-bold text-[var(--esl-text-secondary)]">Нүүрний эхний хэсэг</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {([
                  { v: 'auto', t: 'Автомат', d: 'Нүүр зураг байвал зураг, үгүй бол онцлох бараа' },
                  { v: 'products', t: 'Онцлох бараа', d: 'Хямдралтай, их зарагдсан 3 бараа солигдож гарна' },
                  { v: 'cover', t: 'Нүүр зураг + гарчиг', d: 'Доорх нүүр зураг, гарчиг, танилцуулга' },
                ] as const).map((o) => (
                  <button key={o.v} type="button" onClick={() => update('heroMode', o.v)}
                    className="cursor-pointer rounded-xl border-2 bg-transparent p-3 text-left transition"
                    style={{ borderColor: config.heroMode === o.v ? config.primaryColor : 'var(--esl-border)' }}>
                    <span className="block text-sm font-bold text-[var(--esl-text-primary)]">{o.t}</span>
                    <span className="block text-[11px] text-[var(--esl-text-muted)]">{o.d}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-4 text-base font-bold text-[var(--esl-text-primary)] flex items-center gap-2"><ImageIcon className="w-4 h-4" /> Зураг ба өнгө</h3>
              <div className="grid gap-4 sm:grid-cols-[180px_1fr]">
                <ImageUpload label="Лого" hint="Дөрвөлжин, 200×200 px — сайтын толгойд" value={config.logo} onUpload={(url) => update('logo', url)} onRemove={() => update('logo', '')} />
                <ImageUpload label="Нүүр зураг" hint="1600×700 px — сайтын нүүрний ард. Оруулаагүй бол брэндийн өнгө" value={config.banner} onUpload={(url) => update('banner', url)} onRemove={() => update('banner', '')} />
              </div>
              <p className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1 mt-5">Брэндийн өнгө</p>
              <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Нүүрний дэвсгэр, товч, хямдралын тэмдэгт энэ өнгөөр гарна</p>
              <div className="flex flex-wrap items-center gap-3">
                {COLOR_PRESETS.map((c) => (
                  <button key={c} type="button" onClick={() => update('primaryColor', c)} aria-label={c}
                    className={`w-9 h-9 rounded-xl border-2 cursor-pointer transition-all ${config.primaryColor === c ? 'border-[var(--esl-text-primary)] scale-110 shadow-lg' : 'border-[var(--esl-border)] hover:scale-105'}`}
                    style={{ background: c }} />
                ))}
                <input type="color" value={config.primaryColor} onChange={(e) => update('primaryColor', e.target.value)} className="w-9 h-9 rounded-xl border border-[var(--esl-border)] cursor-pointer p-0.5" />
              </div>
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-4 text-base font-bold text-[var(--esl-text-primary)]">Нүүрний бичиг</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Том гарчиг</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Сайтын хамгийн том бичиг. Хоосон бол дэлгүүрийн нэр гарна</p>
                  <input value={config.heroTitle} onChange={(e) => update('heroTitle', e.target.value)} maxLength={60} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition" placeholder={config.storeName || 'Жишээ: Солонгос гоо сайхны бараа'} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Товч танилцуулга</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Гарчгийн доор. Юу зардгаа, яагаад танаас авах ёстойг 1–2 өгүүлбэрээр</p>
                  <textarea value={config.heroSubtitle} onChange={(e) => update('heroSubtitle', e.target.value)} rows={2} maxLength={200} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition resize-none" placeholder="Жишээ: Солонгосоос шууд оруулж ирсэн жинхэнэ гоо сайхны бараа. 50,000₮-өөс дээш үнэгүй хүргэнэ." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Гол товчны бичиг</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Барааны жагсаалт руу аваачих товч</p>
                  <input value={config.heroCTA} onChange={(e) => update('heroCTA', e.target.value)} maxLength={24} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition" placeholder="Бараа үзэх" />
                </div>
              </div>
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="m-0 text-base font-bold text-[var(--esl-text-primary)] flex items-center gap-2"><Megaphone className="w-4 h-4" /> Зарлал</h3>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={config.showAnnouncement} onChange={(e) => update('showAnnouncement', e.target.checked)} className="w-4 h-4 accent-brand" />
                  <span className="text-xs font-semibold text-[var(--esl-text-secondary)]">Харуулах</span>
                </label>
              </div>
              <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Сайтын хамгийн дээр өнгөтэй мөр. Жишээ: «Шинэ жилийн хямдрал 20% — 12/31 хүртэл»</p>
              <input value={config.announcement} onChange={(e) => update('announcement', e.target.value)} maxLength={120} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition" placeholder="Зарлалын текст" />
            </div>
          </div>
        )}

        {/* ═══ МЭДЭЭЛЭЛ ═══ */}
        {activeTab === 'general' && (
          <div className="space-y-6">
            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-4 text-base font-bold text-[var(--esl-text-primary)] flex items-center gap-2"><Store className="w-4 h-4" /> Дэлгүүрийн мэдээлэл</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Дэлгүүрийн нэр</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Сайтын толгой, хөл, хөтчийн табд</p>
                  <input value={config.storeName} onChange={(e) => update('storeName', e.target.value)} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition" placeholder="Миний дэлгүүр" />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Бидний тухай</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Сайтын «Бидний тухай» хэсэгт. Хэн бэ, хэдэн жил ажиллаж байна, бараагаа хаанаас авдаг вэ</p>
                  <textarea value={config.storeDescription} onChange={(e) => update('storeDescription', e.target.value)} rows={5} maxLength={1500} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition resize-y" placeholder="Дэлгүүрийнхээ тухай..." />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">Хөлийн бичиг</label>
                  <p className="m-0 mb-1.5 text-[11px] text-[var(--esl-text-muted)]">Сайтын хамгийн доод хэсэгт, дэлгүүрийн нэрийн доор</p>
                  <textarea value={config.footerText} onChange={(e) => update('footerText', e.target.value)} rows={2} maxLength={300} className="w-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition resize-none" placeholder="Жишээ: Даваа–Баасан 10:00–19:00 ажиллана" />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══ НӨХЦӨЛ & АСУУЛТ ═══ */}
        {activeTab === 'terms' && (
          <div className="space-y-6">
            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--esl-text-primary)]">Нөхцөлүүд</h3>
              <p className="m-0 mb-4 text-[11px] text-[var(--esl-text-muted)]">Сайтын доод хэсэгт 3 баганаар гарна. Хоосон үлдээвэл системийн бодит дүрэм (хүргэлтийн үнэ, төлбөрийн арга, буцаалт) автоматаар харагдана.</p>
              <div className="space-y-4">
                {([
                  ['policyDelivery', 'Хүргэлтийн нөхцөл', 'Жишээ: Захиалга баталгаажснаас хойш 24–48 цагт хүргэнэ. Хотын төвд 3,000₮, алслагдсан бүсэд 6,000₮.'],
                  ['policyPayment', 'Төлбөрийн мэдээлэл', 'Жишээ: QPay болон дансаар төлнө. Төлбөр баталгаажсаны дараа захиалга хүргэлтэд гарна.'],
                  ['policyService', 'Үйлчилгээний нөхцөл', 'Жишээ: Хүргэгдсэн бараа гэмтэлтэй бол 72 цагт солино. Хэрэглэсэн барааг буцаахгүй.'],
                ] as const).map(([k, label, ph]) => (
                  <div key={k}>
                    <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1">{label}</label>
                    <textarea value={config[k]} onChange={(e) => update(k, e.target.value)} rows={3} maxLength={1200} placeholder={ph}
                      className="w-full resize-y rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4 py-2.5 text-sm text-[var(--esl-text-primary)] outline-none focus:border-brand" />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-5 sm:p-6">
              <h3 className="m-0 mb-1 text-base font-bold text-[var(--esl-text-primary)] flex items-center gap-2"><HelpCircle className="w-4 h-4" /> Түгээмэл асуулт</h3>
              <p className="m-0 mb-4 text-[11px] text-[var(--esl-text-muted)]">Худалдан авагчдын байнга асуудаг асуултууд — сайт дээр нээгддэг жагсаалтаар гарна (12 хүртэл).</p>
              <div className="space-y-3">
                {config.faqs.map((f, i) => (
                  <div key={i} className="space-y-2 rounded-xl border border-[var(--esl-border)] p-3">
                    <div className="flex gap-2">
                      <input value={f.q} maxLength={200} placeholder="Асуулт" onChange={(e) => update('faqs', config.faqs.map((x, j) => j === i ? { ...x, q: e.target.value } : x))}
                        className="min-w-0 flex-1 rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm font-semibold text-[var(--esl-text-primary)] outline-none" />
                      <button type="button" aria-label="Хасах" onClick={() => update('faqs', config.faqs.filter((_, j) => j !== i))} className="cursor-pointer border-0 bg-transparent px-2 text-red-400">✕</button>
                    </div>
                    <textarea value={f.a} maxLength={1500} rows={2} placeholder="Хариулт" onChange={(e) => update('faqs', config.faqs.map((x, j) => j === i ? { ...x, a: e.target.value } : x))}
                      className="w-full resize-y rounded-lg border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-2 text-sm text-[var(--esl-text-primary)] outline-none" />
                  </div>
                ))}
                {config.faqs.length < 12 && (
                  <button type="button" onClick={() => update('faqs', [...config.faqs, { q: '', a: '' }])}
                    className="cursor-pointer rounded-xl border border-dashed border-[var(--esl-border)] bg-transparent px-4 py-2.5 text-sm font-semibold text-brand">
                    + Асуулт нэмэх
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ═══ SOCIAL TAB ═══ */}
        {activeTab === 'social' && (
          <div className="space-y-6">
            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-6">
              <h3 className="text-base font-bold text-[var(--esl-text-primary)] mb-5 flex items-center gap-2"><Smartphone className="w-4 h-4" /> Сошиал хаягууд</h3>
              <div className="space-y-4">
                {[
                  { key: 'socialFacebook' as const, label: 'Facebook', icon: '📘', placeholder: 'https://facebook.com/...' },
                  { key: 'socialInstagram' as const, label: 'Instagram', icon: '📸', placeholder: 'https://instagram.com/...' },
                  { key: 'socialTiktok' as const, label: 'TikTok', icon: '🎵', placeholder: 'https://tiktok.com/@...' },
                ].map((s) => (
                  <div key={s.key}>
                    <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">{s.icon} {s.label}</label>
                    <input
                      value={config[s.key]}
                      onChange={(e) => update(s.key, e.target.value)}
                      className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition"
                      placeholder={s.placeholder}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-6">
              <h3 className="text-base font-bold text-[var(--esl-text-primary)] mb-5 flex items-center gap-2"><Phone className="w-4 h-4" /> Холбоо барих</h3>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">Утас</label>
                  <input
                    value={config.phone}
                    onChange={(e) => update('phone', e.target.value)}
                    className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition"
                    placeholder="7700-0000"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">Имэйл</label>
                  <input
                    value={config.email}
                    onChange={(e) => update('email', e.target.value)}
                    className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition"
                    placeholder="info@store.mn"
                  />
                </div>
              </div>
              <div className="mt-4">
                <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">Хаяг</label>
                <input
                  value={config.address}
                  onChange={(e) => update('address', e.target.value)}
                  className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition"
                  placeholder="Улаанбаатар, Монгол"
                />
              </div>
            </div>
          </div>
        )}

        {/* ═══ SEO TAB ═══ */}
        {activeTab === 'seo' && (
          <div className="space-y-6">
            <div className="bg-[var(--esl-bg-card)] border border-[var(--esl-border)] rounded-2xl p-6">
              <h3 className="text-base font-bold text-[var(--esl-text-primary)] mb-5 flex items-center gap-2"><Search className="w-4 h-4" /> SEO тохиргоо</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">Meta Title</label>
                  <input
                    value={config.metaTitle}
                    onChange={(e) => update('metaTitle', e.target.value)}
                    className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition"
                    placeholder={config.storeName + ' — eseller.mn'}
                  />
                  <p className="text-[11px] text-[var(--esl-text-muted)] mt-1">{(config.metaTitle || config.storeName + ' — eseller.mn').length}/60 тэмдэгт</p>
                </div>
                <div>
                  <label className="block text-xs font-bold text-[var(--esl-text-secondary)] mb-1.5">Meta Description</label>
                  <textarea
                    value={config.metaDescription}
                    onChange={(e) => update('metaDescription', e.target.value)}
                    rows={3}
                    className="w-full border border-[var(--esl-border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-brand focus:ring-2 focus:ring-brand/10 transition resize-none"
                    placeholder={config.storeDescription || 'Дэлгүүрийн тайлбар...'}
                  />
                  <p className="text-[11px] text-[var(--esl-text-muted)] mt-1">{(config.metaDescription || config.storeDescription).length}/160 тэмдэгт</p>
                </div>
              </div>

              {/* Google Preview */}
              <div className="mt-5 border border-[var(--esl-border)] rounded-xl p-4 bg-[var(--esl-bg-section)]">
                <p className="text-[11px] text-[var(--esl-text-muted)] mb-2 font-bold">Google хайлтын харагдах байдал:</p>
                <div className="text-blue-700 text-base font-medium hover:underline cursor-pointer">
                  {config.metaTitle || config.storeName + ' — eseller.mn'}
                </div>
                <div className="text-green-700 text-xs mt-0.5">{storeUrl}</div>
                <div className="text-[var(--esl-text-secondary)] text-xs mt-1 line-clamp-2">
                  {config.metaDescription || config.storeDescription || 'Дэлгүүрийн тайлбар энд харагдана...'}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Bottom save button */}
        <div className="mt-8 flex justify-end">
          <button
            onClick={save}
            disabled={saving || !loaded}
            className="bg-brand text-white px-8 py-3 rounded-xl text-sm font-bold border-none cursor-pointer hover:bg-brand-dark transition-all shadow-sm"
          >
            <Save className="w-4 h-4 inline" /> Бүх өөрчлөлтийг хадгалах
          </button>
        </div>
      </div>
    </div>
  );
}

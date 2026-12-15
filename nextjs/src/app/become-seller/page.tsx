'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { cn } from '@/lib/utils';
import { PLANS as REAL_PLANS } from '@/lib/subscription';
import { roleHome, useAuth } from '@/lib/auth';
import { ensureSlug, normalizeSlug } from '@/lib/slug';
import EsellerLogo from '@/components/shared/EsellerLogo';
import ImageUpload from '@/components/shared/ImageUpload';
import {
  Store, Building2, Car, Scissors, Users, Clock, Download,
  ChevronRight, Check, MapPin, Globe, Phone, Mail,
  Shield, Sparkles, Crown, Zap, Star,
} from 'lucide-react';

/* ═══ Entity Type Definitions ═══ */
type EntityType = 'store' | 'pre_order' | 'agent' | 'company' | 'auto_dealer' | 'service' | 'digital';

const ENTITY_DEFS: Record<EntityType, {
  label: string; subtitle: string; Icon: React.ElementType; color: string;
  badge?: string; tags: string[];
  step2Fields: string[]; kycDocs: string[]; planOptions: string[];
}> = {
  store: {
    label: 'Дэлгүүр', subtitle: 'Бараа бүтээгдэхүүн зарах онлайн дэлгүүр',
    Icon: Store, color: '#3B82F6',
    tags: ['Бараа удирдлага', 'Захиалгын систем', 'Хүргэлт', 'Хямдрал & купон'],
    step2Fields: ['businessName', 'slug', 'category', 'description', 'address'],
    kycDocs: ['business_certificate'], planOptions: ['free', 'pro', 'business'],
  },
  pre_order: {
    label: 'Захиалгын дэлгүүр', subtitle: 'Гадаадаас захиалж оруулдаг бараа',
    Icon: Clock, color: '#E8242C', badge: 'Шинэ',
    tags: ['Pre-order систем', 'Хүлээх хугацаа', 'Минимум захиалга', 'Урьдчилгаа төлбөр'],
    step2Fields: ['businessName', 'slug', 'sourceCountry', 'deliveryDays', 'minimumOrderQty', 'advancePaymentPct', 'category', 'description'],
    kycDocs: ['id_card', 'customs_certificate'], planOptions: ['free', 'pro', 'business'],
  },
  agent: {
    label: 'Үл хөдлөхийн агент', subtitle: 'Орон сууц, газар, оффисийн зуучлал',
    Icon: Users, color: '#10B981',
    tags: ['Зар байршуулах', 'Мэргэжлийн профайл', 'Харилцагч удирдлага', 'Аналитик'],
    step2Fields: ['businessName', 'slug', 'category', 'description', 'address'],
    kycDocs: ['license'], planOptions: ['free', 'pro', 'business'],
  },
  company: {
    label: 'Барилгын компани', subtitle: 'Шинэ барилга, орон сууцны төсөл',
    Icon: Building2, color: '#6366F1',
    tags: ['Төслийн удирдлага', 'Галерей', 'Баримт бичиг', 'VIP байршил'],
    step2Fields: ['businessName', 'slug', 'category', 'description', 'address'],
    kycDocs: ['business_certificate'], planOptions: ['free', 'pro', 'business'],
  },
  auto_dealer: {
    label: 'Авто худалдаа', subtitle: 'Шинэ болон хуучин автомашин',
    Icon: Car, color: '#F59E0B',
    tags: ['Машины жагсаалт', 'Техник тодорхойлолт', 'Үнийн харьцуулалт', 'Тест драйв'],
    step2Fields: ['businessName', 'slug', 'category', 'description', 'address'],
    kycDocs: ['business_certificate'], planOptions: ['free', 'pro', 'business'],
  },
  service: {
    label: 'Үйлчилгээ', subtitle: 'Салон, засвар, хэвлэл, сургалт г.м.',
    Icon: Scissors, color: '#EC4899',
    tags: ['Цаг захиалга', 'Үйлчилгээний жагсаалт', 'Хуанли', 'Портфолио'],
    step2Fields: ['businessName', 'slug', 'category', 'description', 'address'],
    kycDocs: ['id_card'], planOptions: ['free', 'pro', 'business'],
  },
  digital: {
    label: 'Файл / Дижитал бараа', subtitle: 'Татаж авах дижитал контент зарах',
    Icon: Download, color: '#8B5CF6', badge: 'Шинэ',
    tags: ['PDF, ZIP, видео', 'Instant download', 'Subscription', 'License key'],
    step2Fields: ['businessName', 'slug', 'category', 'description'],
    kycDocs: ['id_card'], planOptions: ['free', 'pro', 'business'],
  },
};

const STEPS = ['Төрөл сонгох', 'Дэлгүүрийн мэдээлэл', 'Итгэл ба хүргэлт', 'Брэнд ба төлбөр', 'Багц сонгоод нээх'];

/** Биет бараа зардаг төрөл — хүргэлтийн хугацаа, нөөц шаардлагатай */
const GOODS_TYPES: EntityType[] = ['store', 'pre_order'];
/** Итгэлийн шаардлага (регистр, гэрчилгээ) хадгалагдах дэлгүүр төрлүүд */
const SHOP_TYPES: EntityType[] = ['store', 'pre_order', 'digital'];

// Утсаар бүртгүүлсэн хэрэглэгчийн системийн дотоод имэйлийг (…@phone.eseller.mn) олон нийтэд харуулахгүй
function publicEmail(email?: string | null): string {
  return email && !email.endsWith('@phone.eseller.mn') ? email : '';
}

const PAY_BANKS = ['Хаан банк', 'Голомт банк', 'ХХБ', 'Төрийн банк', 'Хас банк', 'Капитрон банк', 'Ариг банк', 'Богд банк', 'М банк', 'Транс банк'];
const DISTRICTS = ['СБД', 'ЧД', 'БЗД', 'ХУД', 'СХД', 'БГД', 'НД', 'Хан-Уул', 'Налайх', 'Багануур'];

function toSellerSlug(value: string): string {
  return normalizeSlug(value);
}

// Бодит багцын мэдээлэл (lib/subscription) — өмнө нь энд өөр үнэ/хязгаар бичигдсэн
// байсан ("Үнэгүй = 10 бараа", "Pro 29,900₮ = хязгааргүй бараа") нь бодит багцтай зөрдөг байв.
const toPlanCard = (key: 'free' | 'standard' | 'ultimate') => {
  const p = REAL_PLANS[key];
  return {
    name: p.name,
    price: p.price === 0 ? '0₮/сар' : `${p.price.toLocaleString('en-US')}₮/сар`,
    priceNum: p.price,
    features: p.features.slice(0, 5),
  };
};
const PLANS: Record<string, { name: string; price: string; priceNum: number; features: string[]; Icon: React.ElementType; color: string; popular?: boolean }> = {
  free:     { ...toPlanCard('free'), Icon: Zap, color: '#10B981' },
  pro:      { ...toPlanCard('standard'), Icon: Star, color: '#3B82F6', popular: true },
  business: { ...toPlanCard('ultimate'), Icon: Crown, color: '#D4AF37' },
};

/* ═══ Main Page ═══ */
export default function BecomeSellerPage() {
  const { user, isLoggedIn, login } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [nextHref, setNextHref] = useState('/dashboard/store');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [entityType, setEntityType] = useState<EntityType | null>(null);
  const [selectedPlan, setSelectedPlan] = useState('free');

  const [form, setForm] = useState({
    name: '', slug: '', phone: '', email: publicEmail(user?.email),
    category: '', description: '', address: '', district: '',
    socialFb: '', socialIg: '', website: '',
    regNumber: '', licenseNumber: '',
    logo: '', coverImage: '',
    // Pre-order specific
    sourceCountry: '', deliveryDays: '', minimumOrderQty: '', advancePaymentPct: '30',
    // Төлбөр хүлээн авах данс (захиалгын төлбөр дэлгүүрт шууд ордог)
    payBank: '', payAccount: '', payHolder: '',
    // Итгэлийн шаардлага — нээхдээ нэг дор бөглөнө (дараа нь /dashboard/store/trust-д засна)
    registrationDocUrl: '', deliveryDaysUB: '', deliveryDaysAimag: '',
  });

  // Нэвтрээгүй бол login руу redirect.
  // Already-seller users stay — they can open additional store types.
  useEffect(() => {
    if (isLoggedIn === false) {
      router.push('/login?redirect=/become-seller');
    }
  }, [isLoggedIn, router]);

  // Prefill contact from auth profile once available
  useEffect(() => {
    if (!user) return;
    setForm((prev) => ({
      ...prev,
      email: prev.email || publicEmail(user.email),
      phone: prev.phone || user.phone || '',
    }));
  }, [user]);

  const def = entityType ? ENTITY_DEFS[entityType] : null;
  const updateForm = (key: string, value: string) => setForm(prev => ({ ...prev, [key]: value }));

  const handleNameChange = (name: string) => {
    const generatedSlug = ensureSlug(name, `shop-${Date.now().toString(36).slice(-6)}`);
    setForm((prev) => ({
      ...prev,
      name,
      // Only auto-fill slug while user hasn't manually customized it
      slug: !prev.slug || prev.slug === toSellerSlug(prev.name) || prev.slug.startsWith('shop-')
        ? generatedSlug
        : prev.slug,
    }));
  };

  const canNext = () => {
    if (step === 0) return !!entityType;
    if (step === 1) {
      const phoneDigits = form.phone.replace(/\D/g, '');
      const slug = ensureSlug(form.slug || form.name, 'shop');
      return form.name.trim().length >= 2 && phoneDigits.length >= 8 && slug.length >= 3;
    }
    return true;
  };

  const canSubmit = () => {
    const phoneDigits = form.phone.replace(/\D/g, '');
    const slug = ensureSlug(form.slug || form.name, 'shop');
    return !!entityType && form.name.trim().length >= 2 && phoneDigits.length >= 8 && slug.length >= 3 && acceptedTerms && !submitting;
  };

  const handleSubmit = async () => {
    if (!entityType) return;
    if (!acceptedTerms) {
      setSubmitError('Үйлчилгээний нөхцөл болон нууцлалын бодлогыг зөвшөөрнө үү.');
      return;
    }
    const phoneDigits = form.phone.replace(/\D/g, '');
    if (phoneDigits.length < 8) {
      setSubmitError('Утасны дугаар буруу байна (дор хаяж 8 орон).');
      return;
    }
    const safeSlug = ensureSlug(form.slug || form.name, `shop-${Date.now().toString(36).slice(-6)}`);
    setSubmitting(true);
    setSubmitError('');
    try {
      const token = localStorage.getItem('token');
      if (!token) {
        router.push('/login?redirect=/become-seller');
        return;
      }
      const res = await fetch('/api/entities/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        credentials: 'include',
        body: JSON.stringify({
          entityType,
          plan: selectedPlan,
          // Самбарын "Шинэ дэлгүүр нээх"-ээс ирсэн бол одоо байгаа дэлгүүрийг засахгүй, шинээр үүсгэнэ
          createNew: typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('new') === '1',
          ...Object.fromEntries(Object.entries(form).filter(([k]) => !k.startsWith('pay'))),
          slug: safeSlug,
          phone: phoneDigits,
          registrationNumber: form.regNumber.trim() || undefined,
          registrationDocUrl: form.registrationDocUrl || undefined,
          deliveryDaysUB: form.deliveryDaysUB || undefined,
          deliveryDaysAimag: form.deliveryDaysAimag || undefined,
        }),
      });
      const payload = await res.json().catch(() => null);
      const data = payload?.data || payload;
      if (!res.ok || payload?.success === false) {
        throw new Error(payload?.error || data?.error || 'Бүртгэл амжилтгүй боллоо');
      }
      if (data?.token && data?.user) login(data.token, data.user);
      // Данс бөглөсөн бол шинэ дэлгүүрт хадгална (алдаа гарвал самбарын жагсаалтаас дахин оруулж болно)
      if (form.payBank && form.payAccount.trim() && form.payHolder.trim()) {
        await fetch('/api/store/payment-info', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.token || token}` },
          body: JSON.stringify({ bankName: form.payBank, accountNumber: form.payAccount.trim(), accountHolder: form.payHolder.trim() }),
        }).catch(() => null);
      }
      // Дараагийн алхмуудын жагсаалтыг харуулна (автоматаар шилжихгүй — юу хийхээ ойлгоно)
      setNextHref(typeof data?.next === 'string' ? data.next : roleHome('seller'));
      setSubmitted(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Бүртгэл амжилтгүй боллоо');
    }
    finally { setSubmitting(false); }
  };

  // ─── Success Screen: дараагийн бодит алхмууд ───
  if (submitted) {
    const isShop = entityType ? SHOP_TYPES.includes(entityType) : false;
    const siteHost = `${ensureSlug(form.slug || form.name, 'shop')}.eseller.mn`;
    const steps = isShop
      ? [
          { t: 'Нөөцтэй бараагаа нэмэх', d: 'Үлдэгдэлтэй бараагүй дэлгүүр нийтэд харагдахгүй. AI зураг уншиж тайлбарыг бөглөж өгнө.', href: '/dashboard/store/products', cta: 'Бараа нэмэх' },
          { t: 'Итгэлийн шаардлагаа гүйцээх', d: 'Нөөц, байршил, хүргэлтийн хугацаа, escrow, регистр — бүгдийг хангавал борлуулагчид таны барааг зарж эхэлнэ.', href: '/dashboard/store/trust', cta: 'Шалгах' },
          { t: 'Сайтаа тохируулах', d: 'Өнгө, нүүр зураг, бидний тухай, нөхцөл — AI-аар нэг товчоор.', href: '/dashboard/store/settings', cta: 'Тохируулах' },
        ]
      : [
          { t: 'Анхны зар / үйлчилгээгээ нэмэх', d: 'Зар, үйлчилгээгүй профайл нийтийн жагсаалтад гарахгүй.', href: nextHref, cta: 'Самбар руу' },
        ];
    return (
      <div className="min-h-screen bg-[var(--esl-bg-page)] flex items-center justify-center px-4 py-10">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-7 max-w-lg w-full">
          <div className="w-14 h-14 rounded-full bg-[rgba(16,185,129,0.15)] flex items-center justify-center mb-4">
            <Check className="w-7 h-7 text-[#10B981]" />
          </div>
          <h2 className="text-xl font-black text-[var(--esl-text-primary)] m-0">{form.name} бүртгэгдлээ!</h2>
          {isShop && <p className="m-0 mt-1 font-mono text-sm text-[#10B981]">{siteHost}</p>}
          <p className="text-sm text-[var(--esl-text-muted)] mt-2 mb-5">Худалдан авагчдад харагдаж эхлэхийн тулд дараах алхмуудыг хийнэ:</p>
          <ol className="m-0 list-none space-y-3 p-0">
            {steps.map((st, idx) => (
              <li key={st.t} className="flex items-start gap-3 rounded-xl border border-[var(--esl-border)] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8242C] text-xs font-black text-white">{idx + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{st.t}</p>
                  <p className="m-0 mt-0.5 text-xs leading-relaxed text-[var(--esl-text-muted)]">{st.d}</p>
                </div>
                <Link href={st.href} className="shrink-0 rounded-lg bg-[var(--esl-bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--esl-text-primary)] no-underline">{st.cta}</Link>
              </li>
            ))}
          </ol>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      {/* Header */}
      <nav className="bg-[var(--esl-bg-section)] border-b border-[var(--esl-border)] h-14 flex items-center px-4">
        <div className="max-w-3xl mx-auto w-full flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 no-underline">
            <EsellerLogo size={22} />
            <span className="text-base font-black text-[var(--esl-text-primary)]">eseller<span className="text-[#E8242C]">.mn</span></span>
          </Link>
          <span className="text-xs text-[var(--esl-text-muted)]">Дэлгүүр нээх</span>
        </div>
      </nav>

      <div className="max-w-3xl mx-auto px-4 py-8">
        {/* Progress */}
        <div className="flex items-center gap-1 mb-8">
          {STEPS.map((_, i) => (
            <div key={i} className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= step ? 'bg-[#E8242C]' : 'bg-[var(--esl-bg-elevated)]')} />
          ))}
        </div>
        <div className="text-center mb-6">
          <span className="text-xs text-[var(--esl-text-muted)]">Алхам {step + 1}/{STEPS.length}</span>
          <h2 className="text-xl font-black text-[var(--esl-text-primary)] mt-1">{STEPS[step]}</h2>
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.2 }}>

            {/* ═══ Step 0: Entity Type ═══ */}
            {step === 0 && (
              <div className="space-y-3">
                {(Object.entries(ENTITY_DEFS) as [EntityType, typeof ENTITY_DEFS[EntityType]][]).map(([key, d]) => {
                  const isSelected = entityType === key;
                  return (
                    <button key={key} onClick={() => { setEntityType(key); if (!d.planOptions.includes(selectedPlan)) setSelectedPlan(d.planOptions[0]); }}
                      className={cn('w-full flex items-start gap-4 p-5 rounded-2xl border text-left cursor-pointer transition-all',
                        isSelected ? 'border-[#E8242C] bg-[rgba(232,36,44,0.06)]' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)] hover:border-[var(--esl-border)]')}>
                      <div className="w-12 h-12 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: d.color + '15', color: d.color }}>
                        <d.Icon className="w-6 h-6" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-sm font-bold text-[var(--esl-text-primary)]">{d.label}</span>
                          {d.badge && <span className="text-[10px] font-bold bg-[#E8242C] text-white px-2 py-0.5 rounded-full">{d.badge}</span>}
                        </div>
                        <p className="text-xs text-[var(--esl-text-muted)] mb-2">{d.subtitle}</p>
                        <div className="flex flex-wrap gap-1.5">
                          {d.tags.map(tag => (
                            <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--esl-bg-elevated)] text-[var(--esl-text-muted)]">{tag}</span>
                          ))}
                        </div>
                      </div>
                      {isSelected && (
                        <div className="w-5 h-5 rounded-full bg-[#E8242C] flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 text-white" />
                        </div>
                      )}
                    </button>
                  );
                })}
                <p className="text-center text-xs text-[#555] mt-2">Dashboard-аас хүссэн үедээ нэмэлт дэлгүүрийн төрөл нэмж болно</p>
              </div>
            )}

            {/* ═══ Step 1: Basic Info (dynamic per entity) ═══ */}
            {step === 1 && def && (
              <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6 space-y-4">
                <div>
                  <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Нэр *</label>
                  <input type="text" value={form.name} onChange={(e) => handleNameChange(e.target.value)}
                    placeholder={entityType === 'agent' ? 'Овог нэр' : 'Бизнесийн нэр'}
                    className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)] transition" />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Таны вэб сайтын хаяг</label>
                  <div className="flex">
                    <input type="text" value={form.slug} onChange={(e) => updateForm('slug', toSellerSlug(e.target.value))}
                      className="min-w-0 flex-1 px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-l-xl text-sm font-mono text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]" />
                    <span className="px-4 py-3 bg-[var(--esl-bg-elevated)] border border-l-0 border-[var(--esl-border)] rounded-r-xl text-xs text-[var(--esl-text-muted)]">.eseller.mn</span>
                  </div>
                  <p className="m-0 mt-1 text-[11px] text-[var(--esl-text-muted)]">Латин үсэг, тоо, зураас. Энэ хаягаар таны дэлгүүр бие даасан сайт шиг нээгдэнэ.</p>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block"><Phone className="w-3 h-3 inline mr-1" />Утас *</label>
                    <input type="tel" value={form.phone} onChange={(e) => updateForm('phone', e.target.value)} placeholder="9911-2233"
                      className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block"><Mail className="w-3 h-3 inline mr-1" />Имэйл</label>
                    <input type="email" value={form.email} onChange={(e) => updateForm('email', e.target.value)}
                      className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                  </div>
                </div>

                {/* Pre-order specific fields */}
                {entityType === 'pre_order' && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Эх улс</label>
                        <select value={form.sourceCountry} onChange={(e) => updateForm('sourceCountry', e.target.value)}
                          className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none cursor-pointer">
                          <option value="">Сонгох...</option>
                          {['🇨🇳 Хятад', '🇰🇷 Солонгос', '🇯🇵 Япон', '🇺🇸 АНУ', '🇹🇷 Турк', '🇩🇪 Герман', '🇬🇧 Их Британи'].map(c => <option key={c} value={c}>{c}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Хүргэлтийн хоног</label>
                        <input type="number" min={1} max={365} value={form.deliveryDays} onChange={(e) => updateForm('deliveryDays', e.target.value)} placeholder="14"
                          className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Мин. захиалга (ш)</label>
                        <input type="number" min={1} value={form.minimumOrderQty} onChange={(e) => updateForm('minimumOrderQty', e.target.value)} placeholder="1"
                          className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                      </div>
                      <div>
                        <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Урьдчилгаа %</label>
                        <input type="number" min={0} max={100} value={form.advancePaymentPct} onChange={(e) => updateForm('advancePaymentPct', String(Math.min(100, Math.max(0, Number(e.target.value) || 0))))} placeholder="30"
                          className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Товч тайлбар</label>
                  <textarea value={form.description} onChange={(e) => updateForm('description', e.target.value)} rows={3} placeholder="Бизнесийн тухай товчхон..."
                    maxLength={200} className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)] resize-none" />
                  <div className="text-[10px] text-[#555] text-right">{form.description.length}/200</div>
                </div>
              </div>
            )}

            {/* ═══ Step 2: Итгэл ба хүргэлт — бодит, хадгалагддаг ═══ */}
            {step === 2 && def && (
              <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6 space-y-5">
                <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-3 text-xs leading-relaxed text-[var(--esl-text-secondary)]">
                  <Shield className="w-3.5 h-3.5 inline mr-1 text-[#16A34A]" />
                  Худалдан авагч, борлуулагчид итгэх үндэс. Эдгээрийг одоо бөглөвөл дэлгүүр тань хурдан баталгаажиж, борлуулагчдад нээгдэнэ.
                  Одоо бөглөхгүй бол дараа нь самбарын &quot;Итгэлийн шаардлага&quot; хэсгээс оруулна.
                </div>

                <div>
                  <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">
                    {def.kycDocs.includes('business_certificate') ? 'Регистр (компани 7 оронтой эсвэл иргэн УБ99112233)' : def.kycDocs.includes('license') ? 'Зуучийн лицензийн дугаар' : 'Регистр (УБ99112233)'}
                  </label>
                  <input type="text" value={def.kycDocs.includes('license') ? form.licenseNumber : form.regNumber}
                    onChange={(e) => updateForm(def.kycDocs.includes('license') ? 'licenseNumber' : 'regNumber', e.target.value.toUpperCase())}
                    placeholder={def.kycDocs.includes('license') ? 'RE-2024-XXXX' : '1234567'}
                    className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm uppercase text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]" />
                </div>

                {entityType && SHOP_TYPES.includes(entityType) && (
                  <ImageUpload
                    label={def.kycDocs.includes('business_certificate') ? 'Улсын бүртгэлийн гэрчилгээ' : 'Иргэний үнэмлэхний зураг'}
                    hint="Зөвхөн админд харагдана"
                    value={form.registrationDocUrl}
                    onUpload={(url) => updateForm('registrationDocUrl', url)}
                    onRemove={() => updateForm('registrationDocUrl', '')}
                  />
                )}

                {def.step2Fields.includes('address') && (
                  <div className="grid gap-4 sm:grid-cols-[1fr_180px]">
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block"><MapPin className="w-3 h-3 inline mr-1" />Дэлгүүр / агуулахын хаяг</label>
                      <input type="text" value={form.address} onChange={(e) => updateForm('address', e.target.value)} placeholder="Хороо, гудамж, байр, тоот"
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]" />
                    </div>
                    <div>
                      <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Дүүрэг</label>
                      <select value={form.district} onChange={(e) => updateForm('district', e.target.value)}
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none cursor-pointer">
                        <option value="">Сонгох...</option>
                        {DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </div>
                    <p className="m-0 text-[11px] text-[var(--esl-text-muted)] sm:col-span-2">Админ энэ хаягийг шалгаж баталгаажуулна.</p>
                  </div>
                )}

                {entityType && GOODS_TYPES.includes(entityType) && (
                  <div>
                    <p className="m-0 mb-1.5 text-xs font-semibold text-[var(--esl-text-muted)]">Хүргэлтийн амлалт (хоног)</p>
                    <div className="grid grid-cols-2 gap-4">
                      <input type="number" min={1} max={30} value={form.deliveryDaysUB} onChange={(e) => updateForm('deliveryDaysUB', e.target.value)} placeholder="Улаанбаатарт, жишээ 2"
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]" />
                      <input type="number" min={1} max={60} value={form.deliveryDaysAimag} onChange={(e) => updateForm('deliveryDaysAimag', e.target.value)} placeholder="Орон нутагт, жишээ 5"
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C]" />
                    </div>
                    <p className="m-0 mt-1 text-[11px] text-[var(--esl-text-muted)]">Барааны хуудсанд харагдана. Хэтрүүлбэл худалдан авагч захиалгаа цуцалж мөнгөө буцааж авна.</p>
                  </div>
                )}
              </div>
            )}

            {/* ═══ Step 3: Profile ═══ */}
            {step === 3 && (
              <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-6 space-y-4">
                <ImageUpload
                  label="Cover зураг"
                  hint="1200×400 px санал болгоно"
                  value={form.coverImage}
                  onUpload={url => updateForm('coverImage', url)}
                  onRemove={() => updateForm('coverImage', '')}
                />
                <ImageUpload
                  label="Лого / Профайл"
                  hint="200×200 px санал болгоно"
                  value={form.logo}
                  onUpload={url => updateForm('logo', url)}
                  onRemove={() => updateForm('logo', '')}
                />
                {(entityType === 'store' || entityType === 'pre_order' || entityType === 'digital' || entityType === 'service') && (
                  <div className="rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-4 space-y-3">
                    <div>
                      <p className="text-sm font-bold text-[var(--esl-text-primary)] m-0">Төлбөр хүлээн авах данс</p>
                      <p className="text-xs text-[var(--esl-text-muted)] m-0 mt-1">Таны орлого энэ дансанд орно: QPay-ээр төлсөн захиалгын мөнгө бараа хүргэгдэж 72 цаг маргаангүй болсны дараа дундын данснаас шилжинэ.</p>
                    </div>
                    <div className="grid sm:grid-cols-3 gap-3">
                      <select value={form.payBank} onChange={(e) => updateForm('payBank', e.target.value)}
                        className="w-full px-3 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none cursor-pointer">
                        <option value="">Банк сонгох</option>
                        {PAY_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                      </select>
                      <input type="text" inputMode="numeric" value={form.payAccount} onChange={(e) => updateForm('payAccount', e.target.value)} placeholder="Дансны дугаар"
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                      <input type="text" value={form.payHolder} onChange={(e) => updateForm('payHolder', e.target.value)} placeholder="Эзэмшигчийн нэр"
                        className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block"><Globe className="w-3 h-3 inline mr-1" />Вэбсайт</label>
                    <input type="url" value={form.website} onChange={(e) => updateForm('website', e.target.value)} placeholder="https://..."
                      className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-[var(--esl-text-muted)] mb-1.5 block">Facebook</label>
                    <input type="text" value={form.socialFb} onChange={(e) => updateForm('socialFb', e.target.value)} placeholder="fb.com/..."
                      className="w-full px-4 py-3 bg-[var(--esl-bg-page)] border border-[var(--esl-border)] rounded-xl text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-disabled)]" />
                  </div>
                </div>
              </div>
            )}

            {/* ═══ Step 4: Plan Selector ═══ */}
            {step === 4 && def && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {def.planOptions.map((planKey) => {
                    const plan = PLANS[planKey];
                    const isSelected = selectedPlan === planKey;
                    return (
                      <button key={planKey} onClick={() => setSelectedPlan(planKey)}
                        className={cn('relative p-5 rounded-2xl border text-left cursor-pointer transition-all',
                          isSelected ? 'border-[#E8242C] bg-[rgba(232,36,44,0.06)]' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)] hover:border-[var(--esl-border)]')}>
                        {plan.popular && (
                          <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[10px] font-bold bg-[#E8242C] text-white px-3 py-0.5 rounded-full">Түгээмэл</span>
                        )}
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center mb-3" style={{ backgroundColor: plan.color + '15', color: plan.color }}>
                          <plan.Icon className="w-5 h-5" />
                        </div>
                        <h3 className="text-base font-extrabold text-[var(--esl-text-primary)]">{plan.name}</h3>
                        <p className="text-lg font-black mt-1" style={{ color: plan.color }}>{plan.price}</p>
                        <ul className="mt-3 space-y-1.5">
                          {plan.features.map(f => (
                            <li key={f} className="text-xs text-[var(--esl-text-muted)] flex items-center gap-2">
                              <Check className="w-3 h-3 text-[#10B981] shrink-0" /> {f}
                            </li>
                          ))}
                        </ul>
                        {isSelected && (
                          <div className="absolute top-4 right-4 w-5 h-5 rounded-full bg-[#E8242C] flex items-center justify-center">
                            <Check className="w-3 h-3 text-white" />
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                <p className="rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-4 py-3 text-xs text-[var(--esl-text-muted)]">
                  Дэлгүүр эхлээд <b>Үнэгүй</b> багцаар нээгдэнэ. Төлбөртэй багц сонгосон бол самбарын
                  &ldquo;Багц&rdquo; хэсгээс төлбөрөө баталгаажуулсны дараа идэвхжинэ. Нэмэлт (2 дахь) дэлгүүр
                  нээхэд Стандарт болон түүнээс дээш багц шаардлагатай.
                </p>

                {/* Review summary */}
                <div className="bg-[var(--esl-bg-card)] rounded-2xl border border-[var(--esl-border)] p-5 space-y-2 text-sm">
                  <h3 className="text-sm font-bold text-[var(--esl-text-primary)] mb-3">Шалгаж баталгаажуулна уу</h3>
                  {[
                    ['Төрөл', `${def.label}`],
                    ['Нэр', form.name],
                    ['URL', `eseller.mn/s/${form.slug}`],
                    ['Утас', form.phone],
                    ['Төлөвлөгөө', PLANS[selectedPlan].name + ' — ' + PLANS[selectedPlan].price],
                    ...(form.district ? [['Дүүрэг', form.district]] : []),
                    ...(entityType === 'pre_order' && form.sourceCountry ? [['Эх улс', form.sourceCountry]] : []),
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between py-2 border-b border-[var(--esl-border)]">
                      <span className="text-[var(--esl-text-muted)]">{label}</span>
                      <span className="font-semibold text-[var(--esl-text-primary)]">{value}</span>
                    </div>
                  ))}
                </div>

                <label className="flex items-start gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                    className="mt-1 rounded accent-[#E8242C]"
                  />
                  <span className="text-xs text-[var(--esl-text-muted)]">
                    <Link href="/terms" className="text-[#E8242C] no-underline">Үйлчилгээний нөхцөл</Link> болон <Link href="/privacy" className="text-[#E8242C] no-underline">нууцлалын бодлого</Link>-г зөвшөөрч байна.
                  </span>
                </label>
              </div>
            )}

          </motion.div>
        </AnimatePresence>

        {/* Navigation */}
        {submitError && (
          <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {submitError}
            {/багц/i.test(submitError) && (
              <Link href="/dashboard/store/package" className="mt-2 block font-bold text-[#E8242C] no-underline">Багц харах →</Link>
            )}
          </div>
        )}

        <div className="flex items-center justify-between mt-8">
          {step > 0 ? (
            <button onClick={() => setStep(s => s - 1)}
              className="text-sm text-[var(--esl-text-muted)] hover:text-[var(--esl-text-primary)] transition-colors bg-transparent border-none cursor-pointer">
              ← Өмнөх
            </button>
          ) : <span />}

          {step < 4 ? (
            <button onClick={() => canNext() && setStep(s => s + 1)} disabled={!canNext()}
              className={cn('flex items-center gap-1.5 px-8 py-3 rounded-xl text-sm font-bold transition border-none cursor-pointer',
                canNext() ? 'bg-[#E8242C] text-white hover:bg-[#CC0000]' : 'bg-[var(--esl-bg-elevated)] text-[var(--esl-text-muted)] cursor-not-allowed')}>
              Дараах <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button onClick={handleSubmit} disabled={!canSubmit()}
              className={cn('flex items-center gap-1.5 px-8 py-3 rounded-xl text-sm font-bold transition border-none',
                canSubmit() ? 'bg-[#E8242C] text-white hover:bg-[#CC0000] cursor-pointer' : 'bg-[var(--esl-bg-elevated)] text-[var(--esl-text-muted)] cursor-not-allowed')}>
              {submitting ? 'Илгээж байна...' : <><Sparkles className="w-4 h-4" /> Бүртгэл дуусгах</>}
            </button>
          )}
        </div>

        {step === 4 && (
          <p className="text-center text-xs text-[#555] mt-4">
            Одоохондоо үнэгүй эхлэх → Dashboard-аас дараа upgrade хийнэ
          </p>
        )}
      </div>
    </div>
  );
}

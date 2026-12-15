'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, Building2, Car, Check, ChevronRight, Home, Loader2, Megaphone, Package, Scissors, Shield } from 'lucide-react';
import { roleHome, useAuth } from '@/lib/auth';
import { ensureSlug, normalizeSlug } from '@/lib/slug';
import EsellerLogo from '@/components/shared/EsellerLogo';
import ImageUpload from '@/components/shared/ImageUpload';

/**
 * Дэлгүүр нээх — 3 энгийн зам:
 *  Бараа зарна (бэлэн / захиалгаар / дижитал) · Зар тавина (үл хөдлөх / барилга / авто) · Үйлчилгээ үзүүлнэ.
 * Өгөгдлийн төрлүүд (store, pre_order, digital, agent, company, auto_dealer, service) хэвээр — зөвхөн сонголт хялбар болсон.
 */
type Path = 'goods' | 'listing' | 'service';
type GoodsKind = 'store' | 'pre_order' | 'digital';
type ListingKind = 'agent' | 'company' | 'auto_dealer';

const PATHS: { key: Path | 'affiliate'; title: string; desc: string; Icon: React.ElementType; color: string }[] = [
  { key: 'goods', title: 'Бараа зарна', desc: 'Дэлгүүр, үйлдвэрлэгч, малчин, гар урлал, бөөний худалдаа — өөрийн сайттай, борлуулагчдаар заруулна', Icon: Package, color: '#E8242C' },
  { key: 'listing', title: 'Зар тавина', desc: 'Үл хөдлөх хөрөнгө, барилгын төсөл, автомашин', Icon: Home, color: '#6366F1' },
  { key: 'service', title: 'Үйлчилгээ үзүүлнэ', desc: 'Салон, засвар, хэвлэл, сургалт — цаг захиалгатай', Icon: Scissors, color: '#EC4899' },
  { key: 'affiliate', title: 'Дэлгүүргүйгээр орлого олно', desc: 'Бусдын барааг өөрийн холбоосоор зарж шимтгэл авна', Icon: Megaphone, color: '#16a34a' },
];

const GOODS_KINDS: { key: GoodsKind; label: string; hint: string }[] = [
  { key: 'store', label: 'Бэлэн бараа', hint: 'Нөөцөөсөө шууд хүргэнэ' },
  { key: 'pre_order', label: 'Захиалгаар ирдэг', hint: 'Гадаадаас, урьдчилгаатай' },
  { key: 'digital', label: 'Дижитал файл', hint: 'Татаж авах, лиценз' },
];
const SELLER_KINDS: { key: string; label: string }[] = [
  { key: 'shop', label: 'Дэлгүүр' },
  { key: 'producer', label: 'Үйлдвэрлэгч' },
  { key: 'herder', label: 'Малчин' },
  { key: 'craft', label: 'Гар урлал' },
  { key: 'wholesale', label: 'Бөөний худалдаа' },
];
const LISTING_KINDS: { key: ListingKind; label: string; Icon: React.ElementType }[] = [
  { key: 'agent', label: 'Үл хөдлөхийн агент', Icon: Home },
  { key: 'company', label: 'Барилгын компани', Icon: Building2 },
  { key: 'auto_dealer', label: 'Авто худалдаа', Icon: Car },
];
const PAY_BANKS = ['Хаан банк', 'Голомт банк', 'ХХБ', 'Төрийн банк', 'Хас банк', 'Капитрон банк', 'Ариг банк', 'Богд банк', 'М банк', 'Транс банк'];
const DISTRICTS = ['СБД', 'ЧД', 'БЗД', 'ХУД', 'СХД', 'БГД', 'НД', 'Хан-Уул', 'Налайх', 'Багануур', 'Багахангай'];
// Малчин, орон нутгийн үйлдвэрлэгчид — 21 аймаг
const AIMAGS = ['Архангай', 'Баян-Өлгий', 'Баянхонгор', 'Булган', 'Говь-Алтай', 'Говьсүмбэр', 'Дархан-Уул', 'Дорноговь', 'Дорнод', 'Дундговь', 'Завхан',
  'Орхон', 'Өвөрхангай', 'Өмнөговь', 'Сүхбаатар', 'Сэлэнгэ', 'Төв', 'Увс', 'Ховд', 'Хөвсгөл', 'Хэнтий'];

const input = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-page)] px-4 py-3 text-sm text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] placeholder:text-[var(--esl-text-muted)]';
const label = 'mb-1.5 block text-xs font-semibold text-[var(--esl-text-muted)]';

function publicEmail(email?: string | null): string {
  return email && !email.endsWith('@phone.eseller.mn') ? email : '';
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick}
      className={`cursor-pointer rounded-xl border px-3.5 py-2 text-left text-sm font-semibold transition ${active ? 'border-[#E8242C] bg-[rgba(232,36,44,0.08)] text-[var(--esl-text-primary)]' : 'border-[var(--esl-border)] bg-transparent text-[var(--esl-text-secondary)] hover:border-[var(--esl-text-muted)]'}`}>
      {children}
    </button>
  );
}

export default function BecomeSellerPage() {
  const { user, isLoggedIn, login } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [path, setPath] = useState<Path | null>(null);
  const [goodsKind, setGoodsKind] = useState<GoodsKind>('store');
  const [listingKind, setListingKind] = useState<ListingKind>('agent');
  const [sellerKind, setSellerKind] = useState('shop');
  const [agree, setAgree] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ next: string; host: string } | null>(null);
  const [form, setForm] = useState({
    name: '', slug: '', phone: '', email: '', description: '', address: '', district: '',
    sourceCountry: '', deliveryDays: '',
    regNumber: '', registrationDocUrl: '', deliveryDaysUB: '', deliveryDaysAimag: '',
    payBank: '', payAccount: '', payHolder: '',
  });
  const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));

  useEffect(() => {
    if (isLoggedIn === false) router.push('/login?redirect=/become-seller');
  }, [isLoggedIn, router]);

  useEffect(() => {
    if (!user) return;
    setForm((f) => ({ ...f, phone: f.phone || user.phone || '', email: f.email || publicEmail(user.email) }));
  }, [user]);

  const entityType = path === 'goods' ? goodsKind : path === 'listing' ? listingKind : 'service';
  const isShop = path === 'goods';
  const slug = ensureSlug(form.slug || form.name, 'shop');
  const phoneOk = form.phone.replace(/\D/g, '').length >= 8;
  const infoOk = form.name.trim().length >= 2 && phoneOk && slug.length >= 3 && agree;

  const onName = (name: string) => setForm((f) => ({
    ...f,
    name,
    slug: !f.slug || f.slug === normalizeSlug(f.name) ? normalizeSlug(name) : f.slug,
  }));

  async function create() {
    setSubmitting(true);
    setError('');
    try {
      const token = localStorage.getItem('token');
      if (!token) { router.push('/login?redirect=/become-seller'); return; }
      const res = await fetch('/api/entities/register', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          entityType,
          plan: 'free',
          createNew: new URLSearchParams(window.location.search).get('new') === '1',
          name: form.name.trim(),
          slug,
          phone: form.phone.replace(/\D/g, ''),
          email: form.email || undefined,
          description: form.description,
          address: form.address || undefined,
          district: form.district || undefined,
          sellerKind: isShop ? sellerKind : undefined,
          ...(goodsKind === 'pre_order' && isShop ? { sourceCountry: form.sourceCountry, deliveryDays: form.deliveryDays } : {}),
          regNumber: form.regNumber.trim() || undefined,
          registrationNumber: isShop ? form.regNumber.trim() || undefined : undefined,
          registrationDocUrl: isShop ? form.registrationDocUrl || undefined : undefined,
          deliveryDaysUB: isShop ? form.deliveryDaysUB || undefined : undefined,
          deliveryDaysAimag: isShop ? form.deliveryDaysAimag || undefined : undefined,
        }),
      });
      const payload = await res.json().catch(() => null);
      const data = payload?.data || payload;
      if (!res.ok || payload?.success === false) throw new Error(payload?.error || 'Бүртгэл амжилтгүй боллоо');
      if (data?.token && data?.user) login(data.token, data.user);
      if (form.payBank && form.payAccount.trim() && form.payHolder.trim()) {
        await fetch('/api/store/payment-info', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data?.token || token}` },
          body: JSON.stringify({ bankName: form.payBank, accountNumber: form.payAccount.trim(), accountHolder: form.payHolder.trim() }),
        }).catch(() => null);
      }
      setDone({ next: typeof data?.next === 'string' ? data.next : roleHome('seller'), host: `${slug}.eseller.mn` });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Бүртгэл амжилтгүй боллоо');
    } finally {
      setSubmitting(false);
    }
  }

  // ── Амжилттай: дараагийн бодит алхмууд ──
  if (done) {
    const steps = isShop
      ? [
          { t: 'Нөөцтэй бараагаа нэмэх', d: 'Зураг оруулахад AI нэр, тайлбарыг бөглөж өгнө. Нөөцтэй бараагүй дэлгүүр нийтэд харагдахгүй.', href: '/dashboard/store/products', cta: 'Бараа нэмэх' },
          { t: 'Итгэлийн шаардлагаа гүйцээх', d: 'Хангасны дараа борлуулагчид таны барааг Монгол даяар зарж эхэлнэ.', href: '/dashboard/store/trust', cta: 'Шалгах' },
          { t: 'Сайтаа чимэх', d: 'Лого, өнгө, нүүр зураг, бидний тухай — AI-аар нэг товчоор.', href: '/dashboard/store/settings', cta: 'Тохируулах' },
        ]
      : [{ t: path === 'service' ? 'Үйлчилгээгээ нэмэх' : 'Анхны зараа нэмэх', d: 'Зар, үйлчилгээгүй профайл нийтийн жагсаалтад гарахгүй.', href: done.next, cta: 'Эхлэх' }];
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--esl-bg-page)] px-4 py-10">
        <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
          className="w-full max-w-lg rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-7">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-[rgba(16,185,129,0.15)]"><Check className="h-7 w-7 text-[#10B981]" /></div>
          <h1 className="m-0 text-xl font-black text-[var(--esl-text-primary)]">{form.name} нээгдлээ!</h1>
          {isShop && <p className="m-0 mt-1 font-mono text-sm text-[#10B981]">{done.host}</p>}
          <p className="mb-5 mt-2 text-sm text-[var(--esl-text-muted)]">Худалдан авагчдад харагдаж эхлэхийн тулд:</p>
          <ol className="m-0 list-none space-y-3 p-0">
            {steps.map((s, i) => (
              <li key={s.t} className="flex items-start gap-3 rounded-xl border border-[var(--esl-border)] p-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#E8242C] text-xs font-black text-white">{i + 1}</span>
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">{s.t}</p>
                  <p className="m-0 mt-0.5 text-xs leading-relaxed text-[var(--esl-text-muted)]">{s.d}</p>
                </div>
                <Link href={s.href} className="shrink-0 rounded-lg bg-[var(--esl-bg-elevated)] px-3 py-1.5 text-xs font-bold text-[var(--esl-text-primary)] no-underline">{s.cta}</Link>
              </li>
            ))}
          </ol>
        </motion.div>
      </div>
    );
  }

  const titles = ['Юу хийх вэ?', 'Үндсэн мэдээлэл', isShop ? 'Итгэл ба орлого' : 'Баталгаажуулалт'];

  return (
    <div className="min-h-screen bg-[var(--esl-bg-page)]">
      <nav className="flex h-14 items-center border-b border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-4">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between">
          <Link href="/" className="flex items-center gap-2 no-underline">
            <EsellerLogo size={22} />
            <span className="text-base font-black text-[var(--esl-text-primary)]">eseller<span className="text-[#E8242C]">.mn</span></span>
          </Link>
          <span className="text-xs text-[var(--esl-text-muted)]">Үнэгүй · 2 минут</span>
        </div>
      </nav>

      <main className="mx-auto max-w-2xl px-4 py-8">
        <div className="mb-6 flex gap-1.5">
          {titles.map((_, i) => <div key={i} className={`h-1.5 flex-1 rounded-full ${i <= step ? 'bg-[#E8242C]' : 'bg-[var(--esl-border)]'}`} />)}
        </div>
        <h1 className="m-0 mb-5 text-center text-2xl font-black text-[var(--esl-text-primary)]">{titles[step]}</h1>

        {/* 1. Зам */}
        {step === 0 && (
          <div className="grid gap-3">
            {PATHS.map((p) => (
              <button key={p.key} type="button"
                onClick={() => { if (p.key === 'affiliate') { router.push('/become-affiliate'); return; } setPath(p.key); setStep(1); }}
                className="flex cursor-pointer items-center gap-4 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-5 text-left transition hover:border-[var(--esl-text-muted)]">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: p.color }}><p.Icon size={22} /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-extrabold text-[var(--esl-text-primary)]">{p.title}</span>
                  <span className="mt-0.5 block text-sm text-[var(--esl-text-muted)]">{p.desc}</span>
                </span>
                <ChevronRight className="shrink-0 text-[var(--esl-text-muted)]" />
              </button>
            ))}
          </div>
        )}

        {/* 2. Мэдээлэл */}
        {step === 1 && path && (
          <div className="space-y-5 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
            {path === 'goods' && (
              <>
                <div>
                  <span className={label}>Та хэн бэ?</span>
                  <div className="flex flex-wrap gap-2">
                    {SELLER_KINDS.map((k) => <Chip key={k.key} active={sellerKind === k.key} onClick={() => setSellerKind(k.key)}>{k.label}</Chip>)}
                  </div>
                </div>
                <div>
                  <span className={label}>Ямар бараа зарах вэ?</span>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {GOODS_KINDS.map((k) => (
                      <Chip key={k.key} active={goodsKind === k.key} onClick={() => setGoodsKind(k.key)}>
                        {k.label}<span className="block text-[11px] font-normal text-[var(--esl-text-muted)]">{k.hint}</span>
                      </Chip>
                    ))}
                  </div>
                </div>
              </>
            )}
            {path === 'listing' && (
              <div>
                <span className={label}>Ямар зар?</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  {LISTING_KINDS.map((k) => (
                    <Chip key={k.key} active={listingKind === k.key} onClick={() => setListingKind(k.key)}>
                      <k.Icon size={15} className="mr-1.5 inline" />{k.label}
                    </Chip>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className={label}>{path === 'listing' && listingKind === 'agent' ? 'Овог нэр' : 'Нэр'} *</label>
              <input value={form.name} onChange={(e) => onName(e.target.value)} placeholder={isShop ? 'Жишээ: Говийн ноос' : 'Бизнесийн нэр'} className={input} />
            </div>
            <div>
              <label className={label}>Вэб сайтын хаяг</label>
              <div className="flex">
                <input value={form.slug || normalizeSlug(form.name)} onChange={(e) => set('slug', normalizeSlug(e.target.value))} className={`${input} rounded-r-none font-mono`} />
                <span className="flex items-center rounded-r-xl border border-l-0 border-[var(--esl-border)] bg-[var(--esl-bg-elevated)] px-3 text-xs text-[var(--esl-text-muted)]">.eseller.mn</span>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className={label}>Утас *</label>
                <input type="tel" value={form.phone} onChange={(e) => set('phone', e.target.value)} placeholder="9911 2233" className={input} />
              </div>
              <div>
                <label className={label}>Дүүрэг / аймаг</label>
                <select value={form.district} onChange={(e) => set('district', e.target.value)} className={`${input} cursor-pointer`}>
                  <option value="">Сонгох</option>
                  <optgroup label="Улаанбаатар">
                    {DISTRICTS.map((d) => <option key={d} value={d}>{d}</option>)}
                  </optgroup>
                  <optgroup label="Аймаг">
                    {AIMAGS.map((a) => <option key={a} value={a}>{a} аймаг</option>)}
                  </optgroup>
                </select>
              </div>
            </div>
            {path !== 'goods' || goodsKind !== 'digital' ? (
              <div>
                <label className={label}>Хаяг</label>
                <input value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Хороо, гудамж, байр — админ шалгаж баталгаажуулна" className={input} />
              </div>
            ) : null}
            {path === 'goods' && goodsKind === 'pre_order' && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className={label}>Хаанаас оруулдаг</label>
                  <select value={form.sourceCountry} onChange={(e) => set('sourceCountry', e.target.value)} className={`${input} cursor-pointer`}>
                    <option value="">Сонгох</option>
                    {['Хятад', 'Солонгос', 'Япон', 'АНУ', 'Турк', 'Герман', 'Их Британи'].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className={label}>Ирэх хугацаа (хоног)</label>
                  <input type="number" min={1} max={365} value={form.deliveryDays} onChange={(e) => set('deliveryDays', e.target.value)} placeholder="14" className={input} />
                </div>
              </div>
            )}
            <div>
              <label className={label}>Товч тайлбар</label>
              <textarea value={form.description} onChange={(e) => set('description', e.target.value.slice(0, 200))} rows={2} placeholder="Юу зардаг, юугаараа онцлог" className={input} />
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-sm text-[var(--esl-text-secondary)]">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#E8242C]" />
              <span>
                <Link href="/terms" target="_blank" className="font-semibold text-[#E8242C] no-underline">Үйлчилгээний нөхцөл</Link>,{' '}
                <Link href="/privacy" target="_blank" className="font-semibold text-[#E8242C] no-underline">нууцлалын бодлого</Link>,{' '}
                <Link href="/rules" target="_blank" className="font-semibold text-[#E8242C] no-underline">шударга байдлын дүрэм</Link>-ийг зөвшөөрч байна.
              </span>
            </label>
          </div>
        )}

        {/* 3. Итгэл ба орлого — заавал биш, алгасаж болно */}
        {step === 2 && path && (
          <div className="space-y-5 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-6">
            <p className="m-0 flex gap-2 rounded-xl border border-[#16A34A]/30 bg-[#16A34A]/5 p-3 text-xs leading-relaxed text-[var(--esl-text-secondary)]">
              <Shield size={16} className="mt-0.5 shrink-0 text-[#16A34A]" />
              Заавал биш — одоо алгасаад дараа самбараас бөглөж болно. Бөглөвөл худалдан авагч, борлуулагчид илүү хурдан итгэнэ.
            </p>
            <div>
              <label className={label}>{path === 'listing' && listingKind === 'agent' ? 'Регистр эсвэл зуучийн лиценз' : 'Регистр (компани 7 оронтой, иргэн УБ99112233)'}</label>
              <input value={form.regNumber} onChange={(e) => set('regNumber', e.target.value.toUpperCase())} className={`${input} uppercase`} />
            </div>
            {isShop && (
              <>
                <ImageUpload label="Гэрчилгээ эсвэл үнэмлэхний зураг" hint="Зөвхөн админд харагдана" value={form.registrationDocUrl}
                  onUpload={(url) => set('registrationDocUrl', url)} onRemove={() => set('registrationDocUrl', '')} />
                {goodsKind === 'store' && (
                  <div>
                    <span className={label}>Хэдэн хоногт хүргэх вэ (амлалт)</span>
                    <div className="grid grid-cols-2 gap-3">
                      <input type="number" min={1} max={30} value={form.deliveryDaysUB} onChange={(e) => set('deliveryDaysUB', e.target.value)} placeholder="Улаанбаатарт: 2" className={input} />
                      <input type="number" min={1} max={60} value={form.deliveryDaysAimag} onChange={(e) => set('deliveryDaysAimag', e.target.value)} placeholder="Орон нутагт: 5" className={input} />
                    </div>
                  </div>
                )}
              </>
            )}
            {path !== 'listing' && (
              <div>
                <span className={label}>Орлого хүлээн авах данс</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  <select value={form.payBank} onChange={(e) => set('payBank', e.target.value)} className={`${input} cursor-pointer`}>
                    <option value="">Банк</option>
                    {PAY_BANKS.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                  <input inputMode="numeric" value={form.payAccount} onChange={(e) => set('payAccount', e.target.value)} placeholder="Дансны дугаар" className={input} />
                  <input value={form.payHolder} onChange={(e) => set('payHolder', e.target.value)} placeholder="Эзэмшигчийн нэр" className={input} />
                </div>
              </div>
            )}
          </div>
        )}

        {error && <p className="mt-4 text-center text-sm font-semibold text-red-500">{error}</p>}

        {step > 0 && (
          <div className="mt-6 flex items-center justify-between gap-3">
            <button type="button" onClick={() => setStep(step - 1)} className="inline-flex cursor-pointer items-center gap-1 border-none bg-transparent text-sm font-semibold text-[var(--esl-text-muted)]">
              <ArrowLeft size={15} /> Буцах
            </button>
            {step === 1 ? (
              <button type="button" disabled={!infoOk} onClick={() => setStep(2)}
                className="inline-flex h-12 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#E8242C] px-6 text-sm font-bold text-white disabled:opacity-40">
                Үргэлжлүүлэх <ChevronRight size={16} />
              </button>
            ) : (
              <div className="flex gap-2">
                <button type="button" disabled={submitting} onClick={create}
                  className="h-12 cursor-pointer rounded-xl border border-[var(--esl-border)] bg-transparent px-4 text-sm font-semibold text-[var(--esl-text-secondary)] disabled:opacity-40">
                  Алгасаад нээх
                </button>
                <button type="button" disabled={submitting} onClick={create}
                  className="inline-flex h-12 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#E8242C] px-6 text-sm font-bold text-white disabled:opacity-40">
                  {submitting && <Loader2 size={15} className="animate-spin" />} Нээх
                </button>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}

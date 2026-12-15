'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download, Loader2, Megaphone, Share2, Sparkles, Wallet } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { formatPrice } from '@/lib/utils';
import { usePlatformFeePct } from '@/lib/hooks/usePlatformFee';

type LinkInfo = { link: string; code: string; clicks: number; orders: number; earned: number };

interface AffiliatePanelProps {
  productId: string;
  productName: string;
  /** Худалдах үнэ (хямдралтай бол хямдарсан үнэ) */
  price: number;
  /** Дэлгүүрийн тохируулсан шимтгэл % — борлуулагчид нээгээгүй бол undefined */
  rate?: number;
  /** Барааг оруулсан хэрэглэгч (эзэн өөрийн бараан дээр тохиргооны мэдээлэл харна) */
  ownerUserId?: string | null;
  image?: string;
  /** Эзэнд: бараа нээлттэй эсэх, шимтгэл, дэлгүүр итгэлийн шаардлага хангасан эсэх */
  setup?: { open: boolean; rate: number; shopReady: boolean };
}

const EARN = '#16a34a';

/** Ил тод тооцоо: худалдан авагч хэд төлж, хэнд хэд очих — тухайн барааны бодит үнэ, шимтгэлээр */
function MoneySplit({ price, rate, earn }: { price: number; rate: number; earn: number }) {
  const PLATFORM_RATE = usePlatformFeePct();
  const platform = Math.round((price * PLATFORM_RATE) / 100);
  const rows = [
    { k: 'Худалдан авагч төлнө', v: formatPrice(price), note: 'Таны холбоосоор орсон ч үнэ нэмэгдэхгүй' },
    { k: 'Таны шимтгэл', v: `+${formatPrice(earn)}`, note: `Үнийн ${rate}% — дэлгүүрийн орлогоос`, hl: true },
    { k: 'eseller', v: `≈ ${formatPrice(platform)}`, note: `${PLATFORM_RATE}%` },
    { k: 'Дэлгүүрт', v: `≈ ${formatPrice(Math.max(0, price - earn - platform))}`, note: '' },
  ];
  return (
    <details className="group rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-page)]">
      <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-xs font-semibold text-[var(--esl-text-secondary)] [&::-webkit-details-marker]:hidden">
        Мөнгө хэрхэн хуваагдах, хэзээ орох вэ?
        <span className="text-base leading-none transition group-open:rotate-45">+</span>
      </summary>
      <div className="border-t border-[var(--esl-border)] px-3 pb-3">
        <dl className="m-0 divide-y divide-[var(--esl-border)]">
          {rows.map((r) => (
            <div key={r.k} className="flex items-start justify-between gap-3 py-2">
              <div>
                <dt className="text-xs font-semibold text-[var(--esl-text-primary)]">{r.k}</dt>
                {r.note && <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">{r.note}</p>}
              </div>
              <dd className="m-0 shrink-0 text-sm font-black" style={{ color: r.hl ? EARN : 'var(--esl-text-primary)' }}>{r.v}</dd>
            </div>
          ))}
        </dl>
        <p className="m-0 mt-1 text-[11px] leading-relaxed text-[var(--esl-text-muted)]">
          Захиалга төлөгдмөгц шимтгэл самбарт тань &quot;хүлээгдэж буй&quot; гэж бүртгэгдэнэ. Бараа хүргэгдсэний дараа дэлгүүр таны банкны дансанд шилжүүлнэ.
          Хүргэлтийн төлбөрөөс шимтгэл тооцохгүй. Таны холбоосоор анх авсан хүн 12 сар таны хэрэглэгч — дараагийн худалдан авалтаас нь шимтгэлийн хагас танд.{' '}
          <Link href="/earn" className="font-semibold no-underline" style={{ color: EARN }}>Дэлгэрэнгүй →</Link>
        </p>
      </div>
    </details>
  );
}

function authHeaders(json = false): HeadersInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;
  return { ...(json ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
}

/**
 * Барааны хуудсан дээрх борлуулагчийн самбар — eseller-ийн гол функц.
 *  - Зочин/худалдан авагч: энэ барааг зарвал хэдийг олохыг харуулж, борлуулагч болгоно.
 *  - Борлуулагч: өөрийн холбоос, бодит товшилт/захиалга/орлого, хуулах, хуваалцах, зураг, AI пост.
 *  - Барааны эзэн: борлуулагчдад нээсэн эсэх, шимтгэлээ харж засах.
 */
export default function AffiliatePanel({ productId, productName, price, rate, ownerUserId, image, setup }: AffiliatePanelProps) {
  const { user, isLoggedIn } = useAuth();
  const toast = useToast();
  const userId = (user as { id?: string; _id?: string } | null)?.id || (user as { _id?: string } | null)?._id || null;
  const isOwner = Boolean(userId && ownerUserId && userId === ownerUserId);
  const isOperator = isLoggedIn && canSeeAffiliateSalesTools(user?.role);
  const earn = rate ? Math.round((price * rate) / 100) : 0;

  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
  const [store, setStore] = useState<{ url: string; inStore: boolean } | null>(null);
  const [needJoin, setNeedJoin] = useState('');
  const [copied, setCopied] = useState<string | null>(null);
  const [posts, setPosts] = useState<string[]>([]);
  const [postLoading, setPostLoading] = useState(false);

  useEffect(() => {
    if (!isOperator || !rate || isOwner) return;
    let alive = true;
    fetch(`/api/affiliate/product-link?productId=${productId}`, { headers: authHeaders(), credentials: 'include' })
      .then((r) => r.json())
      .then((b) => {
        if (!alive) return;
        const d = b?.data;
        if (d && d.approved === false) {
          setNeedJoin(d.kyc === 'pending'
            ? 'Таны өргөдөл хянагдаж байна — батлагдмагц холбоосоо авна'
            : d.kyc === 'rejected'
              ? 'Өргөдөл буцаагдсан — засаад дахин илгээнэ үү'
              : 'Эхлээд борлуулагчийн өргөдлөө бөглөнө үү (утас, регистр, данс)');
          return;
        }
        if (d?.store) setStore(d.store);
        if (d?.link) setInfo({ link: d.link, code: d.code, clicks: d.clicks || 0, orders: d.orders || 0, earned: d.earned || 0 });
      })
      .catch(() => {})
      .finally(() => alive && setChecked(true));
    return () => { alive = false; };
  }, [isOperator, rate, isOwner, productId]);

  const createLink = useCallback(async () => {
    setLoading(true);
    setNeedJoin('');
    try {
      const res = await fetch('/api/affiliate/start', {
        method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ productId }),
      });
      const b = await res.json().catch(() => null);
      const d = b?.data ?? b;
      if (res.ok && d?.link) {
        setInfo({ link: d.link, code: d.code, clicks: 0, orders: 0, earned: 0 });
        setStore((s) => (s ? { ...s, inStore: true } : s));
        toast.show('Таны дэлгүүрт нэмэгдэж, холбоос бэлэн боллоо', 'ok');
      } else if (res.status === 403) {
        setNeedJoin(b?.error || 'Борлуулагчаар бүртгүүлэх шаардлагатай');
      } else {
        toast.show(b?.error || 'Холбоос үүсгэж чадсангүй', 'error');
      }
    } catch {
      toast.show('Сервертэй холбогдож чадсангүй', 'error');
    } finally {
      setLoading(false);
    }
  }, [productId, toast]);

  const [storeBusy, setStoreBusy] = useState(false);
  const toggleStore = useCallback(async () => {
    if (!store) return;
    setStoreBusy(true);
    try {
      const res = store.inStore
        ? await fetch(`/api/affiliate/my-store?productId=${productId}`, { method: 'DELETE', credentials: 'include', headers: authHeaders() })
        : await fetch('/api/affiliate/start', { method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ productId }) });
      if (res.ok) setStore({ ...store, inStore: !store.inStore });
      else toast.show('Өөрчилж чадсангүй', 'error');
    } finally {
      setStoreBusy(false);
    }
  }, [store, productId, toast]);

  const copy = useCallback(async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied((k) => (k === key ? null : k)), 1600);
    } catch {
      toast.show('Хуулж чадсангүй — гараар сонгоод хуулна уу', 'error');
    }
  }, [toast]);

  const share = useCallback(async () => {
    if (!info) return;
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      await nav.share({ title: productName, text: `${productName} — ${formatPrice(price)}`, url: info.link }).catch(() => {});
    } else {
      copy(info.link, 'link');
    }
  }, [info, productName, price, copy]);

  const downloadImage = useCallback(async () => {
    if (!image) return;
    try {
      const res = await fetch(image, { mode: 'cors' });
      if (!res.ok) throw new Error();
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${productName.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || 'baraa'}.${(blob.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.open(image, '_blank', 'noopener');
    }
  }, [image, productName]);

  const writePost = useCallback(async () => {
    setPostLoading(true);
    try {
      const res = await fetch('/api/ai/affiliate-post', {
        method: 'POST', credentials: 'include', headers: authHeaders(true), body: JSON.stringify({ productId }),
      });
      const b = await res.json().catch(() => null);
      if (res.ok && Array.isArray(b?.data?.posts)) setPosts(b.data.posts);
      else toast.show(b?.error || 'AI пост бичиж чадсангүй', 'error');
    } catch {
      toast.show('Сервертэй холбогдож чадсангүй', 'error');
    } finally {
      setPostLoading(false);
    }
  }, [productId, toast]);

  // ── Барааны эзэн ───────────────────────────────────────────
  if (isOwner) {
    const ownRate = setup?.rate || rate || 0;
    const ownEarn = Math.round((price * ownRate) / 100);
    return (
      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]">
          <Megaphone size={16} style={{ color: EARN }} /> Борлуулагчид
        </p>
        {setup && !setup.shopReady ? (
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Таны дэлгүүр итгэлийн шаардлагаа (нөөцтэй бараа, байршил, хүргэлтийн хугацаа, escrow, регистр) бүрэн хангаагүй тул бараа тань борлуулагчдад <b className="text-[var(--esl-text-primary)]">харагдахгүй</b> байна.
          </p>
        ) : setup?.open || rate ? (
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Энэ бараа борлуулагчдад <b className="text-[var(--esl-text-primary)]">{ownRate}%</b> шимтгэлээр нээлттэй — нэг ширхэг заруулахад борлуулагч <b style={{ color: EARN }}>{formatPrice(ownEarn)}</b> авна.
          </p>
        ) : (
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Борлуулагчдад нээвэл олон хүн өөрийн Facebook, чатаар таны барааг зарж өгнө. Шимтгэлийг зөвхөн зарагдсан үед төлнө.
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          {setup && !setup.shopReady && (
            <Link href="/dashboard/store/trust" className="inline-flex h-9 items-center rounded-xl px-3.5 text-sm font-semibold text-white no-underline" style={{ background: EARN }}>
              Шаардлагаа хангах
            </Link>
          )}
          <Link href="/dashboard/store/products" className="inline-flex h-9 items-center rounded-xl border border-[var(--esl-border)] px-3.5 text-sm font-semibold text-[var(--esl-text-primary)] no-underline hover:border-[var(--esl-text-muted)]">
            {setup?.open || rate ? 'Шимтгэл өөрчлөх' : 'Борлуулагчдад нээх'}
          </Link>
        </div>
      </div>
    );
  }

  if (!rate) return null;

  // ── Зочин / худалдан авагч / бүртгэлгүй борлуулагч ──────────
  const joinHref = `/become-affiliate?next=${encodeURIComponent(`/product/${productId}`)}`;
  if (!isOperator || needJoin) {
    return (
      <div className="overflow-hidden rounded-2xl border" style={{ borderColor: `${EARN}66` }}>
        <div className="px-4 pb-3 pt-4" style={{ background: `${EARN}12` }}>
          <p className="m-0 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide" style={{ color: EARN }}>
            <Wallet size={14} /> Хүн бүрт нээлттэй орлого
          </p>
          <p className="m-0 mt-1 text-xl font-black leading-tight text-[var(--esl-text-primary)]">
            Энэ барааг зараад <span style={{ color: EARN }}>{formatPrice(earn)}</span> ол
          </p>
          <p className="m-0 mt-1 text-xs leading-snug text-[var(--esl-text-muted)]">
            {needJoin || `Дэлгүүр, бараа нөөц хэрэггүй. Холбоосоо хуваалцаад, түүгээр захиалсан хүн бүрээс ${rate}% шимтгэл.`}
          </p>
        </div>
        <div className="space-y-3 bg-[var(--esl-bg-card)] p-4">
          <ol className="m-0 grid list-none grid-cols-3 gap-2 p-0 text-center">
            {['Өргөдөл бөглө', 'Холбоосоо хуваалц', 'Шимтгэлээ ав'].map((t, i) => (
              <li key={t} className="rounded-xl border border-[var(--esl-border)] px-1.5 py-2">
                <span className="mx-auto flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-black text-white" style={{ background: EARN }}>{i + 1}</span>
                <span className="mt-1 block text-[11px] font-semibold leading-tight text-[var(--esl-text-secondary)]">{t}</span>
              </li>
            ))}
          </ol>
          <Link href={joinHref} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl text-sm font-bold text-white no-underline" style={{ background: EARN }}>
            <Megaphone size={16} /> {needJoin ? 'Өргөдлийн төлөв харах' : 'Борлуулагч болох — үнэгүй'}
          </Link>
          <MoneySplit price={price} rate={rate} earn={earn} />
        </div>
      </div>
    );
  }

  // ── Борлуулагч ─────────────────────────────────────────────
  return (
    <div className="overflow-hidden rounded-2xl border" style={{ borderColor: `${EARN}66` }}>
      <div className="flex items-start justify-between gap-3 px-4 pb-3 pt-4" style={{ background: `${EARN}12` }}>
        <div className="min-w-0">
          <p className="m-0 text-xs font-bold uppercase tracking-wide" style={{ color: EARN }}>Борлуулагчийн самбар</p>
          <p className="m-0 mt-1 text-xl font-black leading-tight text-[var(--esl-text-primary)]">
            Нэг борлуулалтаас <span style={{ color: EARN }}>{formatPrice(earn)}</span>
          </p>
          <p className="m-0 mt-1 text-xs leading-snug text-[var(--esl-text-muted)]">
            Шимтгэл {rate}% · Таны холбоосоор орсон хүн 30 хоногийн дотор захиалбал танд бүртгэгдэнэ
          </p>
        </div>
        <Megaphone size={22} className="shrink-0" style={{ color: EARN }} />
      </div>

      <div className="space-y-3 bg-[var(--esl-bg-card)] p-4">
        {!checked ? (
          <div className="flex h-11 items-center justify-center text-[var(--esl-text-muted)]"><Loader2 size={18} className="animate-spin" /></div>
        ) : !info ? (
          <button type="button" onClick={createLink} disabled={loading}
            className="flex h-12 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border-none text-sm font-bold text-white disabled:opacity-60"
            style={{ background: EARN }}>
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={16} />} Миний дэлгүүрт нэмж зарах
          </button>
        ) : (
          <>
            <div className="grid grid-cols-3 divide-x divide-[var(--esl-border)] rounded-xl border border-[var(--esl-border)] text-center">
              {[
                { label: 'Товшилт', value: info.clicks.toLocaleString('en-US') },
                { label: 'Захиалга', value: info.orders.toLocaleString('en-US') },
                { label: 'Олсон', value: formatPrice(info.earned) },
              ].map((s) => (
                <div key={s.label} className="px-2 py-2.5">
                  <p className="m-0 text-base font-black text-[var(--esl-text-primary)]">{s.value}</p>
                  <p className="m-0 text-[11px] text-[var(--esl-text-muted)]">{s.label}</p>
                </div>
              ))}
            </div>

            {store && (
              <div className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs" style={{ background: `${EARN}12` }}>
                <span className="min-w-0 truncate text-[var(--esl-text-secondary)]">
                  {store.inStore ? '✓ Таны дэлгүүрт байгаа · ' : 'Дэлгүүрт тань байхгүй · '}
                  <a href={store.url} target="_blank" rel="noopener noreferrer" className="font-semibold no-underline" style={{ color: EARN }}>{store.url.replace('https://', '')}</a>
                </span>
                <button type="button" onClick={toggleStore} disabled={storeBusy}
                  className="shrink-0 cursor-pointer border-none bg-transparent p-0 text-xs font-semibold text-[var(--esl-text-muted)] underline disabled:opacity-50">
                  {store.inStore ? 'Хасах' : 'Буцааж нэмэх'}
                </button>
              </div>
            )}

            <div className="flex items-center gap-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-page)] p-1.5 pl-3">
              <span className="min-w-0 flex-1 truncate font-mono text-sm text-[var(--esl-text-primary)]">{info.link.replace('https://', '')}</span>
              <button type="button" onClick={() => copy(info.link, 'link')}
                className="flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border-none px-3 text-xs font-bold text-white" style={{ background: EARN }}>
                {copied === 'link' ? <Check size={14} /> : <Copy size={14} />} {copied === 'link' ? 'Хуулсан' : 'Хуулах'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <a href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(info.link)}`} target="_blank" rel="noopener noreferrer"
                className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-[var(--esl-border)] text-xs font-semibold text-[var(--esl-text-primary)] no-underline hover:border-[var(--esl-text-muted)]">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21h2.9z"/></svg> Facebook
              </a>
              <button type="button" onClick={share}
                className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent text-xs font-semibold text-[var(--esl-text-primary)] hover:border-[var(--esl-text-muted)]">
                <Share2 size={15} /> Хуваалцах
              </button>
              <button type="button" onClick={downloadImage} disabled={!image}
                className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--esl-border)] bg-transparent text-xs font-semibold text-[var(--esl-text-primary)] hover:border-[var(--esl-text-muted)] disabled:opacity-50">
                <Download size={15} /> Зураг
              </button>
            </div>

            {posts.length === 0 ? (
              <button type="button" onClick={writePost} disabled={postLoading}
                className="flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed bg-transparent text-sm font-semibold disabled:opacity-60"
                style={{ borderColor: `${EARN}88`, color: EARN }}>
                {postLoading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                {postLoading ? 'AI бичиж байна…' : 'AI-аар пост бичүүлэх'}
              </button>
            ) : (
              <div className="space-y-2">
                {posts.map((p, i) => {
                  const full = `${p}\n\n👉 ${info.link}`;
                  return (
                    <div key={i} className="rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-page)] p-3">
                      <p className="m-0 whitespace-pre-line text-[13px] leading-relaxed text-[var(--esl-text-secondary)]">{p}</p>
                      <p className="m-0 mt-1 truncate text-[13px] font-semibold" style={{ color: EARN }}>👉 {info.link}</p>
                      <button type="button" onClick={() => copy(full, `post${i}`)}
                        className="mt-2 flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border-none px-3 text-xs font-bold text-white" style={{ background: EARN }}>
                        {copied === `post${i}` ? <Check size={13} /> : <Copy size={13} />} {copied === `post${i}` ? 'Хуулсан' : 'Холбоостой нь хуулах'}
                      </button>
                    </div>
                  );
                })}
                <button type="button" onClick={writePost} disabled={postLoading}
                  className="cursor-pointer border-none bg-transparent p-0 text-xs font-semibold text-[var(--esl-text-muted)] underline disabled:opacity-60">
                  {postLoading ? 'Бичиж байна…' : 'Өөр хувилбар бичүүлэх'}
                </button>
              </div>
            )}
          </>
        )}

        <MoneySplit price={price} rate={rate} earn={earn} />

        <Link href="/dashboard/affiliate" className="block text-center text-xs font-semibold text-[var(--esl-text-muted)] no-underline hover:text-[var(--esl-text-primary)]">
          Бүх холбоос, орлогоо харах →
        </Link>
      </div>
    </div>
  );
}

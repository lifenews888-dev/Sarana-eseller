'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, Copy, Download, Loader2, Megaphone, Share2, Sparkles, Wallet } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { useToast } from '@/components/shared/Toast';
import { canSeeAffiliateSalesTools } from '@/lib/affiliate-permissions';
import { formatPrice } from '@/lib/utils';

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
}

const EARN = '#16a34a';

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
export default function AffiliatePanel({ productId, productName, price, rate, ownerUserId, image }: AffiliatePanelProps) {
  const { user, isLoggedIn } = useAuth();
  const toast = useToast();
  const userId = (user as { id?: string; _id?: string } | null)?.id || (user as { _id?: string } | null)?._id || null;
  const isOwner = Boolean(userId && ownerUserId && userId === ownerUserId);
  const isOperator = isLoggedIn && canSeeAffiliateSalesTools(user?.role);
  const earn = rate ? Math.round((price * rate) / 100) : 0;

  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [checked, setChecked] = useState(false);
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
        toast.show('Таны холбоос бэлэн боллоо', 'ok');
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
    return (
      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]">
          <Megaphone size={16} style={{ color: EARN }} /> Борлуулагчид
        </p>
        {rate ? (
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Энэ бараа борлуулагчдад <b className="text-[var(--esl-text-primary)]">{rate}%</b> шимтгэлээр нээлттэй — нэг ширхэг заруулахад борлуулагч <b style={{ color: EARN }}>{formatPrice(earn)}</b> авна.
          </p>
        ) : (
          <p className="m-0 mt-1.5 text-sm leading-relaxed text-[var(--esl-text-secondary)]">
            Борлуулагчдад нээвэл олон хүн өөрийн Facebook, чатаар таны барааг зарж өгнө. Шимтгэлийг зөвхөн зарагдсан үед төлнө.
          </p>
        )}
        <Link href="/dashboard/store/products" className="mt-3 inline-flex h-9 items-center rounded-xl border border-[var(--esl-border)] px-3.5 text-sm font-semibold text-[var(--esl-text-primary)] no-underline hover:border-[var(--esl-text-muted)]">
          {rate ? 'Шимтгэл өөрчлөх' : 'Борлуулагчдад нээх'}
        </Link>
      </div>
    );
  }

  if (!rate) return null;

  // ── Зочин / худалдан авагч / бүртгэлгүй борлуулагч ──────────
  const joinHref = `/become-affiliate?next=${encodeURIComponent(`/product/${productId}`)}`;
  if (!isOperator || needJoin) {
    return (
      <div className="flex items-center gap-3 rounded-2xl border p-3.5" style={{ borderColor: `${EARN}55`, background: `${EARN}10` }}>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: EARN }}>
          <Wallet size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">Энэ барааг зараад {formatPrice(earn)} ол</p>
          <p className="m-0 text-xs leading-snug text-[var(--esl-text-muted)]">
            {needJoin ? 'Борлуулагчийн эрхээ нээгээд холбоосоо аваарай' : `Борлуулалт бүрээс ${rate}% шимтгэл · Дэлгүүр нээх шаардлагагүй`}
          </p>
        </div>
        <Link href={joinHref} className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold text-white no-underline" style={{ background: EARN }}>
          Борлуулагч болох
        </Link>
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
            {loading ? <Loader2 size={16} className="animate-spin" /> : <Megaphone size={16} />} Миний борлуулах холбоосыг авах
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

        <Link href="/dashboard/affiliate" className="block text-center text-xs font-semibold text-[var(--esl-text-muted)] no-underline hover:text-[var(--esl-text-primary)]">
          Бүх холбоос, орлогоо харах →
        </Link>
      </div>
    </div>
  );
}

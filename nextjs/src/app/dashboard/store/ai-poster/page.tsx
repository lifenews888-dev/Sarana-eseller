'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Sparkles, ImageIcon, Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { useAuth } from '@/lib/auth';
import { SellerProductsAPI as ProductsAPI, type Product } from '@/lib/api';
import { canOptimizeImage, optimizedImageUrl } from '@/lib/optimized-image';

/*
 * AI постер — бодит PNG үүсгэнэ.
 * Зураг: таны барааны зураг + мэргэжлийн загвар (хөтөч дээр canvas-аар зурна, нэмэлт зардалгүй).
 * Текст: Claude 3 хувилбар бичнэ (/api/ai/poster-copy), гараар засаж болно.
 * Өмнө нь 2 секундын setTimeout-ын дараа CSS загвар харуулдаг "хуурамч AI" байв.
 */

type FormatId = 'square' | 'portrait' | 'story' | 'landscape';
const FORMATS: { id: FormatId; name: string; hint: string; w: number; h: number }[] = [
  { id: 'square', name: 'Пост', hint: '1080×1080 · FB/IG', w: 1080, h: 1080 },
  { id: 'portrait', name: 'Портрет', hint: '1080×1350 · IG feed', w: 1080, h: 1350 },
  { id: 'story', name: 'Story', hint: '1080×1920 · Story/Reels', w: 1080, h: 1920 },
  { id: 'landscape', name: 'Зар', hint: '1200×628 · FB зар', w: 1200, h: 628 },
];

type TemplateId = 'clean' | 'bold' | 'dark' | 'sale';
const TEMPLATES: { id: TemplateId; name: string; swatch: string }[] = [
  { id: 'clean', name: 'Цэвэр', swatch: 'linear-gradient(135deg,#ffffff,#f1f1f4)' },
  { id: 'bold', name: 'Тод', swatch: 'linear-gradient(135deg,#E8242C,#9F1239)' },
  { id: 'dark', name: 'Премиум', swatch: 'linear-gradient(135deg,#15151c,#2a2433)' },
  { id: 'sale', name: 'Урамшуулал', swatch: 'linear-gradient(135deg,#FFF4E5,#FFD8A8)' },
];

type Copy = { headline: string; sub: string; cta: string };

interface PosterData {
  img: HTMLImageElement | null;
  emoji: string;
  name: string;
  price: number;
  salePrice: number;
  copy: Copy;
  shopName: string;
  link: string;
}

const THEME: Record<TemplateId, { bg: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; text: string; muted: string; accent: string; card: string; ctaBg: string; ctaText: string }> = {
  clean: {
    bg: (ctx, w, h) => { ctx.fillStyle = '#FFFFFF'; ctx.fillRect(0, 0, w, h); },
    text: '#111114', muted: '#5B5B66', accent: '#E8242C', card: '#F3F3F6', ctaBg: '#E8242C', ctaText: '#FFFFFF',
  },
  bold: {
    bg: (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#E8242C'); g.addColorStop(1, '#9F1239'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); },
    text: '#FFFFFF', muted: 'rgba(255,255,255,0.82)', accent: '#FFE27A', card: '#FFFFFF', ctaBg: '#FFFFFF', ctaText: '#C41E25',
  },
  dark: {
    bg: (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#15151C'); g.addColorStop(1, '#2A2433'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); },
    text: '#FFFFFF', muted: 'rgba(255,255,255,0.7)', accent: '#F5C04E', card: '#22222C', ctaBg: '#F5C04E', ctaText: '#15151C',
  },
  sale: {
    bg: (ctx, w, h) => { const g = ctx.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#FFF4E5'); g.addColorStop(1, '#FFD8A8'); ctx.fillStyle = g; ctx.fillRect(0, 0, w, h); },
    text: '#2B1406', muted: '#7A4A22', accent: '#E8242C', card: '#FFFFFF', ctaBg: '#2B1406', ctaText: '#FFFFFF',
  },
};

const FONT = 'Inter, "Segoe UI", Arial, sans-serif';
const fmt = (n: number) => `${Math.round(n).toLocaleString('en-US')}₮`;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Үгээр таслан мөр болгоно; хэт олон мөр бол сүүлчийнхийг "…"-ээр тасална. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (last && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last}…`;
    return kept;
  }
  return lines;
}

function drawImageContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const r = Math.min(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * r;
  const dh = img.naturalHeight * r;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/**
 * Постерыг зурна. Эхлээд текстийн өндрийг хэмжиж, үлдсэн зайг зурагт өгнө —
 * ингэснээр ямар ч хэмжээнд текст, үнэ, товч таслагдахгүй. Текст багтахгүй бол фонтыг бага зэрэг жижигрүүлнэ.
 * Story (1080×1920)-д Instagram/Facebook-ийн дээд, доод 250px-ийн аюулгүй бүсийг хоосон үлдээнэ.
 */
function drawPoster(canvas: HTMLCanvasElement, W: number, H: number, tpl: TemplateId, d: PosterData) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const t = THEME[tpl];
  const landscape = W > H;
  const story = H / W > 1.6;
  const s = landscape ? H / 700 : W / 1080;
  const pad = (landscape ? 56 : 64) * s;
  const top = story ? 220 * s : pad;
  const bottom = story ? 230 * s : pad;
  const discount = d.salePrice > 0 && d.salePrice < d.price ? Math.round((1 - d.salePrice / d.price) * 100) : 0;
  const headline = d.copy.headline || d.name;
  const ctaText = d.copy.cta || 'Одоо захиалах';

  t.bg(ctx, W, H);

  // Текстийн баганын өргөн
  const tw = landscape ? W * 0.5 - pad * 1.5 : W - pad * 2;

  // ── Текстийн блокийг хэмжих (f — фонтын коэффициент) ──
  type Block = { f: number; hLines: string[]; subLines: string[]; height: number };
  const measure = (f: number, subMax: number): Block => {
    const hSize = (landscape ? 60 : 80) * s * f;
    ctx.font = `900 ${hSize}px ${FONT}`;
    const hLines = wrap(ctx, headline, tw, 2);
    const subSize = 34 * s * f;
    ctx.font = `500 ${subSize}px ${FONT}`;
    const subLines = d.copy.sub && subMax > 0 ? wrap(ctx, d.copy.sub, tw, subMax) : [];
    const price = d.price > 0 ? 68 * s * f * 1.2 + 10 * s : 0;
    const height = 30 * s * f + 22 * s
      + hLines.length * hSize * 1.08 + 12 * s
      + (subLines.length ? subLines.length * subSize * 1.32 + 14 * s : 0)
      + price + 26 * s + 80 * s * f;
    return { f, hLines, subLines, height };
  };

  // Зураг доод тал нь ядаж энэ хэмжээтэй байна
  const minImg = landscape ? 0 : (story ? 0.4 : 0.36) * H;
  const availText = landscape ? H - pad * 2 : H - top - bottom - 40 * s - minImg;
  let block = measure(1, 2);
  for (const [f, sub] of [[1, 1], [0.9, 1], [0.82, 1], [0.75, 0]] as const) {
    if (block.height <= availText) break;
    block = measure(f, sub);
  }
  const f = block.f;

  // ── Зургийн хэсэг ──
  const gap = 40 * s;
  const imgBox = landscape
    ? { x: W * 0.5 + pad * 0.25, y: pad, w: W * 0.5 - pad * 1.25, h: H - pad * 2 }
    : (() => {
        const maxH = H - top - bottom - gap - block.height;
        const h = Math.min(maxH, story ? H * 0.5 : maxH);
        return { x: pad, y: top, w: W - pad * 2, h };
      })();

  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.18)';
  ctx.shadowBlur = 40 * s;
  ctx.shadowOffsetY = 14 * s;
  roundRect(ctx, imgBox.x, imgBox.y, imgBox.w, imgBox.h, 36 * s);
  ctx.fillStyle = t.card;
  ctx.fill();
  ctx.restore();
  ctx.save();
  roundRect(ctx, imgBox.x, imgBox.y, imgBox.w, imgBox.h, 36 * s);
  ctx.clip();
  if (d.img) {
    // Зураг картаа дүүргэх (cover); маш урт/өргөн бол бүтнээр нь (contain) харуулна
    const ir = d.img.naturalWidth / d.img.naturalHeight;
    const br = imgBox.w / imgBox.h;
    if (ir / br > 0.8 && ir / br < 1.25) {
      const r = Math.max(imgBox.w / d.img.naturalWidth, imgBox.h / d.img.naturalHeight);
      const dw = d.img.naturalWidth * r;
      const dh = d.img.naturalHeight * r;
      ctx.drawImage(d.img, imgBox.x + (imgBox.w - dw) / 2, imgBox.y + (imgBox.h - dh) / 2, dw, dh);
    } else {
      const inset = 24 * s;
      drawImageContain(ctx, d.img, imgBox.x + inset, imgBox.y + inset, imgBox.w - inset * 2, imgBox.h - inset * 2);
    }
  } else {
    ctx.font = `${Math.min(imgBox.w, imgBox.h) * 0.45}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(d.emoji || '📦', imgBox.x + imgBox.w / 2, imgBox.y + imgBox.h / 2);
  }
  ctx.restore();

  // Хямдрал / шинэ тэмдэг
  if (discount || tpl === 'sale') {
    const r = 86 * s;
    const cx = imgBox.x + imgBox.w - r * 0.7;
    const cy = imgBox.y + r * 0.7;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = tpl === 'bold' ? '#111114' : '#E8242C';
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${(discount ? 50 : 38) * s}px ${FONT}`;
    ctx.fillText(discount ? `-${discount}%` : 'ШИНЭ', cx, cy + 2 * s);
  }

  // ── Текст ──
  const tx = pad;
  let y = landscape ? pad + Math.max(0, (H - pad * 2 - block.height) / 2) : imgBox.y + imgBox.h + gap;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';

  ctx.fillStyle = t.accent;
  ctx.font = `800 ${30 * s * f * 0.9}px ${FONT}`;
  ctx.fillText((d.shopName || 'eseller.mn').toUpperCase().slice(0, 40), tx, y);
  y += 30 * s * f + 22 * s;

  const hSize = (landscape ? 60 : 80) * s * f;
  ctx.fillStyle = t.text;
  ctx.font = `900 ${hSize}px ${FONT}`;
  for (const line of block.hLines) { ctx.fillText(line, tx, y); y += hSize * 1.08; }
  y += 12 * s;

  if (block.subLines.length) {
    const subSize = 34 * s * f;
    ctx.fillStyle = t.muted;
    ctx.font = `500 ${subSize}px ${FONT}`;
    for (const line of block.subLines) { ctx.fillText(line, tx, y); y += subSize * 1.32; }
    y += 14 * s;
  }

  if (d.price > 0) {
    const big = 68 * s * f;
    ctx.fillStyle = t.text;
    ctx.font = `900 ${big}px ${FONT}`;
    const now = fmt(discount ? d.salePrice : d.price);
    ctx.fillText(now, tx, y);
    if (discount) {
      const nowW = ctx.measureText(now).width;
      const old = fmt(d.price);
      ctx.font = `600 ${34 * s * f}px ${FONT}`;
      ctx.fillStyle = t.muted;
      const ox = tx + nowW + 22 * s;
      const oy = y + big * 0.38;
      ctx.fillText(old, ox, oy);
      const ow = ctx.measureText(old).width;
      ctx.strokeStyle = t.muted;
      ctx.lineWidth = 3 * s;
      ctx.beginPath(); ctx.moveTo(ox, oy + 18 * s * f); ctx.lineTo(ox + ow, oy + 18 * s * f); ctx.stroke();
    }
    y += big * 1.2 + 10 * s;
  }
  y += 26 * s;

  // Уриалга товч + холбоос
  const ctaH = 80 * s * f;
  ctx.font = `800 ${32 * s * f}px ${FONT}`;
  const ctaW = ctx.measureText(ctaText).width + 68 * s * f;
  roundRect(ctx, tx, y, ctaW, ctaH, ctaH / 2);
  ctx.fillStyle = t.ctaBg;
  ctx.fill();
  ctx.fillStyle = t.ctaText;
  ctx.textBaseline = 'middle';
  ctx.fillText(ctaText, tx + 34 * s * f, y + ctaH / 2 + 1 * s);

  ctx.fillStyle = t.muted;
  ctx.font = `600 ${25 * s * f}px ${FONT}`;
  const linkX = tx + ctaW + 24 * s;
  const right = landscape ? W * 0.5 - pad * 0.5 : W - pad;
  if (linkX + ctx.measureText(d.link).width <= right) {
    ctx.fillText(d.link, linkX, y + ctaH / 2 + 1 * s);
  } else if (!landscape && y + ctaH + 50 * s < H - 20 * s) {
    ctx.textBaseline = 'top';
    ctx.fillText(d.link, tx, y + ctaH + 18 * s);
  }
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    // Өөр домэйны зургийг canvas-д зурвал PNG татах боломжгүй болдог тул өөрийн /_next/image-ээр дамжуулна
    const url = canOptimizeImage(src) ? optimizedImageUrl(src, 1080) : src;
    if (!url.startsWith('/')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export default function AIPosterPage() {
  const toast = useToast();
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [productId, setProductId] = useState('');
  const [template, setTemplate] = useState<TemplateId>('clean');
  const [format, setFormat] = useState<FormatId>('square');
  const [copy, setCopy] = useState<Copy>({ headline: '', sub: '', cta: 'Одоо захиалах' });
  const [options, setOptions] = useState<Copy[]>([]);
  const [writing, setWriting] = useState(false);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const shopName = user?.store?.name || '';
  const slug = user?.store?.slug || '';
  const link = slug ? `eseller.mn/s/${slug}` : 'eseller.mn';
  const product = useMemo(() => products.find((p) => (p._id || p.id) === productId) || null, [products, productId]);

  useEffect(() => {
    ProductsAPI.list()
      .then((r) => {
        const list = r.products || [];
        setProducts(list);
        if (list[0]) setProductId(String(list[0]._id || list[0].id));
      })
      .catch(() => {})
      .finally(() => setLoadingProducts(false));
    // Кирилл үсгийн фонтыг canvas-д зурахаас өмнө ачаална
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (fonts) {
      Promise.all([fonts.load(`900 40px Inter`, 'Аа'), fonts.load(`500 40px Inter`, 'Аа'), fonts.load(`700 40px Inter`, 'Аа')])
        .catch(() => {})
        .finally(() => setFontsReady(true));
    } else setFontsReady(true);
  }, []);

  useEffect(() => {
    let alive = true;
    setOptions([]);
    setCopy({ headline: product?.name || '', sub: '', cta: 'Одоо захиалах' });
    loadImage(product?.images?.[0] || '').then((i) => { if (alive) setImg(i); });
    return () => { alive = false; };
  }, [product]);

  const data = useMemo<PosterData | null>(() => product ? {
    img,
    emoji: product.emoji || '📦',
    name: product.name,
    price: Number(product.price) || 0,
    salePrice: Number(product.salePrice) || 0,
    copy,
    shopName,
    link,
  } : null, [product, img, copy, shopName, link]);

  useEffect(() => {
    const f = FORMATS.find((x) => x.id === format)!;
    if (canvasRef.current && data) drawPoster(canvasRef.current, f.w, f.h, template, data);
  }, [data, template, format, fontsReady]);

  async function writeWithAI() {
    if (!product) return;
    setWriting(true);
    try {
      const token = localStorage.getItem('token');
      const res = await fetch('/api/ai/poster-copy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          name: product.name, description: product.description, price: product.price,
          salePrice: product.salePrice, shopName,
        }),
      });
      const j = await res.json().catch(() => ({}));
      if (!res.ok || !Array.isArray(j?.options) || !j.options.length) throw new Error(j?.error || 'AI текст бичиж чадсангүй');
      setOptions(j.options);
      setCopy(j.options[0]);
    } catch (e) {
      toast.show(e instanceof Error ? e.message : 'Алдаа гарлаа', 'error');
    } finally { setWriting(false); }
  }

  const download = useCallback(async (ids: FormatId[]) => {
    if (!data) return;
    for (const id of ids) {
      const f = FORMATS.find((x) => x.id === id)!;
      const c = document.createElement('canvas');
      drawPoster(c, f.w, f.h, template, data);
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) { toast.show('Зураг татах боломжгүй байна', 'error'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `eseller-${slug || 'poster'}-${f.w}x${f.h}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      await new Promise((r) => setTimeout(r, 300));
    }
  }, [data, template, slug, toast]);

  const current = FORMATS.find((x) => x.id === format)!;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-28 lg:pb-8">
      <div className="mb-5">
        <h1 className="m-0 flex items-center gap-2 text-xl font-black text-[var(--esl-text-primary)]">
          <Sparkles className="h-5 w-5 text-[#DB2777]" /> AI постер
        </h1>
        <p className="m-0 mt-1 text-sm text-[var(--esl-text-muted)]">
          Барааныхаа зургаар FB/IG-д бэлэн постер хийнэ. Текстийг AI бичнэ, та засаж болно. PNG-ээр татна.
        </p>
      </div>

      {loadingProducts ? (
        <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : products.length === 0 ? (
        <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-10 text-center">
          <ImageIcon className="mx-auto mb-3 h-10 w-10 text-[var(--esl-text-muted)]" />
          <p className="m-0 mb-4 text-sm text-[var(--esl-text-secondary)]">Постер хийхийн тулд эхлээд зурагтай бараа нэмнэ үү.</p>
          <Link href="/dashboard/store/products" className="inline-flex rounded-xl bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white no-underline">+ Бараа нэмэх</Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          {/* Урьдчилан харах */}
          <div className="order-1 lg:order-none">
            <div className="flex items-center justify-center rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-3 sm:p-6">
              <canvas
                ref={canvasRef}
                className="h-auto max-h-[70vh] w-auto max-w-full rounded-xl shadow-lg"
                style={{ aspectRatio: `${current.w} / ${current.h}` }}
              />
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <button onClick={() => download([format])} className="inline-flex items-center gap-2 rounded-xl border-none bg-[#E8242C] px-5 py-3 text-sm font-bold text-white cursor-pointer">
                <Download className="h-4 w-4" /> PNG татах ({current.w}×{current.h})
              </button>
              <button onClick={() => download(FORMATS.map((f) => f.id))} className="inline-flex items-center gap-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-5 py-3 text-sm font-bold text-[var(--esl-text-primary)] cursor-pointer">
                Бүх 4 хэмжээг татах
              </button>
            </div>
          </div>

          {/* Тохиргоо */}
          <div className="space-y-5">
            <section>
              <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">1. Бараа</label>
              <select value={productId} onChange={(e) => setProductId(e.target.value)}
                className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-3 text-sm text-[var(--esl-text-primary)]">
                {products.map((p) => <option key={p._id || p.id} value={p._id || p.id}>{p.name}</option>)}
              </select>
              {product && !product.images?.[0] && (
                <p className="m-0 mt-1.5 text-xs text-amber-600">Энэ бараанд зураг алга — зурагтай бол постер илүү сайн болно.</p>
              )}
            </section>

            <section>
              <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">2. Хэмжээ</label>
              <div className="grid grid-cols-2 gap-2">
                {FORMATS.map((f) => (
                  <button key={f.id} onClick={() => setFormat(f.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left cursor-pointer ${format === f.id ? 'border-[#E8242C] bg-[#E8242C]/10' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)]'}`}>
                    <div className="text-sm font-bold text-[var(--esl-text-primary)]">{f.name}</div>
                    <div className="text-[11px] text-[var(--esl-text-muted)]">{f.hint}</div>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">3. Загвар</label>
              <div className="grid grid-cols-4 gap-2">
                {TEMPLATES.map((t) => (
                  <button key={t.id} onClick={() => setTemplate(t.id)}
                    className={`rounded-xl border p-1.5 cursor-pointer bg-transparent ${template === t.id ? 'border-[#E8242C] ring-2 ring-[#E8242C]/30' : 'border-[var(--esl-border)]'}`}>
                    <div className="h-10 rounded-lg" style={{ background: t.swatch }} />
                    <div className="mt-1 text-[11px] font-semibold text-[var(--esl-text-primary)]">{t.name}</div>
                  </button>
                ))}
              </div>
            </section>

            <section>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-[var(--esl-text-secondary)]">4. Текст</label>
                <button onClick={writeWithAI} disabled={writing || !product}
                  className="inline-flex items-center gap-1 rounded-lg border-none bg-[#7C3AED] px-3 py-1.5 text-xs font-bold text-white cursor-pointer disabled:opacity-60">
                  {writing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {writing ? 'Бичиж байна…' : 'AI-аар бичих'}
                </button>
              </div>
              {options.length > 1 && (
                <div className="mb-2 flex flex-wrap gap-1.5">
                  {options.map((o, i) => (
                    <button key={i} onClick={() => setCopy(o)}
                      className={`rounded-full border px-3 py-1 text-xs cursor-pointer ${copy.headline === o.headline ? 'border-[#7C3AED] bg-[#7C3AED]/10 text-[#7C3AED]' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)] text-[var(--esl-text-secondary)]'}`}>
                      Хувилбар {i + 1}
                    </button>
                  ))}
                </div>
              )}
              <div className="space-y-2">
                <input value={copy.headline} onChange={(e) => setCopy({ ...copy, headline: e.target.value.slice(0, 40) })} placeholder="Гарчиг"
                  className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
                <input value={copy.sub} onChange={(e) => setCopy({ ...copy, sub: e.target.value.slice(0, 90) })} placeholder="Дэд мөр (заавал биш)"
                  className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
                <input value={copy.cta} onChange={(e) => setCopy({ ...copy, cta: e.target.value.slice(0, 24) })} placeholder="Товчны текст"
                  className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]" />
              </div>
              <p className="m-0 mt-2 text-[11px] text-[var(--esl-text-muted)]">
                Үнэ, хямдрал барааны мэдээллээс автоматаар орно. Доор нь дэлгүүрийн холбоос ({link}) харагдана.
              </p>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}

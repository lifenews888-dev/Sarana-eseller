'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Loader2, Sparkles } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import {
  FORMATS, TEMPLATES, drawPoster, loadPosterImage,
  type Copy, type FormatId, type PosterData, type TemplateId,
} from '@/lib/poster/draw';

export interface PosterProduct {
  name: string;
  price: number;
  salePrice?: number | null;
  description?: string | null;
  image?: string | null;
  emoji?: string | null;
}

/**
 * Постер хийх нэгдсэн хэсэг — дэлгүүрийн "AI постер" ба борлуулагчийн "Постер" хоёулаа ашиглана.
 * qrUrl өгвөл (борлуулагчийн холбоос) постер дээр QR код нэмэгдэнэ.
 */
export default function PosterStudio({
  product, shopName, linkText, qrUrl, filePrefix,
}: {
  product: PosterProduct;
  shopName: string;
  linkText: string;
  qrUrl?: string | null;
  filePrefix: string;
}) {
  const toast = useToast();
  const [template, setTemplate] = useState<TemplateId>('clean');
  const [format, setFormat] = useState<FormatId>('square');
  const [copy, setCopy] = useState<Copy>({ headline: product.name, sub: '', cta: 'Одоо захиалах' });
  const [options, setOptions] = useState<Copy[]>([]);
  const [writing, setWriting] = useState(false);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [qr, setQr] = useState<HTMLCanvasElement | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const fonts = (document as Document & { fonts?: FontFaceSet }).fonts;
    if (!fonts) { setFontsReady(true); return; }
    Promise.all(['900', '800', '600', '500'].map((w) => fonts.load(`${w} 40px Inter`, 'Аа')))
      .catch(() => {})
      .finally(() => setFontsReady(true));
  }, []);

  useEffect(() => {
    let alive = true;
    loadPosterImage(product.image || '').then((i) => { if (alive) setImg(i); });
    return () => { alive = false; };
  }, [product.image]);

  useEffect(() => {
    if (!qrUrl) { setQr(null); return; }
    const c = document.createElement('canvas');
    QRCode.toCanvas(c, qrUrl, { margin: 0, width: 360, errorCorrectionLevel: 'M' })
      .then(() => setQr(c))
      .catch(() => setQr(null));
  }, [qrUrl]);

  const data = useMemo<PosterData>(() => ({
    img,
    emoji: product.emoji || '📦',
    name: product.name,
    price: Number(product.price) || 0,
    salePrice: Number(product.salePrice) || 0,
    copy,
    shopName,
    link: linkText,
    qr,
  }), [img, product, copy, shopName, linkText, qr]);

  const current = FORMATS.find((f) => f.id === format)!;

  useEffect(() => {
    if (canvasRef.current) drawPoster(canvasRef.current, current.w, current.h, template, data);
  }, [data, template, current, fontsReady]);

  async function writeWithAI() {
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
    for (const id of ids) {
      const f = FORMATS.find((x) => x.id === id)!;
      const c = document.createElement('canvas');
      drawPoster(c, f.w, f.h, template, data);
      const blob: Blob | null = await new Promise((r) => c.toBlob(r, 'image/png'));
      if (!blob) { toast.show('Зураг татах боломжгүй байна', 'error'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${filePrefix}-${f.w}x${f.h}.png`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      await new Promise((r) => setTimeout(r, 300));
    }
  }, [data, template, filePrefix, toast]);

  const input = 'w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-2.5 text-sm text-[var(--esl-text-primary)]';

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div>
        <div className="flex items-center justify-center rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-3 sm:p-6">
          <canvas ref={canvasRef} className="h-auto max-h-[62vh] w-auto max-w-full rounded-xl shadow-lg"
            style={{ aspectRatio: `${current.w} / ${current.h}` }} />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button onClick={() => download([format])}
            className="inline-flex items-center gap-2 rounded-xl border-none bg-[#E8242C] px-5 py-3 text-sm font-bold text-white cursor-pointer">
            <Download className="h-4 w-4" /> PNG татах ({current.w}×{current.h})
          </button>
          <button onClick={() => download(FORMATS.map((f) => f.id))}
            className="inline-flex items-center gap-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-5 py-3 text-sm font-bold text-[var(--esl-text-primary)] cursor-pointer">
            Бүх 4 хэмжээг татах
          </button>
        </div>
      </div>

      <div className="space-y-5">
        <section>
          <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">Хэмжээ</label>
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
          <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">Загвар</label>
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
            <label className="text-xs font-bold text-[var(--esl-text-secondary)]">Текст</label>
            <button onClick={writeWithAI} disabled={writing}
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
            <input value={copy.headline} onChange={(e) => setCopy({ ...copy, headline: e.target.value.slice(0, 40) })} placeholder="Гарчиг" className={input} />
            <input value={copy.sub} onChange={(e) => setCopy({ ...copy, sub: e.target.value.slice(0, 90) })} placeholder="Дэд мөр (заавал биш)" className={input} />
            <input value={copy.cta} onChange={(e) => setCopy({ ...copy, cta: e.target.value.slice(0, 24) })} placeholder="Товчны текст" className={input} />
          </div>
          <p className="m-0 mt-2 text-[11px] text-[var(--esl-text-muted)]">
            Үнэ, хямдрал барааны мэдээллээс автоматаар орно. Доор нь {linkText} харагдана{qrUrl ? ', зурган дээр таны холбоосын QR код байна' : ''}.
          </p>
        </section>
      </div>
    </div>
  );
}

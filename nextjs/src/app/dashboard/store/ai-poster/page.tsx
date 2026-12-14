'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ImageIcon, Loader2, Sparkles } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { SellerProductsAPI as ProductsAPI, type Product } from '@/lib/api';
import PosterStudio from '@/components/poster/PosterStudio';

/*
 * Дэлгүүрийн AI постер — барааны зураг + загвар (canvas) + Claude текст → PNG.
 * Зураг зурах хөдөлгүүр нь борлуулагчийн "Постер"-той нэг (src/lib/poster/draw.ts).
 */
export default function AIPosterPage() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [productId, setProductId] = useState('');

  useEffect(() => {
    ProductsAPI.list()
      .then((r) => {
        const list = r.products || [];
        setProducts(list);
        if (list[0]) setProductId(String(list[0]._id || list[0].id));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const product = useMemo(() => products.find((p) => String(p._id || p.id) === productId) || null, [products, productId]);
  const slug = user?.store?.slug || '';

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

      {loading ? (
        <div className="flex h-64 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-[var(--esl-text-muted)]" /></div>
      ) : products.length === 0 || !product ? (
        <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-10 text-center">
          <ImageIcon className="mx-auto mb-3 h-10 w-10 text-[var(--esl-text-muted)]" />
          <p className="m-0 mb-4 text-sm text-[var(--esl-text-secondary)]">Постер хийхийн тулд эхлээд зурагтай бараа нэмнэ үү.</p>
          <Link href="/dashboard/store/products" className="inline-flex rounded-xl bg-[#E8242C] px-5 py-2.5 text-sm font-bold text-white no-underline">+ Бараа нэмэх</Link>
        </div>
      ) : (
        <>
          <div className="mb-4 max-w-md">
            <label className="mb-1.5 block text-xs font-bold text-[var(--esl-text-secondary)]">Бараа</label>
            <select value={productId} onChange={(e) => setProductId(e.target.value)}
              className="w-full rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-3 py-3 text-sm text-[var(--esl-text-primary)]">
              {products.map((p) => <option key={p._id || p.id} value={p._id || p.id}>{p.name}</option>)}
            </select>
            {!product.images?.[0] && (
              <p className="m-0 mt-1.5 text-xs text-amber-600">Энэ бараанд зураг алга — зурагтай бол постер илүү сайн болно.</p>
            )}
          </div>
          <PosterStudio
            key={productId}
            product={{
              name: product.name, price: Number(product.price) || 0, salePrice: product.salePrice,
              description: product.description, image: product.images?.[0], emoji: product.emoji,
            }}
            shopName={user?.store?.name || ''}
            linkText={slug ? `eseller.mn/s/${slug}` : 'eseller.mn'}
            filePrefix={`eseller-${slug || 'poster'}`}
          />
        </>
      )}
    </div>
  );
}

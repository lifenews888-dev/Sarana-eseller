'use client';

import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Wand2, X } from 'lucide-react';
import { AffiliateAPI, type Product } from '@/lib/api';
import PosterStudio from '@/components/poster/PosterStudio';

interface AIMarketingStudioProps {
  product: Product;
  username: string;
  onClose: () => void;
}

/**
 * Борлуулагчийн постер — дэлгүүрийн AI постертэй ижил хөдөлгүүр.
 * Борлуулагчийн тухайн барааны холбоос (/r/код) QR болж постер дээр гарна → захиалга түүнд оноогдоно.
 * Өмнө нь 2 секундын setTimeout-тай, татах боломжгүй хуурамч "AI Marketing Studio" байв.
 */
export default function AIMarketingStudio({ product, username, onClose }: AIMarketingStudioProps) {
  const [refUrl, setRefUrl] = useState<string | null>(null);
  const [linkError, setLinkError] = useState(false);
  const productId = String(product._id || product.id || '');

  useEffect(() => {
    let alive = true;
    AffiliateAPI.createLink(productId)
      .then((res) => {
        const code = (res as { code?: string })?.code;
        if (!alive) return;
        if (code) setRefUrl(`${window.location.origin}/r/${code}`);
        else setLinkError(true);
      })
      .catch(() => { if (alive) setLinkError(true); });
    return () => { alive = false; };
  }, [productId]);

  const shopName = (product as Product & { shopName?: string }).shopName || '';
  const linkText = refUrl ? refUrl.replace(/^https?:\/\//, '') : `eseller.mn/product/${productId}`;

  return (
    <>
      <motion.div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[10070]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        className="fixed inset-2 sm:inset-6 bg-[var(--esl-bg-card)] rounded-2xl z-[10080] flex flex-col overflow-hidden shadow-2xl"
        initial={{ opacity: 0, scale: 0.97, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-[var(--esl-border)] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 shrink-0 rounded-xl bg-gradient-to-br from-[#E8242C] to-[#DB2777] flex items-center justify-center">
              <Wand2 className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="m-0 text-base font-bold text-[var(--esl-text-primary)]">Постер хийх</h2>
              <p className="m-0 text-xs text-[var(--esl-text-muted)] truncate">{product.name}</p>
            </div>
          </div>
          <button onClick={onClose} aria-label="Хаах" className="w-8 h-8 rounded-lg hover:bg-[var(--esl-bg-section)] border-none cursor-pointer flex items-center justify-center bg-transparent">
            <X className="w-4 h-4 text-[var(--esl-text-muted)]" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {!refUrl && !linkError ? (
            <div className="flex h-64 items-center justify-center gap-2 text-sm text-[var(--esl-text-muted)]">
              <Loader2 className="h-5 w-5 animate-spin" /> Таны холбоосыг бэлдэж байна…
            </div>
          ) : (
            <>
              {linkError && (
                <p className="m-0 mb-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700">
                  Борлуулагчийн холбоос үүсгэж чадсангүй — постер дээр QR гарахгүй. Дахин нээж үзнэ үү.
                </p>
              )}
              <PosterStudio
                product={{
                  name: product.name, price: Number(product.price) || 0, salePrice: product.salePrice,
                  description: product.description, image: product.images?.[0], emoji: product.emoji,
                }}
                shopName={shopName}
                linkText={linkText}
                qrUrl={refUrl}
                filePrefix={`eseller-${username || 'borluulagch'}-${productId.slice(-6)}`}
              />
            </>
          )}
        </div>
      </motion.div>
    </>
  );
}

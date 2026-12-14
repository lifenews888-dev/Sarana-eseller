'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ShoppingCart, Minus, Plus, Check } from 'lucide-react';
import { useCartStore } from '@/lib/cart';
import { useShopSite, useSitePath } from '@/components/storefront/ShopSiteContext';
import { useToast } from '@/components/shared/Toast';
import type { Product } from '@/lib/api';
import { cn } from '@/lib/utils';

interface AddToCartButtonProps {
  product: Product;
  label?: string;
  className?: string;
  variant?: 'primary' | 'secondary';
  /** "Шууд авах" товч харуулах — сагсанд нэмээд шууд төлбөр рүү оруулна */
  buyNow?: boolean;
}

export default function AddToCartButton({ product, label = 'Сагсанд нэмэх', className, variant = 'primary', buyNow = false }: AddToCartButtonProps) {
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const resetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const add = useCartStore(s => s.add);
  const toast = useToast();
  const router = useRouter();
  const sitePath = useSitePath();
  // Дэлгүүрийн сайт дээр товч нь дэлгүүрийн өнгөөр, бөөрөнхий
  const site = useShopSite();
  const accent = site?.primaryColor;

  useEffect(() => {
    return () => {
      if (resetTimerRef.current) {
        clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const outOfStock = product.stock !== undefined && product.stock <= 0;
  const maxQty = typeof product.stock === 'number' && product.stock > 0 ? product.stock : undefined;
  const canDecrease = qty > 1;
  const canIncrease = maxQty === undefined || qty < maxQty;

  const decreaseQty = () => {
    setQty(q => Math.max(1, q - 1));
  };

  const increaseQty = () => {
    setQty(q => (maxQty === undefined ? q + 1 : Math.min(maxQty, q + 1)));
  };

  const handleAdd = () => {
    if (outOfStock) return;

    const addQty = maxQty === undefined ? qty : Math.min(qty, maxQty);
    add(product, addQty);
    setAdded(true);
    toast.show(`${product.name} сагсанд нэмэгдлээ`, 'ok');

    if (resetTimerRef.current) {
      clearTimeout(resetTimerRef.current);
    }
    resetTimerRef.current = setTimeout(() => setAdded(false), 4000);
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    const addQty = maxQty === undefined ? qty : Math.min(qty, maxQty);
    add(product, addQty);
    router.push(sitePath('/checkout'));
  };

  return (
    <div className={cn('flex flex-wrap items-center gap-3', className)}>
      {/* Qty selector */}
      <div className="flex items-center gap-0 border border-[var(--esl-border)] rounded-xl overflow-hidden">
        <button
          type="button"
          onClick={decreaseQty}
          disabled={!canDecrease || outOfStock}
          aria-label="Тоо ширхэг багасгах"
          className="w-10 h-10 flex items-center justify-center hover:bg-[var(--esl-bg-muted)] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Minus size={16} />
        </button>
        <span className="w-10 text-center text-sm font-semibold">{qty}</span>
        <button
          type="button"
          onClick={increaseQty}
          disabled={!canIncrease || outOfStock}
          aria-label="Тоо ширхэг нэмэх"
          className="w-10 h-10 flex items-center justify-center hover:bg-[var(--esl-bg-muted)] transition-colors disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus size={16} />
        </button>
      </div>

      {/* Add button */}
      <button
        type="button"
        onClick={handleAdd}
        disabled={outOfStock}
        className={cn(
          'min-w-[160px] flex-1 h-12 font-semibold text-sm flex items-center justify-center gap-2 transition-all disabled:cursor-not-allowed disabled:opacity-50',
          accent ? 'rounded-full' : 'rounded-xl',
          variant === 'primary'
            ? 'bg-[#E8242C] text-white hover:brightness-110 disabled:opacity-50'
            : 'bg-[var(--esl-bg-card)] border border-[var(--esl-border)] hover:bg-[var(--esl-bg-muted)]'
        )}
        style={variant === 'primary' && accent ? { background: accent } : undefined}
      >
        {added ? <><Check size={18} /> Дахин нэмэх</> : outOfStock ? 'Дууссан' : <><ShoppingCart size={18} /> {label}</>}
      </button>

      {buyNow && !outOfStock && !added && (
        <button
          type="button"
          onClick={handleBuyNow}
          className={cn('h-12 w-full border bg-transparent px-4 text-sm font-semibold transition-colors', accent ? 'rounded-full border-[var(--esl-border-strong)] text-[var(--esl-text-primary)] hover:bg-[var(--esl-bg-section)]' : 'rounded-xl border-[#E8242C] text-[#E8242C] hover:bg-[#E8242C]/10')}
        >
          Шууд захиалах
        </button>
      )}

      {added && !outOfStock && (
        <Link
          href={sitePath('/cart')}
          className="h-12 shrink-0 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-4 text-sm font-semibold text-[var(--esl-text)] no-underline flex items-center justify-center gap-2 transition-colors hover:bg-[var(--esl-bg-muted)]"
        >
          <ShoppingCart size={16} />
          Сагс харах
        </Link>
      )}
    </div>
  );
}

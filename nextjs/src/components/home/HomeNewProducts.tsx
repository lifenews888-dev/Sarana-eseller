'use client';

import Link from 'next/link';
import { useCallback } from 'react';
import ProductCard from '@/components/store/ProductCard';
import { useToast } from '@/components/shared/Toast';
import { useCartStore } from '@/lib/cart';
import type { Product } from '@/lib/api';

/** Нүүрний "Шинэ бараа" — бүх дэлгүүрийн хамгийн сүүлд нэмэгдсэн бодит бараа (нэгдсэн карт) */
export default function HomeNewProducts({ products }: { products: Product[] }) {
  const add = useCartStore((s) => s.add);
  const toast = useToast();
  const quickAdd = useCallback((p: Product) => {
    add(p, 1);
    toast.show(`${p.name} сагсанд нэмэгдлээ`, 'ok');
  }, [add, toast]);

  if (products.length === 0) return null;
  return (
    <section className="mx-auto max-w-[1200px] px-4 pb-10">
      <div className="mb-5 flex items-center justify-between">
        <h2 className="text-xl font-bold text-[var(--esl-text-primary)]">Шинэ бараа</h2>
        <Link href="/store" className="text-sm font-semibold text-[#E8242C] no-underline">Бүх бараа →</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5 lg:grid-cols-5">
        {products.map((p) => (
          <ProductCard key={p._id} product={p} onQuickAdd={quickAdd} />
        ))}
      </div>
    </section>
  );
}

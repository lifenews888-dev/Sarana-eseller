'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, Tag } from 'lucide-react';
import { cn } from '@/lib/utils';

type NavCat = { key: string; label: string };

/**
 * /store-ийн улаан ангиллын цэс.
 * - "Ангилал" ба "Хямдралтай" үргэлж харагдана (гүйлгэх хэсгээс гадна)
 * - Ангиллууд багтахгүй бол зүүн/баруун сум гарч, дарахад гүйлгэнэ
 * - Хулганы дугуйгаар хэвтээ гүйлгэнэ, идэвхтэй ангилал харагдах хэсэгт автоматаар орж ирнэ
 */
export default function CategoryNavStrip({
  cats, activeKey, megaOpen, onToggleMega, onSelect, dealOnly, onDealToggle,
}: {
  cats: NavCat[];
  activeKey: string;
  megaOpen: boolean;
  onToggleMega: () => void;
  onSelect: (key: string) => void;
  dealOnly: boolean;
  onDealToggle: () => void;
}) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(false);

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    setCanLeft(el.scrollLeft > 4);
    setCanRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    updateEdges();
    const onWheel = (e: WheelEvent) => {
      if (el.scrollWidth <= el.clientWidth) return;
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaY;
    };
    el.addEventListener('scroll', updateEdges, { passive: true });
    el.addEventListener('wheel', onWheel, { passive: false });
    const ro = new ResizeObserver(updateEdges);
    ro.observe(el);
    return () => {
      el.removeEventListener('scroll', updateEdges);
      el.removeEventListener('wheel', onWheel);
      ro.disconnect();
    };
  }, [updateEdges]);

  // Идэвхтэй ангиллыг харагдах хэсэгт оруулна
  useEffect(() => {
    const el = scrollerRef.current;
    const btn = el?.querySelector<HTMLElement>(`[data-cat="${CSS.escape(activeKey)}"]`);
    if (!el || !btn) return;
    const left = btn.offsetLeft - el.offsetLeft;
    if (left < el.scrollLeft || left + btn.offsetWidth > el.scrollLeft + el.clientWidth) {
      el.scrollTo({ left: Math.max(0, left - 48), behavior: 'smooth' });
    }
  }, [activeKey]);

  const scrollBy = (dir: 1 | -1) => {
    const el = scrollerRef.current;
    if (el) el.scrollBy({ left: dir * Math.round(el.clientWidth * 0.7), behavior: 'smooth' });
  };

  const arrow = 'absolute top-0 z-10 h-10 w-10 flex items-center justify-center border-none cursor-pointer text-white';

  return (
    <div className="max-w-[1320px] mx-auto px-4 flex items-stretch h-10">
      <button
        onClick={onToggleMega}
        aria-expanded={megaOpen}
        className={cn(
          'shrink-0 h-full px-4 text-sm font-semibold border-none cursor-pointer flex items-center gap-1.5 text-white',
          megaOpen ? 'bg-white/25' : 'bg-white/10 hover:bg-white/20',
        )}
      >
        Ангилал <ChevronDown className={cn('w-3.5 h-3.5 transition-transform', megaOpen && 'rotate-180')} />
      </button>

      <div className="relative flex-1 min-w-0">
        <div ref={scrollerRef} className="flex h-full overflow-x-auto scrollbar-none scroll-smooth" role="list">
          {cats.map((c) => (
            <button
              key={c.key}
              data-cat={c.key}
              role="listitem"
              aria-pressed={activeKey === c.key}
              onClick={() => onSelect(c.key)}
              className={cn(
                'shrink-0 h-full px-3.5 text-sm font-semibold border-none cursor-pointer whitespace-nowrap transition-colors',
                activeKey === c.key ? 'bg-white/20 text-white' : 'bg-transparent text-white/85 hover:bg-white/10 hover:text-white',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
        {canLeft && (
          <button aria-label="Өмнөх ангиллууд" onClick={() => scrollBy(-1)}
            className={`${arrow} left-0 bg-gradient-to-r from-[#E8242C] via-[#E8242C] to-transparent justify-start pl-1`}>
            <ChevronLeft className="w-4 h-4" />
          </button>
        )}
        {canRight && (
          <button aria-label="Дараагийн ангиллууд" onClick={() => scrollBy(1)}
            className={`${arrow} right-0 bg-gradient-to-l from-[#E8242C] via-[#E8242C] to-transparent justify-end pr-1`}>
            <ChevronRight className="w-4 h-4" />
          </button>
        )}
      </div>

      <button
        onClick={onDealToggle}
        aria-pressed={dealOnly}
        className={cn(
          'shrink-0 h-full px-4 text-sm font-bold border-none cursor-pointer flex items-center gap-1.5 whitespace-nowrap transition-colors border-l border-white/15',
          dealOnly ? 'bg-white/20 text-white' : 'bg-transparent text-[#FCD34D] hover:bg-white/10',
        )}
      >
        <Tag className="w-3.5 h-3.5" /><span className="hidden sm:inline">Хямдралтай</span>
      </button>
    </div>
  );
}

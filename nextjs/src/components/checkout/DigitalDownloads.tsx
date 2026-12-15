'use client';

import { useState } from 'react';
import { FileDown, Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';

type Item = { productId?: string; product?: string; name?: string };

/** Захиалгын хуудас: төлбөр баталгаажсан дижитал барааг татах */
export default function DigitalDownloads({ status, items, digitalIds, isBuyer, onChanged }: {
  status: string; items: Item[]; digitalIds: string[]; isBuyer?: boolean; onChanged: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (!isBuyer || digitalIds.length === 0) return null;
  const paid = ['confirmed', 'preparing', 'ready', 'delivering', 'delivered'].includes(status);
  const list = items
    .map((i) => ({ id: i.productId || i.product || '', name: i.name || 'Файл' }))
    .filter((i) => digitalIds.includes(i.id));

  async function download(id: string) {
    setBusy(id);
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/digital/${id}/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(null);
    if (res?.ok && b?.data?.url) {
      window.open(b.data.url, '_blank', 'noopener');
      toast.show(`Татаж байна · дахин ${b.data.downloadsRemaining} удаа татах боломжтой`, 'ok');
      onChanged();
    } else {
      toast.show(b?.error || 'Татаж чадсангүй', 'error');
    }
  }

  return (
    <div className="rounded-2xl border border-[#8b5cf6]/40 bg-[#8b5cf6]/5 p-4">
      <p className="m-0 flex items-center gap-2 text-sm font-bold text-[var(--esl-text-primary)]"><FileDown size={17} className="text-[#8b5cf6]" /> Таны файлууд</p>
      {!paid ? (
        <p className="m-0 mt-1 text-xs text-[var(--esl-text-muted)]">Төлбөр баталгаажмагц энд татаж авах товч гарна.</p>
      ) : (
        <ul className="m-0 mt-2 list-none space-y-2 p-0">
          {list.map((f) => (
            <li key={f.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-sm text-[var(--esl-text-secondary)]">{f.name}</span>
              <button type="button" onClick={() => download(f.id)} disabled={busy !== null}
                className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-none bg-[#8b5cf6] px-3.5 text-xs font-bold text-white disabled:opacity-60">
                {busy === f.id ? <Loader2 size={14} className="animate-spin" /> : <FileDown size={14} />} Татах
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

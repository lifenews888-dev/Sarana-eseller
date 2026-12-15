'use client';

import { useRef, useState } from 'react';
import { upload } from '@vercel/blob/client';
import { FileDown, Loader2, Trash2, Upload } from 'lucide-react';

export type DigitalFile = { url: string; type: string; size: number; name: string };

function fmtSize(b: number): string {
  if (!b) return '';
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

/** Дижитал барааны файл (PDF, ZIP, видео…) — 100MB хүртэл, хөтчөөс шууд хадгалах сан руу */
export default function DigitalFileInput({ value, onChange }: { value: DigitalFile | null; onChange: (f: DigitalFile | null) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  async function pick(file: File) {
    setError('');
    if (file.size > 100 * 1024 * 1024) { setError('Файл 100MB-аас бага байна'); return; }
    setProgress(0);
    try {
      const token = localStorage.getItem('token');
      const safe = file.name.replace(/[^a-zA-Z0-9._-]+/g, '-').slice(-80) || 'file';
      const blob = await upload(`digital/${safe}`, file, {
        access: 'public',
        handleUploadUrl: '/api/digital/file',
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        onUploadProgress: (e) => setProgress(Math.round(e.percentage)),
      });
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      onChange({ url: blob.url, type: ext || file.type || 'file', size: file.size, name: file.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Файл оруулж чадсангүй');
    } finally {
      setProgress(null);
    }
  }

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[var(--esl-border)] p-3">
        <FileDown className="h-5 w-5 shrink-0 text-[#8B5CF6]" />
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold text-[var(--esl-text-primary)]">{value.name || 'Файл'}</p>
          <p className="m-0 text-xs text-[var(--esl-text-muted)]">{value.type.toUpperCase()} {fmtSize(value.size)} · Худалдан авагч төлбөр баталгаажмагц татна</p>
        </div>
        <button type="button" onClick={() => onChange(null)} className="cursor-pointer border-none bg-transparent p-1 text-[var(--esl-text-muted)] hover:text-red-500" aria-label="Файл солих">
          <Trash2 size={16} />
        </button>
      </div>
    );
  }

  return (
    <div>
      <button type="button" onClick={() => ref.current?.click()} disabled={progress !== null}
        className="flex w-full cursor-pointer flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-[var(--esl-border)] bg-transparent p-5 text-sm text-[var(--esl-text-secondary)] hover:border-[#8B5CF6] disabled:opacity-70">
        {progress !== null ? <Loader2 className="h-6 w-6 animate-spin text-[#8B5CF6]" /> : <Upload className="h-6 w-6 text-[#8B5CF6]" />}
        {progress !== null ? `Оруулж байна… ${progress}%` : 'Зарах файлаа сонгох (PDF, ZIP, Word, Excel, MP3, MP4 — 100MB хүртэл)'}
      </button>
      <input ref={ref} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ''; }} />
      {error && <p className="m-0 mt-1 text-xs font-semibold text-red-500">{error}</p>}
    </div>
  );
}

'use client';

import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import EsellerLogo from '@/components/shared/EsellerLogo';

// Хөтчийн 'beforeinstallprompt' үйл явдал (стандарт TS төрөлд байхгүй)
type BeforeInstallPromptEvent = Event & { prompt: () => Promise<void> };

const DISMISS_KEY = 'esl-install-dismissed-at';
const DISMISS_DAYS = 14;
const SHOW_DELAY_MS = 20_000;

function recentlyDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/**
 * Апп суулгах санал — жижиг хөвөгч карт (бүтэн өргөнтэй урт зурвас биш).
 * Хуудас нээгдээд 20 секундийн дараа гарна; хаасан бол 14 хоног дахин гарахгүй.
 */
export default function InstallPrompt() {
  const [prompt, setPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [show, setShow] = useState(false);

  useEffect(() => {
    let timer: number | undefined;
    const handler = (e: Event) => {
      e.preventDefault();
      if (recentlyDismissed()) return;
      setPrompt(e as BeforeInstallPromptEvent);
      timer = window.setTimeout(() => setShow(true), SHOW_DELAY_MS);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => {
      window.removeEventListener('beforeinstallprompt', handler);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setShow(false);
  };

  if (!show || !prompt) return null;
  // Дэлгүүрийн вэбсайт (eseller.mn биш хост) болон /s/ хуудсууд дээр eseller апп суулгах санал харуулахгүй
  if (!/^(www\.)?eseller\.mn$|^localhost$|\.vercel\.app$/.test(window.location.hostname) || window.location.pathname.startsWith('/s/')) return null;

  return (
    <div
      role="dialog"
      aria-label="eseller.mn апп суулгах"
      className="fixed z-[200] left-3 bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px)+0.75rem)] md:bottom-5 md:left-5 w-[min(320px,calc(100vw-96px))] flex items-center gap-2.5 rounded-xl border px-3 py-2.5 shadow-[0_8px_28px_rgba(0,0,0,0.25)]"
      style={{ background: 'var(--esl-bg-card)', borderColor: 'var(--esl-border)' }}
    >
      <EsellerLogo size={30} />
      <div className="flex-1 min-w-0">
        <p className="m-0 text-[13px] font-bold leading-tight truncate" style={{ color: 'var(--esl-text-primary)' }}>eseller.mn апп</p>
        <p className="m-0 mt-0.5 text-[11px] leading-tight truncate" style={{ color: 'var(--esl-text-muted)' }}>Нүүр дэлгэцэнд нэмэх</p>
      </div>
      <button
        onClick={() => { prompt.prompt().catch(() => {}); dismiss(); }}
        className="shrink-0 rounded-lg border-none bg-[#E8242C] px-3 py-1.5 text-xs font-bold text-white cursor-pointer hover:bg-[#C41E25]"
      >
        Суулгах
      </button>
      <button onClick={dismiss} aria-label="Хаах" className="shrink-0 border-none bg-transparent p-1 cursor-pointer" style={{ color: 'var(--esl-text-muted)' }}>
        <X size={16} />
      </button>
    </div>
  );
}

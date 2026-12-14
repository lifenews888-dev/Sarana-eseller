'use client';

/**
 * eseller туслах — single brand assistant.
 * One red FAB + eseller sheet design. Two task tabs share the same UI shell:
 *  - help → /api/chat/bot
 *  - shop → /api/ai/shop
 *
 * Mobile: sheet z-index is above MobileNav (z-9999) so the composer is never
 * covered. Height tracks visualViewport so the iOS keyboard keeps the input visible.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bot, Headphones, MessageCircle, MessageSquare, SendHorizonal, ShoppingBag, X } from 'lucide-react';
import MiniInbox, { type MiniChatTarget } from './MiniInbox';
import { readGuestChats } from '@/lib/guestChatClient';

type Mode = 'help' | 'shop';

interface ShopCardItem {
  type: 'product' | 'listing';
  id: string;
  title: string;
  price: number | null;
  originalPrice?: number | null;
  image: string | null;
  href: string;
}

interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  time: string;
  items?: ShopCardItem[];
}

const BRAND = '#E8242C';
const BRAND_DARK = '#C41E25';

/** Above MobileNav z-[9999] so open sheet covers bottom tabs */
const Z_BACKDROP = 10050;
const Z_SHEET = 10060;
const Z_FAB = 10040;

const ts = () =>
  new Date().toLocaleTimeString('mn-MN', { hour: '2-digit', minute: '2-digit' });

const uid = () => Math.random().toString(36).slice(2, 10);

function renderChatText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={i} className="font-bold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

const WELCOME: Record<Mode, string> = {
  help:
    'Сайн байна уу! Би eseller туслах. Захиалга, төлбөр, хүргэлт, дэлгүүр нээх — асуугаарай 😊',
  shop:
    'Сайн байна уу! Би eseller туслах. Бараа, бэлэг, төсөвөөр санал болгож чадна 🛍️',
};

const QUICK: Record<Mode, string[]> = {
  help: ['Дэлгүүр нээх', 'Дэлгүүрийн чат', 'Захиалга хянах', 'QPay төлбөр'],
  shop: ['50,000₮-н бэлэг', 'Гэрийн тавилга', 'Хямдралтай бараа', 'Хүүхдийн'],
};

const BUDGETS = [
  { label: '25мян', value: 25_000 },
  { label: '50мян', value: 50_000 },
  { label: '100мян', value: 100_000 },
  { label: '250мян', value: 250_000 },
  { label: 'Бүгд', value: 0 },
];

const TABS: { key: Mode; label: string; Icon: typeof Bot }[] = [
  { key: 'help', label: 'Тусламж', Icon: Headphones },
  { key: 'shop', label: 'Бараа', Icon: ShoppingBag },
];

// Ярилцлагыг хуудас солих, шинэчлэхэд алдагдуулахгүйн тулд таб тус бүрээр 24 цаг хадгална
const STORE_KEY = 'eseller:assistant:v1';
const STORE_TTL_MS = 24 * 60 * 60 * 1000;
type StoredThread = { messages: Message[]; history: { role: 'user' | 'assistant'; content: string }[]; at: number };

function loadThread(mode: Mode): StoredThread | null {
  if (typeof window === 'undefined') return null;
  try {
    const all = JSON.parse(localStorage.getItem(STORE_KEY) || '{}') as Partial<Record<Mode, StoredThread>>;
    const t = all[mode];
    if (!t || !Array.isArray(t.messages) || Date.now() - t.at > STORE_TTL_MS) return null;
    return t;
  } catch {
    return null;
  }
}

function saveThread(mode: Mode, thread: Omit<StoredThread, 'at'>) {
  try {
    const all = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
    all[mode] = { ...thread, messages: thread.messages.slice(-40), history: thread.history.slice(-20), at: Date.now() };
    localStorage.setItem(STORE_KEY, JSON.stringify(all));
  } catch { /* storage unavailable */ }
}

export default function EsellerAssistant() {
  const pathname = usePathname() || '';
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>('help');
  // "Зурвас" таб — зарын эзэнтэй (хүнтэй) харилцах, зочин ч ашиглана
  const [chatTab, setChatTab] = useState(false);
  const [chatTarget, setChatTarget] = useState<MiniChatTarget | null>(null);
  const [unread, setUnread] = useState(0);

  // Уншаагүй хариу (нэвтэрсэн + зочин) — 30 сек тутамд
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      let n = 0;
      const t = localStorage.getItem('token');
      if (t) {
        const b = await fetch('/api/listing-chats/unread', { headers: { Authorization: `Bearer ${t}` }, credentials: 'include', cache: 'no-store' })
          .then((r) => r.json()).catch(() => null);
        n += Number(b?.data?.count) || 0;
      }
      const guests = t ? [] : readGuestChats();
      if (guests.length) {
        const b = await fetch('/api/listing-chats/guest/unread', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chats: guests.map((g) => ({ chatId: g.chatId, token: g.token })) }),
        }).then((r) => r.json()).catch(() => null);
        n += Number(b?.data?.count) || 0;
      }
      if (!cancelled) setUnread(n);
    };
    void load();
    const timer = window.setInterval(() => void load(), 30_000);
    window.addEventListener('focus', load);
    return () => { cancelled = true; window.clearInterval(timer); window.removeEventListener('focus', load); };
  }, [open, chatTab]);

  // Зарын хуудаснаас мессеж илгээмэгц жижиг чатыг тухайн чат дээр нь нээнэ
  useEffect(() => {
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent<MiniChatTarget | undefined>).detail;
      setChatTarget(d && d.id ? { id: d.id, guest: Boolean(d.guest) } : null);
      setChatTab(true);
      setOpen(true);
    };
    window.addEventListener('eseller:open-chat', onOpen);
    return () => window.removeEventListener('eseller:open-chat', onOpen);
  }, []);
  // Цонх хаалттай үед SSR-д рендерлэгдэхгүй тул localStorage-оос шууд уншихад hydration зөрөхгүй
  const [messages, setMessages] = useState<Message[]>(() =>
    loadThread('help')?.messages || [{ id: '0', role: 'assistant', content: WELCOME.help, time: ts() }],
  );
  const [history, setHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>(() => loadThread('help')?.history || []);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [budget, setBudget] = useState(0);
  /** Mobile sheet height in px (visualViewport-aware for keyboard) */
  const [sheetHeight, setSheetHeight] = useState<number | null>(null);

  // Ярилцлагыг хадгална (хариу ирж дууссаны дараа)
  useEffect(() => {
    if (loading) return;
    if (messages.length <= 1 && history.length === 0) return;
    saveThread(mode, { messages, history });
  }, [messages, history, mode, loading]);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);

  // Keep sheet height inside visual viewport (iOS keyboard safe)
  useEffect(() => {
    if (!open) {
      setSheetHeight(null);
      return;
    }

    const update = () => {
      const vv = window.visualViewport;
      const isDesktop = window.matchMedia('(min-width: 640px)').matches;
      if (isDesktop) {
        setSheetHeight(null);
        return;
      }
      // Leave a small top gap for drag handle / status bar
      const vh = vv?.height ?? window.innerHeight;
      const offsetTop = vv?.offsetTop ?? 0;
      // Cap at ~92% of visible viewport; min 280 so composer always fits
      const h = Math.max(280, Math.min(vh - 8, vh * 0.94));
      setSheetHeight(h);
      // When keyboard opens, offsetTop may shift — pin sheet to visual bottom
      if (sheetRef.current && vv) {
        sheetRef.current.style.bottom = `${Math.max(0, window.innerHeight - vv.height - offsetTop)}px`;
      }
    };

    update();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    window.addEventListener('resize', update);
    return () => {
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const id = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    });
    return () => window.cancelAnimationFrame(id);
  }, [messages, open, mode]);

  useEffect(() => {
    if (!open) return;
    // Don't autofocus on touch — keyboard would steal half the screen immediately
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      inputRef.current?.focus();
    }
  }, [open, mode]);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    // Hint that assistant is open (other UI can react if needed)
    document.documentElement.dataset.assistantOpen = '1';
    return () => {
      document.body.style.overflow = prev;
      delete document.documentElement.dataset.assistantOpen;
    };
  }, [open]);

  const switchMode = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    const stored = loadThread(next);
    setHistory(stored?.history || []);
    setMessages(stored?.messages || [{ id: uid(), role: 'assistant', content: WELCOME[next], time: ts() }]);
    setInput('');
    setLoading(false);
  };

  const send = useCallback(
    async (override?: string) => {
      const text = (override ?? input).trim();
      if (!text || loading) return;

      setMessages((prev) => [
        ...prev,
        { id: uid(), role: 'user', content: text, time: ts() },
      ]);
      if (!override) setInput('');
      setLoading(true);

      const assistantId = uid();
      setMessages((prev) => [
        ...prev,
        { id: assistantId, role: 'assistant', content: '', time: ts() },
      ]);

      try {
        if (mode === 'help') {
          const res = await fetch('/api/chat/bot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ message: text, history }),
          });
          const data = await res.json().catch(() => ({}));
          const reply =
            (typeof data.reply === 'string' && data.reply) ||
            'Уучлаарай, хариу авч чадсангүй. Дахин оролдоно уу.';
          setMessages((prev) =>
            prev.map((m) => (m.id === assistantId ? { ...m, content: reply } : m)),
          );
          setHistory((prev) => [
            ...prev,
            { role: 'user', content: text },
            { role: 'assistant', content: reply },
          ]);
        } else {
          const res = await fetch('/api/ai/shop', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: text,
              history,
              ...(budget > 0 ? { budget } : {}),
            }),
          });
          if (!res.ok) throw new Error('shop api');

          const contentType = res.headers.get('content-type') ?? '';
          if (contentType.includes('text/event-stream') && res.body) {
            const reader = res.body.getReader();
            const decoder = new TextDecoder();
            let full = '';
            let buffer = '';
            while (true) {
              const { done, value } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              for (const line of lines) {
                if (!line.startsWith('data: ')) continue;
                const payload = line.slice(6);
                if (payload === '[DONE]') break;
                try {
                  const parsed = JSON.parse(payload) as { text?: string };
                  if (parsed.text) {
                    full += parsed.text;
                    setMessages((prev) =>
                      prev.map((m) =>
                        m.id === assistantId ? { ...m, content: full } : m,
                      ),
                    );
                  }
                } catch {
                  /* skip */
                }
              }
            }
            const finalText =
              full.trim() ||
              'Одоогоор тохирох бараа олдсонгүй. Төсөв эсвэл түлхүүр үгээ өөрчилж үзнэ үү.';
            if (!full.trim()) {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === assistantId ? { ...m, content: finalText } : m,
                ),
              );
            }
            setHistory((prev) => [
              ...prev,
              { role: 'user', content: text },
              { role: 'assistant', content: finalText },
            ]);
          } else {
            const data = await res.json().catch(() => ({}));
            const reply =
              (typeof data.reply === 'string' && data.reply) ||
              data.error ||
              'Алдаа гарлаа';
            const items: ShopCardItem[] = Array.isArray(data.items) ? data.items : [];
            setMessages((prev) =>
              prev.map((m) => (m.id === assistantId ? { ...m, content: reply, items } : m)),
            );
            setHistory((prev) => [
              ...prev,
              { role: 'user', content: text },
              { role: 'assistant', content: reply },
            ]);
          }
        }
      } catch {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content:
                    mode === 'shop'
                      ? 'Бараа хайлт түр ажиллахгүй байна. Дахин оролдоно уу эсвэл Дэлгүүр хэсгээс хайна уу.'
                      : 'Алдаа гарлаа. Дахин оролдоно уу.',
                }
              : m,
          ),
        );
      } finally {
        setLoading(false);
      }
    },
    [budget, history, input, loading, mode],
  );

  // Хүнтэй чатлах хуудсууд дээр AI туслахын товч мессеж бичих талбарыг халхлахгүй
  if (pathname.startsWith('/messages') || pathname.includes('/chat')) return null;
  // Дэлгүүрийн вэбсайт (дэд домайн / өөрийн домайн) дээр eseller-ийн туслах харагдахгүй
  if (typeof window !== 'undefined' && !/^(www\.)?eseller\.mn$|^localhost$|\.vercel\.app$/.test(window.location.hostname)) return null;

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="eseller туслах нээх"
          // Самбарын хуудсууд утсан дээр доод цэстэй, туслах товч захиалга/үнийн дүнг дардаг байсан тул нуух (компьютер дээр харагдана)
          className={`fixed bottom-[calc(3.5rem+env(safe-area-inset-bottom,0px)+0.75rem)] right-4 h-14 w-14 cursor-pointer items-center justify-center rounded-full border-0 text-white shadow-lg transition active:scale-95 md:bottom-6 md:right-6 ${pathname.startsWith('/dashboard') ? 'hidden md:flex' : pathname.startsWith('/s/') ? 'hidden' : 'flex'}`}
          style={{
            zIndex: Z_FAB,
            background: `linear-gradient(135deg, ${BRAND} 0%, ${BRAND_DARK} 100%)`,
            boxShadow: '0 8px 24px rgba(232,36,44,0.35)',
          }}
        >
          <MessageSquare className="h-6 w-6" />
          {unread > 0 && (
            <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[#111] px-1 text-[10px] font-bold text-white">{unread}</span>
          )}
        </button>
      )}

      {open && (
        <>
          <button
            type="button"
            aria-label="Туслах хаах"
            className="fixed inset-0 cursor-default border-0 bg-black/50 backdrop-blur-[2px] md:bg-black/30"
            style={{ zIndex: Z_BACKDROP }}
            onClick={() => setOpen(false)}
          />

          <div
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label="eseller туслах"
            className="fixed inset-x-0 bottom-0 flex w-full flex-col overflow-hidden rounded-t-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] shadow-2xl sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(580px,calc(100dvh-3rem))] sm:max-h-[calc(100dvh-3rem)] sm:w-[min(400px,calc(100vw-2rem))] sm:rounded-2xl"
            style={{
              zIndex: Z_SHEET,
              // Mobile: explicit height from visualViewport so composer stays on screen
              height: sheetHeight != null ? `${sheetHeight}px` : undefined,
              maxHeight: sheetHeight != null ? `${sheetHeight}px` : undefined,
            }}
          >
            {/* Column layout: header/tabs/messages scroll · composer pinned */}
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex shrink-0 justify-center pt-2 sm:hidden" aria-hidden>
                <div className="h-1 w-10 rounded-full bg-[var(--esl-border)]" />
              </div>

              {/* eseller brand header */}
              <div
                className="flex shrink-0 items-center gap-3 px-3 py-2.5 sm:px-4 sm:py-3"
                style={{
                  background: `linear-gradient(90deg, ${BRAND} 0%, ${BRAND_DARK} 100%)`,
                }}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/20">
                  <Bot className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-bold text-white">
                    eseller<span className="font-black">.mn</span> туслах
                  </div>
                  <div className="truncate text-[11px] text-white/80">
                    {chatTab
                      ? '● Зарын эзэдтэй харилцах'
                      : mode === 'help'
                      ? '● Онлайн · Захиалга · QPay · Хүргэлт'
                      : '● Бараа санал · Төсөв · Бэлэг'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Хаах"
                  className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border-0 bg-white/15 text-white hover:bg-white/25"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Task switcher */}
              <div className="flex shrink-0 gap-1 border-b border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-1.5">
                {TABS.map(({ key, label, Icon }) => {
                  const active = !chatTab && mode === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => { setChatTab(false); switchMode(key); }}
                      className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 px-2 text-xs font-bold transition ${
                        active
                          ? 'bg-[var(--esl-bg-card)] text-[var(--esl-text-primary)] shadow-sm'
                          : 'bg-transparent text-[var(--esl-text-muted)]'
                      }`}
                    >
                      <Icon
                        className="h-4 w-4"
                        style={active ? { color: BRAND } : undefined}
                      />
                      {label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => { setChatTarget(null); setChatTab(true); }}
                  className={`relative flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-0 px-2 text-xs font-bold transition ${
                    chatTab
                      ? 'bg-[var(--esl-bg-card)] text-[var(--esl-text-primary)] shadow-sm'
                      : 'bg-transparent text-[var(--esl-text-muted)]'
                  }`}
                >
                  <MessageCircle className="h-4 w-4" style={chatTab ? { color: BRAND } : undefined} />
                  Зурвас
                  {unread > 0 && (
                    <span className="flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-bold text-white" style={{ background: BRAND }}>{unread}</span>
                  )}
                </button>
              </div>

              {chatTab ? (
                <MiniInbox initial={chatTarget} />
              ) : (
              <>
              {mode === 'shop' && (
                <div className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-[var(--esl-border)] px-3 py-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <span className="shrink-0 self-center text-[10px] font-semibold text-[var(--esl-text-muted)]">
                    Төсөв:
                  </span>
                  {BUDGETS.map((b) => {
                    const active = budget === b.value;
                    return (
                      <button
                        key={b.label}
                        type="button"
                        onClick={() => setBudget(b.value)}
                        className={`shrink-0 cursor-pointer rounded-full border px-3 py-1.5 text-[11px] font-bold transition ${
                          active
                            ? 'border-[#E8242C] bg-[rgba(232,36,44,0.12)] text-[#E8242C]'
                            : 'border-[var(--esl-border)] bg-[var(--esl-bg-section)] text-[var(--esl-text-muted)]'
                        }`}
                      >
                        {b.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Messages — only this area scrolls */}
              <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 [-webkit-overflow-scrolling:touch]">
                <div className="flex flex-col gap-2.5">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[90%] whitespace-pre-wrap break-words px-3.5 py-2.5 text-[13px] leading-relaxed sm:max-w-[85%] ${
                          msg.role === 'user'
                            ? 'rounded-[16px_16px_4px_16px] text-white'
                            : 'rounded-[16px_16px_16px_4px] bg-[var(--esl-bg-section)] text-[var(--esl-text-primary)]'
                        }`}
                        style={msg.role === 'user' ? { background: BRAND } : undefined}
                      >
                        {msg.content ? (
                          <>
                            {renderChatText(msg.content)}
                            {msg.items && msg.items.length > 0 && (
                              <div className="mt-2 grid grid-cols-2 gap-2 whitespace-normal">
                                {msg.items.map((it) => (
                                  <a
                                    key={it.type + it.id}
                                    href={it.href}
                                    className="block overflow-hidden rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] no-underline hover:border-[#E8242C]/60"
                                  >
                                    <div className="aspect-[4/3] bg-[var(--esl-bg-elevated)]">
                                      {it.image ? (
                                        // eslint-disable-next-line @next/next/no-img-element
                                        <img src={it.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                                      ) : null}
                                    </div>
                                    <div className="p-2">
                                      <p className="line-clamp-2 text-[11px] font-semibold leading-snug text-[var(--esl-text-primary)]">{it.title}</p>
                                      <p className="mt-0.5 text-[11px] font-extrabold text-[#E8242C]">
                                        {typeof it.price === 'number' ? `${Math.round(it.price).toLocaleString('en-US')}₮` : 'Үнэ тохиролцоно'}
                                      </p>
                                      <p className="text-[9px] text-[var(--esl-text-muted)]">{it.type === 'listing' ? 'Зар' : 'Дэлгүүр'}</p>
                                    </div>
                                  </a>
                                ))}
                              </div>
                            )}
                            <div className="mt-1 text-right text-[10px] opacity-50">
                              {msg.time}
                            </div>
                          </>
                        ) : (
                          <span className="flex gap-1.5 py-0.5" aria-label="Бичиж байна">
                            {[0, 1, 2].map((i) => (
                              <span
                                key={i}
                                className="inline-block h-1.5 w-1.5 animate-bounce rounded-full"
                                style={{
                                  background: BRAND,
                                  animationDelay: `${i * 0.15}s`,
                                }}
                              />
                            ))}
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                  <div ref={bottomRef} className="h-px shrink-0" />
                </div>
              </div>

              {/* Quick replies — shrink-0, above composer */}
              {messages.length <= 2 && (
                <div className="flex shrink-0 flex-wrap gap-2 border-t border-[var(--esl-border)]/60 px-3 py-2">
                  {QUICK[mode].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void send(q)}
                      disabled={loading}
                      className="min-h-9 cursor-pointer rounded-full border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3 py-1.5 text-[12px] font-semibold text-[var(--esl-text-muted)] transition hover:border-[#E8242C]/50 active:scale-95 disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {/* Composer — always pinned at bottom of sheet, above MobileNav via z-index */}
              <div
                className="flex shrink-0 gap-2 border-t border-[var(--esl-border)] bg-[var(--esl-bg-card)] px-2.5 pt-2.5"
                style={{
                  paddingBottom:
                    'max(0.75rem, calc(env(safe-area-inset-bottom, 0px) + 0.35rem))',
                }}
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  enterKeyHint="send"
                  autoComplete="off"
                  // 16px prevents iOS zoom on focus
                  placeholder={
                    mode === 'help' ? 'Асуултаа бичнэ үү…' : 'Юу хайж байна вэ?'
                  }
                  disabled={loading}
                  className="min-w-0 flex-1 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] px-3.5 py-3 text-base text-[var(--esl-text-primary)] outline-none focus:border-[#E8242C] disabled:opacity-50 sm:py-2.5 sm:text-[13px]"
                />
                <button
                  type="button"
                  onClick={() => void send()}
                  disabled={!input.trim() || loading}
                  aria-label="Илгээх"
                  className="flex h-12 w-12 shrink-0 cursor-pointer items-center justify-center rounded-xl border-0 text-white transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 sm:h-11 sm:w-11"
                  style={{
                    background:
                      input.trim() && !loading ? BRAND : 'var(--esl-bg-section)',
                    color:
                      input.trim() && !loading ? '#fff' : 'var(--esl-text-muted)',
                  }}
                >
                  <SendHorizonal className="h-5 w-5" />
                </button>
              </div>
              </>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}

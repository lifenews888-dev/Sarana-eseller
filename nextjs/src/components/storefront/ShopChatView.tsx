'use client';

import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Send } from 'lucide-react';
import SafeImage from '@/components/ui/SafeImage';
import { useShopSite, useSitePath } from './ShopSiteContext';

type Msg = { id: string; senderRole: string; text: string | null; imageUrl: string | null; createdAt: string };

function timeLabel(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Дэлгүүрийн вэбсайт дээрх худалдан авагчийн чат: eseller-ийн самбар руу шилжүүлэхгүй,
 * дэлгүүрийн сайт дотроо тухайн дэлгүүртэй харилцана. Дэлгүүрийн эзэн самбарын "Чат"-аас хариулна.
 */
export default function ShopChatView({ shopId }: { shopId: string }) {
  const site = useShopSite();
  const sitePath = useSitePath();
  const router = useRouter();
  const [convId, setConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const token = typeof window !== 'undefined' ? localStorage.getItem('token') : null;

  // Нэвтрээгүй бол энэ сайтын нэвтрэх хуудас руу, буцаад энд ирнэ
  useEffect(() => {
    if (token) return;
    const back = `${window.location.pathname}${window.location.search}`;
    router.replace(`${sitePath('/login')}?redirect=${encodeURIComponent(back)}`);
  }, [token, router]); // eslint-disable-line react-hooks/exhaustive-deps

  // Чатыг нээнэ (?c= байвал тэрийг, үгүй бол энэ дэлгүүртэй харилцааг үүсгэнэ/олно)
  useEffect(() => {
    if (!token) return;
    const fromUrl = new URLSearchParams(window.location.search).get('c');
    if (fromUrl && /^[a-f\d]{24}$/i.test(fromUrl)) { setConvId(fromUrl); return; }
    let alive = true;
    fetch('/api/chat/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ shopId }),
    })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.id) throw new Error(d.error || 'Чат нээж чадсангүй');
        if (alive) setConvId(d.id);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => { alive = false; };
  }, [token, shopId]);

  const load = useCallback(async () => {
    if (!convId || !token) return;
    const r = await fetch(`/api/chat/conversations/${convId}/messages`, { headers: { Authorization: `Bearer ${token}` } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setError(d.error || 'Чат ачаалж чадсангүй'); setReady(true); return; }
    setMessages(Array.isArray(d.data) ? d.data : []);
    setReady(true);
  }, [convId, token]);

  // Дэлгүүрийн хариуг 5 секунд тутам шалгана
  useEffect(() => {
    if (!convId) return;
    void load();
    const t = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(t);
  }, [convId, load]);

  useEffect(() => { bottomRef.current?.scrollIntoView({ block: 'end' }); }, [messages.length]);

  async function send(e: FormEvent) {
    e.preventDefault();
    const content = text.trim();
    if (!content || !convId || !token || sending) return;
    setSending(true);
    try {
      const r = await fetch(`/api/chat/conversations/${convId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ content }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Илгээж чадсангүй');
      setText('');
      setMessages((m) => [...m, d.data]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Илгээж чадсангүй');
    } finally {
      setSending(false);
    }
  }

  const color = site?.primaryColor || '#E8242C';

  return (
    <main className="mx-auto flex max-w-2xl flex-col px-4 py-6" style={{ minHeight: 'calc(100vh - 4rem)' }}>
      <h1 className="m-0 text-xl font-black" style={{ color: 'var(--esl-text-primary)' }}>{site?.name}-тай чатлах</h1>
      <p className="m-0 mt-1 text-xs" style={{ color: 'var(--esl-text-muted)' }}>Дэлгүүр хариулмагц энд харагдана.</p>

      <div className="mt-4 flex-1 space-y-2 overflow-y-auto rounded-2xl border p-3" style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-card)', minHeight: 320 }}>
        {!ready && !error && <p className="py-10 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>Ачаалж байна…</p>}
        {ready && messages.length === 0 && (
          <p className="py-10 text-center text-sm" style={{ color: 'var(--esl-text-muted)' }}>Асуух зүйлээ бичээрэй.</p>
        )}
        {messages.map((m) => {
          const mine = m.senderRole === 'customer';
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className="max-w-[80%] rounded-2xl px-3 py-2 text-sm"
                style={mine ? { background: color, color: '#fff' } : { background: 'var(--esl-bg-section)', color: 'var(--esl-text-primary)' }}>
                {m.imageUrl && <SafeImage src={m.imageUrl} alt="" className="mb-1 max-h-48 rounded-lg" />}
                {m.text && <p className="m-0 whitespace-pre-wrap break-words">{m.text}</p>}
                <p className="m-0 mt-0.5 text-right text-[10px] opacity-70">{timeLabel(m.createdAt)}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}

      <form onSubmit={send} className="mt-3 flex gap-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Мессеж бичих…"
          maxLength={2000}
          disabled={!convId}
          className="h-12 flex-1 rounded-xl border px-4 text-sm outline-none"
          style={{ borderColor: 'var(--esl-border)', background: 'var(--esl-bg-input)', color: 'var(--esl-text-primary)' }}
        />
        <button type="submit" disabled={!convId || sending || !text.trim()} aria-label="Илгээх"
          className="flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border-0 text-white disabled:opacity-50" style={{ background: color }}>
          <Send className="h-5 w-5" />
        </button>
      </form>
    </main>
  );
}

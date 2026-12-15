'use client';

import { useCallback, useEffect, useState } from 'react';
import { Link2, Loader2, Unlink } from 'lucide-react';

type Status = {
  appConfigured: boolean; connected: boolean; account: string | null;
  expiresAt: string | null; refreshExpiresAt: string | null; shipTo: string; callbackUrl: string;
};

function headers(): Record<string, string> {
  let t: string | null = null;
  try { t = localStorage.getItem('token'); } catch {}
  return t ? { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' } : { 'Content-Type': 'application/json' };
}
const fmt = (s: string | null) => (s ? new Date(s).toLocaleDateString('mn-MN') : '—');

/** Албан ёсны AliExpress: апп түлхүүрийн дараа админ AliExpress бүртгэлээрээ нэг удаа зөвшөөрөл өгнө */
export default function AliExpressConnect({ onChange }: { onChange?: () => void }) {
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(() => {
    fetch('/api/admin/aliexpress', { headers: headers(), credentials: 'include' })
      .then((r) => r.json()).then((b) => (b?.success ? setSt(b.data) : setErr(b?.error || 'Алдаа'))).catch(() => setErr('Сүлжээний алдаа'));
  }, []);
  useEffect(() => { load(); }, [load]);

  const act = async (action: 'connect' | 'disconnect') => {
    if (action === 'disconnect' && !window.confirm('AliExpress бүртгэлийн холболтыг салгах уу? Хайлт, үнэ шинэчлэлт зогсоно.')) return;
    setBusy(true); setErr('');
    const b = await fetch('/api/admin/aliexpress', { method: 'POST', headers: headers(), credentials: 'include', body: JSON.stringify({ action }) })
      .then((r) => r.json()).catch(() => null);
    setBusy(false);
    if (!b?.success) { setErr(b?.error || 'Алдаа'); return; }
    if (action === 'connect' && b.data.url) { window.location.href = b.data.url; return; }
    load(); onChange?.();
  };

  if (!st) return err ? <p className="m-0 text-xs text-red-600">{err}</p> : <Loader2 size={16} className="animate-spin text-[var(--esl-text-muted)]" />;

  return (
    <div className="space-y-2 rounded-xl border border-[var(--esl-border)] bg-[var(--esl-bg-section)] p-3">
      <p className="m-0 text-xs font-bold text-[var(--esl-text-primary)]">AliExpress бүртгэлийн холболт</p>
      <ol className="m-0 space-y-1 pl-4 text-[11px] text-[var(--esl-text-muted)]">
        <li>openservice.aliexpress.com дээр Dropshipping ангиллын апп үүсгэж батлуулна. Аппын Callback URL-д дараах хаягийг оруулна:
          <code className="ml-1 select-all break-all rounded bg-[var(--esl-bg-card)] px-1 font-mono text-[var(--esl-text-primary)]">{st.callbackUrl}</code></li>
        <li>App Key, App Secret-ээ дээр хадгалаад «Шинэчлэх» дарна.</li>
        <li>«AliExpress бүртгэлээ холбох» дарж AliExpress-ийн хуудсанд өөрөө нэвтэрч зөвшөөрнө.</li>
      </ol>
      {st.connected ? (
        <p className="m-0 text-xs text-emerald-700">
          Холбогдсон{st.account ? ` · ${st.account}` : ''} · токен {fmt(st.expiresAt)} хүртэл (автоматаар сунгагдана{st.refreshExpiresAt ? `, ${fmt(st.refreshExpiresAt)} хүртэл` : ''}) · хүргэлтийн улс {st.shipTo}
        </p>
      ) : (
        <p className="m-0 text-xs text-amber-700">{st.appConfigured ? 'Апп түлхүүр бэлэн — бүртгэлээ холбоход л үлдлээ.' : 'Эхлээд App Key, App Secret тохируулна.'}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={() => act('connect')} disabled={busy || !st.appConfigured}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border-none bg-[var(--esl-brand)] px-3 py-2 text-xs font-bold text-white disabled:opacity-50">
          {busy ? <Loader2 size={13} className="animate-spin" /> : <Link2 size={13} />} {st.connected ? 'Дахин холбох' : 'AliExpress бүртгэлээ холбох'}
        </button>
        {st.connected && (
          <button type="button" onClick={() => act('disconnect')} disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--esl-border)] bg-transparent px-3 py-2 text-xs text-[var(--esl-text-muted)]">
            <Unlink size={13} /> Салгах
          </button>
        )}
      </div>
      {err && <p className="m-0 text-xs text-red-600">{err}</p>}
    </div>
  );
}

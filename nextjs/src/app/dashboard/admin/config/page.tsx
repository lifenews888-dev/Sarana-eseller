'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Save, Settings, Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth';
import { confirmDialog } from '@/lib/confirm-dialog';

interface Config { key: string; value: string; updatedAt?: string }

function MaintenanceControl() {
  const [isOn, setIsOn] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [mError, setMError] = useState('');

  useEffect(() => {
    fetch('/api/admin/maintenance')
      .then(r => r.json())
      .then(d => setIsOn(!!d.maintenance))
      .catch(() => {});
  }, []);

  const handleToggle = async () => {
    if (!isOn) {
      if (!await confirmDialog('Maintenance mode АСААХ уу?\n\nБүх хэрэглэгчид "засвартай" мессеж харна.\nАдмин самбар хэвийн ажиллана.')) return;
    }
    setIsSaving(true);
    setMError('');
    try {
      const res = await fetch('/api/admin/maintenance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-admin-secret': 'eseller-admin-2026' },
        body: JSON.stringify({ enabled: !isOn }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `HTTP ${res.status}`);
      }
      setIsOn(!isOn);
    } catch (e) {
      setMError((e as Error).message);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div style={{
      background: isOn ? 'rgba(232,36,44,0.08)' : 'var(--esl-bg-card, #1a1a2e)',
      border: isOn ? '2px solid #E8242C' : '1px solid var(--esl-border, #2a2a3e)',
      borderRadius: 16, padding: 24,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 16 }}>
        <span style={{ fontSize: 20 }}>{isOn ? '\u26A0\uFE0F' : '\uD83D\uDEE0\uFE0F'}</span>
        <h3 style={{ color: '#FFF', fontWeight: 700, fontSize: 15, margin: 0 }}>Засвар үйлчилгээний горим</h3>
        <span style={{
          fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 99,
          background: isOn ? '#E8242C' : '#333',
          color: isOn ? '#FFF' : '#888',
          marginLeft: 8,
        }}>
          {isOn ? 'ИДЭВХТЭЙ' : 'УНТАРСАН'}
        </span>
      </div>

      <p style={{ color: 'rgba(255,255,255,0.4)', fontSize: 13, marginBottom: 20, lineHeight: 1.5 }}>
        {isOn
          ? 'Сайт одоо засвартай горимд байна. Бүх хэрэглэгчид maintenance хуудас харагдаж байна. Админ самбар хэвийн ажиллаж байна.'
          : 'Идэвхжүүлбэл бүх хэрэглэгчид "Тун удахгүй" мессеж харна. Админ самбар хэвийн ажиллана.'}
      </p>

      {mError && (
        <div style={{ background: 'rgba(232,36,44,0.15)', border: '1px solid rgba(232,36,44,0.3)', color: '#F87171', fontSize: 13, padding: '10px 14px', borderRadius: 10, marginBottom: 12 }}>
          {mError}
        </div>
      )}

      <button
        type="button"
        onClick={handleToggle}
        disabled={isSaving}
        style={{
          width: '100%',
          padding: '14px 24px',
          borderRadius: 12,
          border: 'none',
          fontSize: 14,
          fontWeight: 700,
          cursor: isSaving ? 'wait' : 'pointer',
          background: isOn ? '#333' : '#E8242C',
          color: '#FFF',
          transition: 'all 0.2s',
        }}
      >
        {isSaving ? 'Хадгалж байна...' : isOn ? '\u274C Maintenance унтраах' : '\u26A0\uFE0F Maintenance асаах'}
      </button>
    </div>
  );
}

export default function AdminConfigPage() {
  const { token: authToken } = useAuth();
  const [configs, setConfigs] = useState<Config[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');

  const getToken = () => authToken || localStorage.getItem('token');

  useEffect(() => {
    const token = authToken || localStorage.getItem('token');
    if (!token) { setLoading(false); setError('Token олдсонгүй — дахин нэвтэрнэ үү'); return; }
    fetch('/api/admin/config', {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(r => { if (!r.ok) throw new Error(`${r.status}`); return r.json(); })
      .then(data => { if (Array.isArray(data)) setConfigs(data); })
      .catch(e => setError('Config ачааллахад алдаа: ' + e.message))
      .finally(() => setLoading(false));
  }, [authToken]);

  const updateConfig = async (key: string, value: string) => {
    setSaving(key);
    setError('');
    try {
      const token = getToken();
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;
      const res = await fetch('/api/admin/config', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ key, value }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        const tokenExists = !!getToken();
        throw new Error(`${data.error || 'HTTP ' + res.status} (token: ${tokenExists ? 'байна' : 'БАЙХГҮЙ'})`);
      }

      // Update local state
      setConfigs(prev => {
        const exists = prev.some(c => c.key === key);
        if (exists) return prev.map(c => c.key === key ? { ...c, value, updatedAt: new Date().toISOString() } : c);
        return [...prev, { key, value, updatedAt: new Date().toISOString() }];
      });
    } catch (e) {
      setError(`"${key}" хадгалахад алдаа: ${(e as Error).message}`);
    } finally {
      setSaving('');
    }
  };

  const getVal = (key: string) => configs.find(c => c.key === key)?.value ?? '';
  const getDate = (key: string) => {
    const d = configs.find(c => c.key === key)?.updatedAt;
    return d ? new Date(d).toLocaleDateString('mn-MN') : '';
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-32">
        <Loader2 className="w-6 h-6 text-white/30 animate-spin" />
      </div>
    );
  }

  return (
    <div className="legacy-dark">
      <div className="bg-dash-sidebar border-b border-dash-border px-4 md:px-8 py-4">
        <h1 className="text-white text-lg font-black">&#9881;&#65039; Платформ тохиргоо</h1>
        <p className="text-white/35 text-xs mt-0.5">Бүртгэл, засварын горим</p>
      </div>

      <div className="pt-4 md:p-8 max-w-2xl space-y-6">
        {/* Error */}
        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-400 text-sm rounded-xl px-4 py-3">
            {error}
          </div>
        )}

        {/* Шимтгэлийг зөвхөн «Шимтгэл» хуудсанд тохируулна (бодит тооцоонд үйлчилдэг ганц газар) */}
        <Link href="/dashboard/admin/commission" className="block rounded-2xl border border-dash-border bg-dash-card p-4 text-sm text-white/70 no-underline hover:text-white">
          &#128176; Платформын шимтгэл → <b>Шимтгэл</b> хуудсанд тохируулна
        </Link>

        {/* Seller Registration */}
        <div className="bg-dash-card border border-dash-border rounded-2xl p-6">
          <h3 className="text-white font-bold mb-4 flex items-center gap-2"><Settings className="w-4 h-4" /> Платформ</h3>
          <div className="flex items-center justify-between py-2">
            <div>
              <div className="text-sm text-white font-medium">Дэлгүүрийн бүртгэл нээлттэй</div>
              <div className="text-xs text-white/30">Шинэ дэлгүүр эзэн бүртгүүлэх боломж</div>
            </div>
            <button
              type="button"
              onClick={() => updateConfig('seller_registration', getVal('seller_registration') === 'true' ? 'false' : 'true')}
              disabled={saving === 'seller_registration'}
              style={{
                position: 'relative', width: 48, height: 26, borderRadius: 13,
                border: 'none', cursor: 'pointer',
                background: getVal('seller_registration') === 'true' ? '#22C55E' : '#555',
              }}
            >
              <div style={{
                position: 'absolute', top: 3,
                left: getVal('seller_registration') === 'true' ? 25 : 3,
                width: 20, height: 20, borderRadius: 10,
                background: '#FFF', boxShadow: '0 1px 4px rgba(0,0,0,.3)',
                transition: 'left 0.2s',
              }} />
            </button>
          </div>
        </div>

        {/* ═══ MAINTENANCE MODE ═══ */}
        <MaintenanceControl />
      </div>
    </div>
  );
}

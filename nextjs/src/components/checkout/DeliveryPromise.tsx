'use client';

import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Loader2 } from 'lucide-react';
import { useToast } from '@/components/shared/Toast';
import { confirmDialog } from '@/lib/confirm-dialog';

type Order = {
  id: string;
  status: string;
  deliveryDueAt?: string | null;
  deliveredAt?: string | null;
  escrowStatus?: string | null;
  refundReason?: string | null;
  isBuyer?: boolean;
};

const fmt = (d: string) => new Date(d).toLocaleDateString('mn-MN', { month: 'long', day: 'numeric', weekday: 'short' });

/** Захиалгын хуудас: дэлгүүрийн амласан хүргэлтийн эцсийн хугацаа, хэтэрвэл "цуцлаад мөнгөө буцааж авах" */
export default function DeliveryPromise({ order, onChanged }: { order: Order; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  if (!order.deliveryDueAt) return null;

  const due = new Date(order.deliveryDueAt);
  const late = due.getTime() < now;
  const open = order.status !== 'delivered' && order.status !== 'cancelled';
  const canCancel = Boolean(order.isBuyer && open && late && (order.escrowStatus === 'HOLDING' || order.escrowStatus === 'DISPUTED'));

  async function cancel() {
    const ok = await confirmDialog('Захиалгаа цуцалж, төлсөн мөнгөө хэтэвчдээ буцааж авах уу? Энэ үйлдлийг буцаах боломжгүй.', { okText: 'Цуцалж буцаалт авах', danger: true });
    if (!ok) return;
    setBusy(true);
    const token = localStorage.getItem('token');
    const res = await fetch(`/api/orders/${order.id}/late-cancel`, {
      method: 'POST', credentials: 'include', headers: token ? { Authorization: `Bearer ${token}` } : {},
    }).catch(() => null);
    const b = await res?.json().catch(() => null);
    setBusy(false);
    if (res?.ok) {
      toast.show('Захиалга цуцлагдаж, мөнгө хэтэвчинд тань буцлаа', 'ok');
      onChanged();
    } else {
      toast.show(b?.error || 'Цуцалж чадсангүй', 'error');
    }
  }

  if (order.status === 'delivered' && order.deliveredAt) {
    const onTime = new Date(order.deliveredAt) <= due;
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4">
        <CheckCircle2 className={onTime ? 'text-emerald-500' : 'text-amber-500'} size={22} />
        <p className="m-0 text-sm text-[var(--esl-text-primary)]">
          {onTime ? 'Амласан хугацаандаа хүргэгдсэн' : 'Амласан хугацаанаас хоцорч хүргэгдсэн'} · {fmt(order.deliveredAt)}
        </p>
      </div>
    );
  }
  if (order.status === 'cancelled') {
    return order.refundReason ? (
      <div className="rounded-2xl border border-[var(--esl-border)] bg-[var(--esl-bg-card)] p-4 text-sm text-[var(--esl-text-secondary)]">
        Цуцлагдсан: {order.refundReason}. Төлсөн мөнгө хэтэвчинд буцсан.
      </div>
    ) : null;
  }

  return (
    <div className={`rounded-2xl border p-4 ${late ? 'border-amber-500/50 bg-amber-500/10' : 'border-[var(--esl-border)] bg-[var(--esl-bg-card)]'}`}>
      <div className="flex items-start gap-3">
        {late ? <AlertTriangle className="mt-0.5 shrink-0 text-amber-500" size={20} /> : <Clock className="mt-0.5 shrink-0 text-emerald-500" size={20} />}
        <div className="min-w-0 flex-1">
          <p className="m-0 text-sm font-bold text-[var(--esl-text-primary)]">
            {late ? `Хүргэлтийн хугацаа хэтэрсэн (${fmt(order.deliveryDueAt)})` : `Хамгийн оройдоо ${fmt(order.deliveryDueAt)} хүргэгдэнэ`}
          </p>
          <p className="m-0 mt-0.5 text-xs leading-relaxed text-[var(--esl-text-muted)]">
            {late
              ? canCancel
                ? 'Дэлгүүр амласан хугацаандаа хүргээгүй тул та захиалгаа цуцалж, дундын дансанд хадгалагдаж буй мөнгөө буцааж авах эрхтэй.'
                : 'Дэлгүүртэй холбогдоно уу.'
              : 'Дэлгүүрийн амласан хугацаа. Энэ хугацаанд хүргэгдээгүй бол захиалгаа цуцалж мөнгөө буцааж авах боломжтой.'}
          </p>
          {canCancel && (
            <button type="button" onClick={cancel} disabled={busy}
              className="mt-3 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border-none bg-amber-500 px-4 text-sm font-bold text-white disabled:opacity-60">
              {busy && <Loader2 size={15} className="animate-spin" />} Цуцалж мөнгөө буцааж авах
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

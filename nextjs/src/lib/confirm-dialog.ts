/**
 * Хуудас доторх баталгаажуулах цонх — window.confirm()-ын оронд.
 * Claude-ийн апп доторх хөтөч, зарим апп-ын WebView (Facebook, Instagram) window.confirm-ийг
 * шууд "Цуцлах" гэж хариулдаг тул "Хүргэсэн", "Төлбөр орсон" зэрэг товч ажиллахгүй байсан.
 */
export function confirmDialog(message: string, opts: { okText?: string; cancelText?: string; danger?: boolean } = {}): Promise<boolean> {
  if (typeof document === 'undefined') return Promise.resolve(false);
  return new Promise((resolve) => {
    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.style.cssText = 'position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(0,0,0,.55);backdrop-filter:blur(2px)';

    const box = document.createElement('div');
    box.style.cssText = 'width:100%;max-width:380px;border-radius:16px;padding:20px;background:var(--esl-bg-card,#1c1c22);color:var(--esl-text-primary,#fff);border:1px solid var(--esl-border,#2a2a33);box-shadow:0 20px 50px rgba(0,0,0,.4);font-family:inherit';

    const text = document.createElement('p');
    text.textContent = message;
    text.style.cssText = 'margin:0 0 18px;font-size:15px;line-height:1.5;white-space:pre-line';

    const row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px';
    const btn = (label: string, primary: boolean) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = `flex:1;padding:12px;border-radius:12px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;${primary
        ? `border:none;color:#fff;background:${opts.danger ? '#DC2626' : '#E8242C'}`
        : 'border:1px solid var(--esl-border,#2a2a33);background:transparent;color:var(--esl-text-primary,#fff)'}`;
      return b;
    };
    const cancel = btn(opts.cancelText || 'Болих', false);
    const ok = btn(opts.okText || 'Тийм', true);

    const close = (v: boolean) => {
      document.removeEventListener('keydown', onKey);
      overlay.remove();
      resolve(v);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter') close(true);
    };
    cancel.onclick = () => close(false);
    ok.onclick = () => close(true);
    overlay.onclick = (e) => { if (e.target === overlay) close(false); };
    document.addEventListener('keydown', onKey);

    row.append(cancel, ok);
    box.append(text, row);
    overlay.append(box);
    document.body.append(overlay);
    ok.focus();
  });
}

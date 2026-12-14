import type { ReactNode } from 'react';

/** **тод** → <strong> (HTML оруулахгүй — аюулгүй) */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part)
      ? <strong key={i} style={{ color: 'var(--esl-text-primary)' }}>{part.slice(2, -2)}</strong>
      : part,
  );
}

/**
 * Нийтлэлийн текстийг мөр мөрөөр нь харуулна: "## " дэд гарчиг, "- " / "• " жагсаалт, хоосон мөр = шинэ догол мөр,
 * **тод** бичиг. HTML-г тайлж оруулахгүй.
 */
export default function PostBody({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flushPara = () => {
    if (para.length) out.push(<p key={`p${out.length}`} className="m-0">{inline(para.join(' '))}</p>);
    para = [];
  };
  const flushList = () => {
    if (list.length) {
      out.push(
        <ul key={`u${out.length}`} className="m-0 list-disc space-y-1.5 pl-6">
          {list.map((li, i) => <li key={i}>{inline(li)}</li>)}
        </ul>,
      );
    }
    list = [];
  };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { flushPara(); flushList(); continue; }
    const h = line.match(/^#{1,3}\s+(.+)$/);
    if (h) {
      flushPara(); flushList();
      out.push(<h2 key={`h${out.length}`} className="m-0 pt-3 text-xl font-black leading-snug" style={{ color: 'var(--esl-text-primary)' }}>{h[1].replace(/\*\*/g, '')}</h2>);
      continue;
    }
    const li = line.match(/^(?:[-•*]|\d+[.)])\s+(.+)$/);
    if (li) { flushPara(); list.push(li[1]); continue; }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return <div className="space-y-5 text-[16px] leading-8" style={{ color: 'var(--esl-text-secondary)' }}>{out}</div>;
}

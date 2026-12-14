/** Нийтлэлийн текстийг догол мөр, "## " дэд гарчгаар харуулна (HTML оруулахгүй — аюулгүй) */
export default function PostBody({ content }: { content: string }) {
  const blocks = content.replace(/\r\n/g, '\n').split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className="space-y-5 text-[16px] leading-8" style={{ color: 'var(--esl-text-secondary)' }}>
      {blocks.map((b, i) => {
        const h = b.match(/^#{2,3}\s+(.+)$/);
        if (h && !b.includes('\n')) {
          return <h2 key={i} className="m-0 pt-3 text-xl font-black leading-snug" style={{ color: 'var(--esl-text-primary)' }}>{h[1]}</h2>;
        }
        return <p key={i} className="m-0 whitespace-pre-line">{b.replace(/^#{2,3}\s+/gm, '')}</p>;
      })}
    </div>
  );
}

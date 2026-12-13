import { useId } from 'react';

/**
 * eseller.mn брэндийн тэмдэг — улаан эрдэнийн чулуу (таван өнцөгт).
 * Эх файл: public/brand/eseller-mark.svg. 16px хүртэл жижигрэхэд уншигдахаар хийсэн.
 */
export default function EsellerLogo({ size = 28, className }: { size?: number; className?: string }) {
  const uid = useId().replace(/:/g, '');
  const g = `esl-g-${uid}`;
  const m = `esl-m-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={g} x1="8" y1="4" x2="56" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F43B40" />
          <stop offset="1" stopColor="#C0141D" />
        </linearGradient>
        <mask id={m}>
          <path d="M32 6 L58.5 24.5 L48 57.5 L16 57.5 L5.5 24.5 Z" fill="#fff" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
        </mask>
      </defs>
      <g mask={`url(#${m})`}>
        <rect width="64" height="64" fill={`url(#${g})`} />
        <path d="M32 2 L0 24.5 L32 24.5 Z" fill="#fff" fillOpacity=".32" />
        <path d="M32 2 L64 24.5 L32 24.5 Z" fill="#fff" fillOpacity=".16" />
        <path d="M0 24.5 L32 57.5 L0 64 Z" fill="#fff" fillOpacity=".08" />
        <path d="M64 24.5 L32 57.5 L64 64 Z" fill="#000" fillOpacity=".16" />
        <path d="M3 24.5 H61 M5.5 24.5 L32 57.5 L58.5 24.5" stroke="#fff" strokeOpacity=".6" strokeWidth="2.2" strokeLinejoin="round" />
      </g>
    </svg>
  );
}

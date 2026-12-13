import EsellerLogo from './EsellerLogo';

type Tone = 'auto' | 'light' | 'dark';

/**
 * eseller.mn лого (тэмдэг + бичиг). Бичиг нь жинхэнэ текст тул хайлт, уншигчид харагдана.
 * tone: auto = сайтын theme-ийн өнгө, light = бараан дэвсгэр дээр цагаан, dark = цайвар дэвсгэр дээр хар.
 */
export default function EsellerWordmark({
  size = 28,
  tone = 'auto',
  showText = true,
  textClassName = '',
}: {
  size?: number;
  tone?: Tone;
  showText?: boolean;
  textClassName?: string;
}) {
  const color = tone === 'light' ? '#FFFFFF' : tone === 'dark' ? '#14151A' : 'var(--esl-text-primary)';
  return (
    <span className="inline-flex items-center shrink-0" style={{ gap: Math.round(size * 0.3) }}>
      <EsellerLogo size={size} />
      {showText && (
        <span
          className={`font-extrabold leading-none whitespace-nowrap ${textClassName}`}
          style={{ color, fontSize: Math.round(size * 0.72), letterSpacing: '-0.02em' }}
        >
          eseller<span style={{ color: '#E8242C' }}>.mn</span>
        </span>
      )}
    </span>
  );
}

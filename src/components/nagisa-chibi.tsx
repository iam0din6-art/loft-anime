'use client';

export type KuboStyle =
  | 'classic'
  | 'sweater'
  | 'scarf'
  | 'cat'
  | 'visor'
  | 'headphones'
  | 'beret'
  | 'crown'
  | 'glasses'
  | 'ribbon'
  | 'halo';
export type CompanionId = 'nagisa' | 'sora' | 'ren' | 'mochi';
export type ChibiSize = 'sm' | 'md' | 'lg' | 'xl';

export const KUBO_STYLES: readonly KuboStyle[] = [
  'classic',
  'sweater',
  'scarf',
  'cat',
  'visor',
  'headphones',
  'beret',
  'crown',
  'glasses',
  'ribbon',
  'halo'
] as const;

export function resolveDefaultKuboStyle(season?: string | null): KuboStyle {
  return season === 'winter' ? 'sweater' : 'classic';
}

export interface CompanionMeta {
  id: CompanionId;
  name: string;
  src: string;
  aspectClass: string;
  crownX: number;
  crownY: number;
  eyeCenterX: number;
  eyeCenterY: number;
  neckX: number;
  neckY: number;
}

export const COMPANIONS: readonly CompanionMeta[] = [
  {
    id: 'nagisa',
    name: 'Nagisa Kubo',
    src: '/assets/nagisa-kubo.png',
    aspectClass: 'aspect-[193/289]',
    crownX: 98,
    crownY: 2,
    eyeCenterX: 87,
    eyeCenterY: 103,
    neckX: 92,
    neckY: 158
  },
  {
    id: 'sora',
    name: 'Sora',
    src: '/assets/companions/sora.png',
    aspectClass: 'aspect-[193/289]',
    crownX: 97,
    crownY: 7,
    eyeCenterX: 91,
    eyeCenterY: 100,
    neckX: 93,
    neckY: 155
  },
  {
    id: 'ren',
    name: 'Ren',
    src: '/assets/companions/ren.png',
    aspectClass: 'aspect-[193/289]',
    crownX: 95,
    crownY: 7,
    eyeCenterX: 99,
    eyeCenterY: 98,
    neckX: 95,
    neckY: 153
  },
  {
    id: 'mochi',
    name: 'Mochi',
    src: '/assets/companions/mochi.png',
    aspectClass: 'aspect-[193/289]',
    crownX: 101,
    crownY: 2,
    eyeCenterX: 93,
    eyeCenterY: 98,
    neckX: 93,
    neckY: 155
  }
] as const;

const SIZE_CLASSES: Record<ChibiSize, string> = {
  sm: 'h-16 w-[43px]',
  md: 'h-16 w-[43px] sm:h-20 sm:w-[53px]',
  lg: 'h-24 w-[64px] sm:h-28 sm:w-[75px]',
  xl: 'h-28 w-[75px]'
};

export function isValidKuboStyle(value: string | null | undefined): value is KuboStyle {
  return Boolean(value && (KUBO_STYLES as readonly string[]).includes(value));
}

export function isValidCompanionId(value: string | null | undefined): value is CompanionId {
  return Boolean(value && COMPANIONS.some((c) => c.id === value));
}

export function getCompanionMeta(id: CompanionId): CompanionMeta {
  return COMPANIONS.find((c) => c.id === id) || COMPANIONS[0];
}

export function NagisaChibi({
  companion = 'nagisa',
  accessory = 'classic',
  size = 'lg',
  className = '',
  mood = 'happy'
}: {
  companion?: CompanionId;
  accessory?: KuboStyle;
  size?: ChibiSize;
  className?: string;
  mood?: 'happy' | 'thinking';
}) {
  const meta = getCompanionMeta(companion);
  const dxHead = meta.crownX - 96;
  const dyHead = meta.crownY - 3;
  const dxEye = meta.eyeCenterX - 95;
  const dyEye = meta.eyeCenterY - 98;
  const dxNeck = meta.neckX - 95;
  const dyNeck = meta.neckY - 158;

  return (
    <span
      className={`relative inline-flex ${SIZE_CLASSES[size]} ${meta.aspectClass} shrink-0 items-end justify-center select-none ${className}`}
      style={{ aspectRatio: '193 / 289' }}
      role="img"
      aria-label={meta.name}
    >
      {/* Crisp cel-shaded Chibi Companion transparent PNG (strictly locked 193:289 proportions) */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        key={meta.src}
        src={meta.src}
        alt={meta.name}
        width={193}
        height={289}
        draggable={false}
        className={`block h-full w-full object-contain transition-transform duration-200 ${
          mood === 'thinking' ? '-rotate-2 scale-[1.03]' : ''
        }`}
      />

      {/* Landmark-calibrated Accessory Overlay matching each companion's crown, eyes & neck */}
      {accessory !== 'classic' && (
        <svg
          key={`${meta.id}-${accessory}`}
          viewBox="0 0 193 289"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Cozy Nordic Cable-Knit Winter Sweater */}
          {accessory === 'sweater' && (
            <g transform={`translate(${dxNeck}, ${dyNeck})`}>
              {/* Cozy lower sleeves covering cardigan cuffs while letting cheek hair drape naturally */}
              <path
                d="M56 188 L22 241 Q36 251 59 249 L68 206 Z"
                fill="#9f1239"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M134 188 L168 241 Q154 251 131 249 L122 206 Z"
                fill="#9f1239"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Main knitted sweater torso */}
              <path
                d="M60 169 Q95 162 130 169 L136 206 L128 256 Q95 262 62 256 L54 206 Z"
                fill="#be123c"
                stroke="#4c0519"
                strokeWidth="2.9"
                strokeLinejoin="round"
              />
              {/* Subtle vertical cable-knit shadow ribs */}
              <path
                d="M78 184 V246 M95 182 V246 M112 184 V246"
                stroke="#881337"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.48"
              />
              {/* Fair-Isle cream snowflake knit chest band */}
              <path d="M59 198 Q95 204 131 198" stroke="#fff1f2" strokeWidth="2.4" strokeDasharray="4 4" fill="none" />
              <path d="M58 214 Q95 220 132 214" stroke="#fff1f2" strokeWidth="2.4" strokeDasharray="4 4" fill="none" />
              {/* Center snowflake crystal motif */}
              <g stroke="#fff1f2" strokeWidth="2" strokeLinecap="round">
                <path d="M95 198 V215 M87 206.5 H103 M89.5 201 L100.5 212 M100.5 201 L89.5 212" />
              </g>
              {/* Cream ribbed cuffs */}
              <path
                d="M22 237 Q40 245 59 242 L58 250 Q38 253 21 246 Z"
                fill="#fff1f2"
                stroke="#4c0519"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              <path
                d="M168 237 Q150 245 131 242 L132 250 Q152 253 169 246 Z"
                fill="#fff1f2"
                stroke="#4c0519"
                strokeWidth="2.4"
                strokeLinejoin="round"
              />
              {/* Cream ribbed bottom hem */}
              <path
                d="M61 249 Q95 256 129 249 L128 258 Q95 264 62 258 Z"
                fill="#fff1f2"
                stroke="#4c0519"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
              {/* Plush folded turtleneck collar */}
              <path
                d="M72 153 Q95 161 118 153 C122 162, 120 173, 114 176 Q95 182 76 176 C70 173, 68 162, 72 153 Z"
                fill="#fff1f2"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M82 158 V173 M91 160 V176 M99 160 V176 M108 158 V173"
                stroke="#fecdd3"
                strokeWidth="2.1"
                strokeLinecap="round"
              />
            </g>
          )}

          {/* Cat Ears (crown) + Bell Choker (neck) */}
          {accessory === 'cat' && (
            <g>
              <g transform={`translate(${dxHead}, ${dyHead})`}>
                <path
                  d="M36 33 L26 -6 L69 14 Z"
                  fill="#b69ec2"
                  stroke="#3b2550"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                <path d="M40 26 L32 2 L61 15 Z" fill="#fda4af" />
                <path
                  d="M156 33 L166 -6 L123 14 Z"
                  fill="#b69ec2"
                  stroke="#3b2550"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
                <path d="M152 26 L160 2 L131 15 Z" fill="#fda4af" />
              </g>
              <g transform={`translate(${dxNeck}, ${dyNeck})`}>
                <path d="M77 156 Q95 165 113 156" stroke="#e11d48" strokeWidth="4.5" strokeLinecap="round" />
                <circle cx="95" cy="165" r="5.5" fill="#fbbf24" stroke="#78350f" strokeWidth="2.2" />
              </g>
            </g>
          )}

          {/* Cyber HUD Visor centered directly over eyes */}
          {accessory === 'visor' && (
            <g transform={`translate(${dxEye}, ${dyEye})`}>
              <path d="M26 94 L42 97" stroke="#38cbf8" strokeWidth="3.4" strokeLinecap="round" />
              <path d="M164 94 L148 97" stroke="#38cbf8" strokeWidth="3.4" strokeLinecap="round" />
              <rect
                x="42"
                y="82"
                width="36"
                height="31"
                rx="8"
                fill="rgba(56, 203, 248, 0.22)"
                stroke="#38cbf8"
                strokeWidth="3.2"
              />
              <rect
                x="112"
                y="82"
                width="36"
                height="31"
                rx="8"
                fill="rgba(56, 203, 248, 0.22)"
                stroke="#38cbf8"
                strokeWidth="3.2"
              />
              <path d="M78 96 H112" stroke="#38cbf8" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M48 89 L60 89" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M118 89 L130 89" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}

          {/* Round Anime Glasses centered directly over eyes */}
          {accessory === 'glasses' && (
            <g transform={`translate(${dxEye}, ${dyEye})`}>
              <path d="M28 95 L43 97" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M162 95 L147 97" stroke="#e2e8f0" strokeWidth="2.6" strokeLinecap="round" />
              <circle
                cx="60"
                cy="98"
                r="17"
                fill="rgba(224, 242, 254, 0.14)"
                stroke="#f59e0b"
                strokeWidth="3"
              />
              <circle
                cx="130"
                cy="98"
                r="17"
                fill="rgba(224, 242, 254, 0.14)"
                stroke="#f59e0b"
                strokeWidth="3"
              />
              <path d="M77 97 Q95 92 113 97" stroke="#f59e0b" strokeWidth="2.8" fill="none" strokeLinecap="round" />
              <path d="M51 90 L57 86" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
              <path d="M121 90 L127 86" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
            </g>
          )}

          {/* Cozy Winter Scarf seated around neck below chin */}
          {accessory === 'scarf' && (
            <g transform={`translate(${dxNeck}, ${dyNeck})`}>
              <path
                d="M100 165 L118 205 L99 210 L88 169 Z"
                fill="#be123c"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M100 200 L115 197" stroke="#fecdd3" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M101 209 L101 215 M108 207 L109 214 M114 205 L115 211" stroke="#fecdd3" strokeWidth="2.2" strokeLinecap="round" />
              <path
                d="M64 152 Q95 163 126 152 C131 160, 128 172, 122 175 Q95 182 68 175 C62 172, 59 160, 64 152 Z"
                fill="#e11d48"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M75 162 Q95 168 115 162" stroke="#fda4af" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Studio Gaming Headphones hugging outside of chibi hair & crown */}
          {accessory === 'headphones' && (
            <g transform={`translate(${dxHead}, ${dyHead})`}>
              <path
                d="M11 98 C11 -10, 181 -10, 181 98"
                stroke="#4f46e5"
                strokeWidth="8.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M11 98 C11 -10, 181 -10, 181 98"
                stroke="#818cf8"
                strokeWidth="3.2"
                strokeLinecap="round"
                fill="none"
              />
              <rect x="2" y="79" width="17" height="38" rx="8" fill="#1e1b4b" stroke="#818cf8" strokeWidth="3" />
              <rect x="7" y="88" width="5" height="20" rx="2.5" fill="#38cbf8" />
              <rect x="173" y="79" width="17" height="38" rx="8" fill="#1e1b4b" stroke="#818cf8" strokeWidth="3" />
              <rect x="180" y="88" width="5" height="20" rx="2.5" fill="#38cbf8" />
            </g>
          )}

          {/* Artist Beret perched cleanly on hair crown */}
          {accessory === 'beret' && (
            <g transform={`translate(${meta.crownX - 8}, ${meta.crownY + 7}) rotate(-10)`}>
              <ellipse cx="0" cy="0" rx="42" ry="13.5" fill="#9f1239" stroke="#4c0519" strokeWidth="3" />
              <path d="M-2 -13 L3 -20" stroke="#4c0519" strokeWidth="3.5" strokeLinecap="round" />
              <polygon
                points="20,-3 22.5,2 27.5,2 23.5,5 25,10 20,7 15,10 16.5,5 12.5,2 17.5,2"
                fill="#fde047"
              />
            </g>
          )}

          {/* Mini Royal Crown resting cleanly atop hair crown */}
          {accessory === 'crown' && (
            <g transform={`translate(${meta.crownX}, ${meta.crownY + 2})`}>
              <path
                d="M-19 9 L-22 -10 L-8 1 L0 -13 L8 1 L22 -10 L19 9 Z"
                fill="#fbbf24"
                stroke="#78350f"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <circle cx="0" cy="-1" r="3.2" fill="#e11d48" />
              <circle cx="-12.5" cy="2.5" r="2.3" fill="#38cbf8" />
              <circle cx="12.5" cy="2.5" r="2.3" fill="#38cbf8" />
            </g>
          )}

          {/* Cute Hair Ribbon clipped cleanly on top-right of hair crown */}
          {accessory === 'ribbon' && (
            <g transform={`translate(${meta.crownX + 32}, ${meta.crownY + 18}) rotate(22)`}>
              <path
                d="M0 0 L-16 -10 C-21 -3, -21 7, -14 11 Z"
                fill="#f43f5e"
                stroke="#4c0519"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path
                d="M0 0 L16 -10 C21 -3, 21 7, 14 11 Z"
                fill="#f43f5e"
                stroke="#4c0519"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <circle cx="0" cy="0" r="5" fill="#fda4af" stroke="#4c0519" strokeWidth="2.4" />
            </g>
          )}

          {/* Glowing Angel Halo floating cleanly above crown */}
          {accessory === 'halo' && (
            <g transform={`translate(${meta.crownX}, ${meta.crownY - 11})`}>
              <ellipse
                cx="0"
                cy="0"
                rx="32"
                ry="8"
                fill="none"
                stroke="#fde047"
                strokeWidth="4.5"
              />
              <ellipse
                cx="0"
                cy="0"
                rx="32"
                ry="8"
                fill="none"
                stroke="#fef9c3"
                strokeWidth="1.6"
              />
            </g>
          )}
        </svg>
      )}
    </span>
  );
}

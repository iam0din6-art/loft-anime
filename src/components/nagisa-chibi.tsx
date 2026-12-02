'use client';

export type KuboStyle = 'classic' | 'scarf' | 'cat' | 'visor' | 'headphones' | 'beret' | 'crown';

export const KUBO_STYLES: readonly KuboStyle[] = [
  'classic',
  'scarf',
  'cat',
  'visor',
  'headphones',
  'beret',
  'crown'
] as const;

export function isValidKuboStyle(value: string | null | undefined): value is KuboStyle {
  return Boolean(value && (KUBO_STYLES as readonly string[]).includes(value));
}

export function NagisaChibi({
  accessory = 'classic',
  className = 'h-24 w-auto',
  mood = 'happy'
}: {
  accessory?: KuboStyle;
  className?: string;
  mood?: 'happy' | 'thinking';
}) {
  return (
    <span
      className={`relative inline-block aspect-[193/289] shrink-0 select-none ${className}`}
      role="img"
      aria-label="Nagisa Kubo"
    >
      {/* Crisp cel-shaded Chibi Nagisa Kubo transparent PNG */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/assets/nagisa-kubo.png"
        alt="Nagisa Kubo"
        draggable={false}
        className={`h-full w-full object-contain transition-transform duration-200 ${
          mood === 'thinking' ? '-rotate-2 scale-[1.03]' : ''
        }`}
      />

      {/* Pixel-locked Accessory Overlay matching exact 193x289 coordinates */}
      {accessory !== 'classic' && (
        <svg
          viewBox="0 0 193 289"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Cat Ears + Bell Choker */}
          {accessory === 'cat' && (
            <g>
              <path
                d="M40 34 L28 -5 L74 16 Z"
                fill="#b69ec2"
                stroke="#3b2550"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path d="M44 27 L35 3 L66 18 Z" fill="#fda4af" />
              <path
                d="M148 34 L160 -5 L114 16 Z"
                fill="#b69ec2"
                stroke="#3b2550"
                strokeWidth="3.2"
                strokeLinejoin="round"
              />
              <path d="M144 27 L153 3 L122 18 Z" fill="#fda4af" />
              {/* Cute bell choker on neck */}
              <path d="M76 151 Q90 159 104 151" stroke="#e11d48" strokeWidth="4.5" strokeLinecap="round" />
              <circle cx="90" cy="159" r="5.5" fill="#fbbf24" stroke="#78350f" strokeWidth="2.2" />
            </g>
          )}

          {/* Cyber HUD Visor / Glasses (locked precisely over Nagisa's eyes) */}
          {accessory === 'visor' && (
            <g>
              <path d="M22 93 L35 96" stroke="#38cbf8" strokeWidth="3.4" strokeLinecap="round" />
              <path d="M147 93 L134 96" stroke="#38cbf8" strokeWidth="3.4" strokeLinecap="round" />
              <rect
                x="35"
                y="82"
                width="36"
                height="32"
                rx="9"
                fill="rgba(56, 203, 248, 0.24)"
                stroke="#38cbf8"
                strokeWidth="3.2"
              />
              <rect
                x="98"
                y="82"
                width="36"
                height="32"
                rx="9"
                fill="rgba(56, 203, 248, 0.24)"
                stroke="#38cbf8"
                strokeWidth="3.2"
              />
              <path d="M71 96 H98" stroke="#38cbf8" strokeWidth="3.5" strokeLinecap="round" />
              <path d="M41 88 L53 88" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M104 88 L116 88" stroke="#e0f2fe" strokeWidth="2.4" strokeLinecap="round" />
            </g>
          )}

          {/* Cozy Winter Scarf (locked tightly around her neck & collar at y=144..204) */}
          {accessory === 'scarf' && (
            <g>
              {/* Hanging knit tail draped cleanly over her cardigan right chest */}
              <path
                d="M95 162 L114 202 L94 207 L83 166 Z"
                fill="#be123c"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M95 197 L111 194" stroke="#fecdd3" strokeWidth="2.4" strokeLinecap="round" />
              <path d="M96 206 L96 213 M103 204 L104 212 M110 202 L111 209" stroke="#fecdd3" strokeWidth="2.2" strokeLinecap="round" />
              {/* Snug neck wrap covering collar seam */}
              <path
                d="M59 148 Q90 160 121 148 C126 156, 123 168, 117 171 Q90 179 63 171 C57 168, 54 156, 59 148 Z"
                fill="#e11d48"
                stroke="#4c0519"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path d="M70 158 Q90 165 110 158" stroke="#fda4af" strokeWidth="2.2" strokeLinecap="round" fill="none" />
            </g>
          )}

          {/* Studio Gaming Headphones */}
          {accessory === 'headphones' && (
            <g>
              <path
                d="M9 102 C8 2, 176 2, 175 102"
                stroke="#6366f1"
                strokeWidth="8.5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M9 102 C8 2, 176 2, 175 102"
                stroke="#a5b4fc"
                strokeWidth="3"
                strokeLinecap="round"
                fill="none"
              />
              <rect x="-2" y="83" width="18" height="39" rx="8" fill="#1e1b4b" stroke="#818cf8" strokeWidth="3" />
              <rect x="3" y="92" width="5" height="21" rx="2.5" fill="#38cbf8" />
              <rect x="168" y="83" width="18" height="39" rx="8" fill="#1e1b4b" stroke="#818cf8" strokeWidth="3" />
              <rect x="176" y="92" width="5" height="21" rx="2.5" fill="#38cbf8" />
            </g>
          )}

          {/* Artist Beret */}
          {accessory === 'beret' && (
            <g transform="translate(80, 12) rotate(-13)">
              <ellipse cx="0" cy="0" rx="45" ry="15" fill="#9f1239" stroke="#4c0519" strokeWidth="3" />
              <path d="M-2 -15 L3 -23" stroke="#4c0519" strokeWidth="3.5" strokeLinecap="round" />
              <polygon
                points="22,-3 24.5,2 29.5,2 25.5,5 27,10 22,7 17,10 18.5,5 14.5,2 19.5,2"
                fill="#fde047"
              />
            </g>
          )}

          {/* Mini Royal Crown */}
          {accessory === 'crown' && (
            <g transform="translate(96, 6)">
              <path
                d="M-21 10 L-24 -10 L-9 1 L0 -15 L9 1 L24 -10 L21 10 Z"
                fill="#fbbf24"
                stroke="#78350f"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <circle cx="0" cy="-1" r="3.4" fill="#e11d48" />
              <circle cx="-13" cy="2.5" r="2.4" fill="#6366f1" />
              <circle cx="13" cy="2.5" r="2.4" fill="#6366f1" />
            </g>
          )}
        </svg>
      )}
    </span>
  );
}

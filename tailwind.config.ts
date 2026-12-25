import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: [
    'variant',
    [
      '&:where([data-theme="anilili"] *, [data-theme="animeflix"] *, [data-theme="dark"] *, [data-theme="oled"] *, [data-theme="cafe"] *, [data-theme="sakura"] *, [data-theme="emerald"] *, [data-theme="sunset"] *, [data-theme="midnight"] *, [data-theme="crimson"] *)'
    ]
  ],
  content: ['./src/**/*.{ts,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        bg: 'rgb(var(--c-bg) / <alpha-value>)',
        surface: 'rgb(var(--c-surface) / <alpha-value>)',
        card: 'rgb(var(--c-card) / <alpha-value>)',
        raised: 'rgb(var(--c-raised) / <alpha-value>)',
        line: 'rgb(var(--c-line) / <alpha-value>)',
        text: 'rgb(var(--c-text) / <alpha-value>)',
        muted: 'rgb(var(--c-muted) / <alpha-value>)',
        accent: 'rgb(var(--c-accent) / <alpha-value>)',
        'accent-hi': 'rgb(var(--c-accent-hi) / <alpha-value>)'
      },
      opacity: {
        8: '0.08',
        12: '0.12',
        18: '0.18',
        78: '0.78',
        82: '0.82',
        84: '0.84',
        86: '0.86',
        88: '0.88',
        92: '0.92',
        94: '0.94',
        96: '0.96',
        97: '0.97'
      },
      fontFamily: {
        sans: ['var(--font-jakarta)', 'system-ui', 'sans-serif'],
        display: ['var(--font-outfit)', 'var(--font-jakarta)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
        '3xl': '1.5rem'
      },
      maxWidth: {
        wrap: '1440px'
      },
      keyframes: {
        viewIn: {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' }
        },
        shimmer: {
          from: { backgroundPosition: '200% 0' },
          to: { backgroundPosition: '-200% 0' }
        }
      },
      animation: {
        viewIn: 'viewIn 500ms cubic-bezier(0.22, 1, 0.36, 1)',
        shimmer: 'shimmer 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite'
      }
    }
  },
  plugins: []
};

export default config;
import type { Config } from 'tailwindcss';

// Design tokens: indigo-to-teal brand, semantic status colours and three font families.
const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: { 50: '#eef2ff', 100: '#e0e7ff', 300: '#a5b4fc', 400: '#818cf8', 500: '#6366f1', 600: '#4f46e5', 700: '#4338ca' },
        teal: { 300: '#5eead4', 400: '#2dd4bf', 500: '#14b8a6', 600: '#0d9488' },
        granted: { DEFAULT: '#10b981', soft: 'rgba(16,185,129,0.14)', ink: '#047857' },
        pending: { DEFAULT: '#f59e0b', soft: 'rgba(245,158,11,0.16)', ink: '#b45309' },
        withdrawn: { DEFAULT: '#f43f5e', soft: 'rgba(244,63,94,0.14)', ink: '#be123c' },
      },
      fontFamily: {
        heading: ['var(--font-heading)', 'system-ui', 'sans-serif'],
        sans: ['var(--font-body)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'monospace'],
      },
      borderRadius: { '2xl': '1rem', '3xl': '1.5rem' },
      boxShadow: {
        layered: '0 1px 0 rgba(255,255,255,0.7) inset, 0 1px 2px rgba(15,23,42,0.06), 0 12px 32px -12px rgba(15,23,42,0.22)',
        'layered-dark': '0 1px 0 rgba(255,255,255,0.06) inset, 0 1px 2px rgba(0,0,0,0.4), 0 16px 40px -14px rgba(0,0,0,0.6)',
        glow: '0 0 0 1px rgba(99,102,241,0.25), 0 10px 40px -10px rgba(99,102,241,0.55)',
      },
      backgroundImage: {
        'brand-gradient': 'linear-gradient(135deg, #6366f1 0%, #14b8a6 100%)',
      },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        float: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-6px)' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s linear infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;

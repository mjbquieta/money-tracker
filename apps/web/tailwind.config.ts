import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: [
    './app/components/**/*.{js,vue,ts}',
    './app/layouts/**/*.vue',
    './app/pages/**/*.vue',
    './app/plugins/**/*.{js,ts}',
    './app/app.vue',
    './app/error.vue',
  ],
  theme: {
    extend: {
      colors: {
        // Obsidian Bento surfaces (Dark default)
        obsidian: {
          950: '#0B0E14',
          900: '#131822',
          850: '#1A2130',
          800: '#1E2636',
        },
        // Accents
        mint: {
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
        },
        coral: {
          400: '#FB7185',
          500: '#F43F5E',
          600: '#E11D48',
        },
        amber: {
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
        },
        // Semantic aliases kept compatible with shared auth/settings components
        primary: {
          50: '#ecfdf5',
          100: '#d1fae5',
          200: '#a7f3d0',
          300: '#6ee7b7',
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
          700: '#047857',
          800: '#065f46',
          900: '#064e3b',
          950: '#022c22',
        },
        secondary: {
          50: '#F8FAFC',
          100: '#f1f5f9',
          200: '#E2E8F0',
          300: '#cbd5e1',
          400: '#94A3B8',
          500: '#64748B',
          600: '#475569',
          700: '#334155',
          800: '#1E2636',
          900: '#0F172A',
          950: '#0B0E14',
        },
        warning: {
          50: '#fffbeb',
          100: '#fef3c7',
          200: '#fde68a',
          400: '#FBBF24',
          500: '#F59E0B',
          600: '#D97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
        danger: {
          50: '#fff1f2',
          100: '#ffe4e6',
          200: '#fecdd3',
          400: '#FB7185',
          500: '#F43F5E',
          600: '#E11D48',
          700: '#be123c',
          800: '#9f1239',
          900: '#881337',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      borderColor: {
        hairline: 'rgba(255, 255, 255, 0.07)',
        'hairline-hover': 'rgba(255, 255, 255, 0.14)',
      },
      boxShadow: {
        card: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
        'card-hover': '0 2px 6px -1px rgb(0 0 0 / 0.08)',
        elevated: '0 12px 32px -4px rgb(0 0 0 / 0.35)',
      },
    },
  },
  plugins: [],
} satisfies Config;

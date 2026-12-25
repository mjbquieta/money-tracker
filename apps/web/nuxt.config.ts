// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  compatibilityDate: '2025-07-15',
  devtools: { enabled: true },

  devServer: {
    host: '0.0.0.0',
    port: 3000,
  },

  css: ['~/assets/css/main.css'],

  app: {
    head: {
      title: 'Prospera',
      titleTemplate: '%s | Prospera',
      meta: [
        {
          name: 'description',
          content:
            'Prospera: calm, continuous personal cashflow tracking for monthly budgets, activity, and automated recurring finances.',
        },
        { name: 'theme-color', content: '#0B0E14' },
      ],
      link: [
        { rel: 'icon', type: 'image/png', href: '/prospera-icon.png' },
        { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
        {
          rel: 'preconnect',
          href: 'https://fonts.gstatic.com',
          crossorigin: '',
        },
        {
          rel: 'stylesheet',
          href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap',
        },
      ],
      script: [
        {
          innerHTML: `(function(){var t=localStorage.getItem('theme-preference');if(t!=='light'&&(t!=='system'||matchMedia('(prefers-color-scheme:dark)').matches))document.documentElement.classList.add('dark')})()`,
        },
      ],
    },
  },

  runtimeConfig: {
    public: {
      apiBaseUrl: process.env.NUXT_PUBLIC_API_BASE_URL || '',
    },
  },

  nitro: {
    devProxy: {
      '/api/': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },

  modules: ['@pinia/nuxt', '@nuxtjs/tailwindcss', '@vite-pwa/nuxt'],

  tailwindcss: {
    cssPath: '~/assets/css/main.css',
  },

  pwa: {
    registerType: 'autoUpdate',
    manifest: {
      name: 'Prospera',
      short_name: 'Prospera',
      description:
        'Personal cashflow management to track income, expenses, budgets, and recurring bills.',
      theme_color: '#0B0E14',
      background_color: '#0B0E14',
      display: 'standalone',
      orientation: 'portrait-primary',
      icons: [
        {
          src: '/prospera-icon.png',
          sizes: '192x192',
          type: 'image/png',
        },
        {
          src: '/prospera-icon.png',
          sizes: '512x512',
          type: 'image/png',
        },
        {
          src: '/prospera-icon.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      navigateFallback: null,
      globPatterns: ['**/*.{js,css,html,png,svg,ico,woff2}'],
      runtimeCaching: [
        {
          urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|svg|gif|webp)$/,
          handler: 'CacheFirst',
          options: {
            cacheName: 'images',
            expiration: {
              maxEntries: 60,
              maxAgeSeconds: 30 * 24 * 60 * 60, // 30 days
            },
          },
        },
      ],
    },
    client: {
      installPrompt: true,
    },
    devOptions: {
      enabled: false,
    },
  },
});

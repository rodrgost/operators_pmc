export default defineNuxtConfig({
  compatibilityDate: '2026-11-08',
  devtools: { enabled: false },
  ssr: false,
  spaLoadingTemplate: 'spa-loading-template.html',
  css: [
    '@fontsource/barlow-condensed/latin-700.css',
    '@fontsource/barlow-semi-condensed/latin-400.css',
    '@fontsource/barlow-semi-condensed/latin-600.css',
    '@fontsource/barlow-semi-condensed/latin-700.css',
    '~/assets/design-tokens.css',
    '~/assets/visual-primitives.css',
    '~/assets/main.css',
    '~/assets/command-mobile.css',
    '~/assets/company-creation.css',
  ],
  runtimeConfig: { apiBase: process.env.API_BASE || 'http://127.0.0.1:3001', public: { storageMode: process.env.NUXT_PUBLIC_STORAGE_MODE || 'server', browserWorkerUrl: process.env.NUXT_PUBLIC_BROWSER_WORKER_URL || '/browser-game-worker.js' } },
  app: {
    head: {
      title: 'OPERATORS — PMC Command',
      viewport: 'width=device-width, initial-scale=1, viewport-fit=cover',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg?v=shield' },
        { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/favicon-32.png?v=shield' },
        { rel: 'apple-touch-icon', href: '/apple-touch-icon.png?v=shield' },
        { rel: 'manifest', href: '/manifest.webmanifest?v=graphite' },
      ],
      meta: [
        { name: 'theme-color', content: '#191D1C' },
        { name: 'apple-mobile-web-app-title', content: 'OPERATORS' },
        { name: 'description', content: 'Centro de comando estratégico de uma companhia militar privada.' },
      ],
    },
  },
})

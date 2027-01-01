/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin, runnerImport } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// Dev: the viewer runs on :5173 and proxies /api to `bsim serve` (serve.host / serve.port in
// configs/default.yaml). Production: `npm run build` writes dist/, which `bsim serve` serves at /.

// GET /api routes the service worker never caches: your labels and notebook and the server's
// state (`NO_STORE_PATHS` in src/bsim/api/app.py; tests/test_api.py keeps them in step), and the
// CSV downloads. The one no-store route cached is /dossier/{unit}: network first never shows it
// stale online, and offline a unit page keeps its dossier (its label count as last seen).
// Matched against the whole URL, from the origin on.
export const NETWORK_ONLY = String.raw`^https?://[^/]+/api/(?:labels|notebook|meta|export/)`

// The offline app (DESIGN.md §11.1, D136): a service worker precaches the viewer's shell (every
// built file but the source maps), so every page opens without the server; the answers of /api
// GETs are cached as they are fetched, network first: online, every answer comes from the server
// (a 304 against the build's ETag when unchanged, M109), as fresh as without the worker;
// offline, the last answer for that URL is served. A new build waits until you reload (the
// banner of components/AppBanner.tsx), so a page is never swapped under you.
const API_ENTRIES = 1000 // /api answers kept (least recently used dropped first)

/** Every page's name and description, for the heads the server writes (src/lib/heads.ts). */
const pagesJson = (): Plugin => ({
  name: 'pages-json',
  apply: 'build',
  async generateBundle() {
    const { module } = await runnerImport<{ headTexts: () => unknown }>('/src/lib/heads.ts')
    this.emitFile({ type: 'asset', fileName: 'pages.json', source: JSON.stringify(module.headTexts()) })
  },
})

export default defineConfig({
  plugins: [
    react(),
    pagesJson(),
    VitePWA({
      registerType: 'prompt',
      injectRegister: false, // main.tsx registers it (production builds only)
      includeAssets: ['favicon.svg'],
      manifest: {
        name: 'מקבילות בתנ״ך',
        short_name: 'מקבילות',
        description: 'מקבילות, הדים ודפוסים לאורך התנ״ך.',
        lang: 'he',
        dir: 'rtl',
        id: '/', // as when `/` was the start page: an installed app stays the same app
        start_url: '/browse',
        scope: '/',
        display: 'standalone',
        background_color: '#faf6ee', // --bg (styles/global.css)
        theme_color: '#6b4f2a', // the icon's
        icons: [
          { src: '/favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
          { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        // the English name, for the browsers that read localized manifest members (others show
        // the Hebrew one); not in the plugin's types, hence the spread
        ...{
          name_localized: { en: { value: 'Tanakh Similarity', lang: 'en', dir: 'ltr' } },
          short_name_localized: { en: { value: 'Tanakh Similarity', lang: 'en', dir: 'ltr' } },
        },
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        // the API, FastAPI's own pages, the share cards and what search engines read are the
        // server's, never the viewer's index.html
        navigateFallbackDenylist: [/^\/api(?:\/|$)/, /^\/docs/, /^\/redoc/, /^\/openapi\.json/, /^\/cards\//, /^\/robots\.txt$/, /^\/sitemap/],
        clientsClaim: true, // the first visit is offline-ready without a reload
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          { urlPattern: new RegExp(NETWORK_ONLY), handler: 'NetworkOnly' },
          {
            urlPattern: /^https?:\/\/[^/]+\/api\//,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'bsim-api',
              cacheableResponse: { statuses: [200] }, // never an error or a 503 while loading
              expiration: { maxEntries: API_ENTRIES, purgeOnQuotaError: true },
            },
          },
        ],
      },
    }),
  ],
  server: {
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  build: {
    outDir: 'dist',
    rollupOptions: {
      output: {
        // the libraries in a chunk of their own: they change far less often than the viewer, so the
        // browser keeps them across rebuilds; d3-hierarchy stays with the one page that uses it
        manualChunks: (id) =>
          /node_modules\/(react|react-dom|scheduler|react-router|@tanstack)\//.test(id) ? 'vendor' : undefined,
      },
    },
  },
  // component tests opt in with `// @vitest-environment jsdom`; e2e/ is Playwright's (`npm run e2e`)
  test: { environment: 'node', exclude: ['e2e/**', 'e2e-docker/**', 'node_modules/**'], setupFiles: ['src/test/setup.ts'] },
})

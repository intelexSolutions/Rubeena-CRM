import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        injectRegister: 'auto',
        includeAssets: ['favicon-32x32.png', 'apple-touch-icon.png'],
        // Keep the service worker OFF during local dev to avoid caching surprises.
        devOptions: {enabled: false},
        manifest: {
          name: 'Rubeena Enterprises — Footwear Catalog',
          short_name: 'Rubeena Enterprises',
          description: 'Footwear article catalog with instant image search.',
          theme_color: '#4f46e5',
          background_color: '#f8fafc',
          display: 'standalone',
          orientation: 'portrait',
          start_url: '/',
          scope: '/',
          icons: [
            {src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png'},
            {src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png'},
            {src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
          ],
        },
        workbox: {
          // Never let the SPA fallback swallow API calls.
          navigateFallbackDenylist: [/^\/api\//],
          runtimeCaching: [
            {
              // Cache card images for offline / fast repeat views.
              urlPattern: ({url}) => url.pathname.startsWith('/api/image'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'card-images',
                expiration: {maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30},
                cacheableResponse: {statuses: [0, 200]},
              },
            },
          ],
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

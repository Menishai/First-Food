import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

const productionCspPlugin = (): Plugin => ({
  name: 'teimali-production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const csp = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob:",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join('; ');
    return html.replace(
      '<meta charset="UTF-8" />',
      `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`
    );
  },
});

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      productionCspPlugin(),
      VitePWA({
        // 'prompt': a new version waits until the user taps "refresh" (see
        // PwaUpdatePrompt), so the page never reloads in the middle of a form.
        registerType: 'prompt',
        workbox: {
          cleanupOutdatedCaches: true,
          // App shell, icons, and the Hebrew/Latin font files (other font subsets load on demand).
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}', 'assets/*-{hebrew,latin}-*.woff2'],
          globIgnores: ['images/**'],
          runtimeCaching: [
            {
              // Food photos: cached the first time they are seen, then work offline.
              urlPattern: ({ url }) => url.pathname.startsWith('/images/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'food-images',
                expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 90 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
        },
        includeAssets: ['favicon.ico', 'favicon.png', 'favicon.svg', 'apple-touch-icon.png', 'masked-icon.svg'],
        manifest: {
          name: 'טעימלי — יומן טעימות ראשונות',
          short_name: 'טעימלי',
          description: 'טעימלי — המלווה החכם והבטוח למעקב טעימות ראשונות וחשיפת אלרגנים לתינוק',
          lang: 'he',
          dir: 'rtl',
          id: '/',
          scope: '/',
          start_url: '/',
          display: 'standalone',
          orientation: 'portrait',
          categories: ['health', 'lifestyle', 'food'],
          shortcuts: [
            { name: 'ספריית מזונות', short_name: 'מזונות', url: '/#/foods' },
            { name: 'בטיחות וחירום', short_name: 'חירום', url: '/#/home/safety' },
          ],
          background_color: '#FBF9F6',
          theme_color: '#475B4C',
          icons: [
            { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            // Artwork inset to the 80% safe zone so Android's round mask does not crop the spoon.
            { src: 'pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/recharts') || id.includes('node_modules/d3-')) {
              return 'vendor-charts';
            }
            if (id.includes('node_modules/motion') || id.includes('node_modules/framer-motion')) {
              return 'vendor-motion';
            }
            if (id.includes('node_modules/html-to-image') || id.includes('node_modules/date-fns')) {
              return 'vendor-utils';
            }
            if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
              return 'vendor-react';
            }
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});

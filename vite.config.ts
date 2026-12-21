import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';

/**
 * Firebase sign-in and Firestore endpoints. Only used after a parent chooses to
 * sign in; keep in sync with the header in vercel.json.
 */
const FIREBASE_CONNECT = [
  'https://firestore.googleapis.com',
  'https://identitytoolkit.googleapis.com',
  'https://securetoken.googleapis.com',
  'https://www.googleapis.com',
  'https://apis.google.com',
];

const productionCspPlugin = (useEmulators: boolean): Plugin => ({
  name: 'teimali-production-csp',
  apply: 'build',
  transformIndexHtml(html) {
    const emulators = useEmulators ? ['http://127.0.0.1:9099', 'http://127.0.0.1:8080'] : [];
    const csp = [
      "default-src 'self'",
      "script-src 'self' https://apis.google.com",
      "style-src 'self' 'unsafe-inline'",
      "font-src 'self'",
      "img-src 'self' data: blob:",
      `connect-src 'self' ${[...FIREBASE_CONNECT, ...emulators].join(' ')}`,
      `frame-src https://*.firebaseapp.com${useEmulators ? ' http://127.0.0.1:9099' : ''}`,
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  return {
    plugins: [
      react(),
      tailwindcss(),
      productionCspPlugin(env.VITE_FIREBASE_EMULATORS === 'true'),
      VitePWA({
        // 'prompt': a new version waits until the user taps "refresh" (see
        // PwaUpdatePrompt), so the page never reloads in the middle of a form.
        registerType: 'prompt',
        workbox: {
          cleanupOutdatedCaches: true,
          // The privacy policy and terms are their own pages, not app routes.
          navigateFallbackDenylist: [/^\/(privacy|terms)\.html$/],
          // App shell, icons, and the Hebrew/Latin font files (other font subsets load on demand).
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest}', 'assets/*-{hebrew,latin}-*.woff2'],
          // The Firebase SDK is only for parents who sign in: cached when first used, not at install.
          globIgnores: ['images/**', 'assets/vendor-firebase-*.js'],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/assets\/vendor-firebase-[\w-]+\.js$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'firebase-sdk',
                expiration: { maxEntries: 4, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
            {
              // Food photos: instant offline cache with background refresh so replaced photos never stay stuck.
              urlPattern: ({ url }) => url.pathname.startsWith('/images/'),
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'food-images-v3',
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
            if (id.includes('node_modules/firebase/') || id.includes('node_modules/@firebase/')) {
              return 'vendor-firebase';
            }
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

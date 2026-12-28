import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Serves Stockfish 19 Lite & Full single-threaded WASM binaries locally
      // at /stockfish/* in dev and bundles them into dist/stockfish on build
      // BEFORE VitePWA generates the Workbox precache manifest.
      {
        name: 'serve-stockfish-wasm',
        configureServer(server) {
          const sfDir = path.resolve(import.meta.dirname, 'node_modules/stockfish/bin');
          const allowed = new Set([
            'stockfish-19-lite-single.js',
            'stockfish-19-lite-single.wasm',
            'stockfish-19-single.js',
            'stockfish-19-single.wasm',
          ]);
          server.middlewares.use('/stockfish', (req, res, next) => {
            const rawUrl = (req.url || '').split('?')[0].replace(/^\/+/, '');
            if (!allowed.has(rawUrl)) {
              next();
              return;
            }
            const filePath = path.join(sfDir, rawUrl);
            if (!fs.existsSync(filePath)) {
              next();
              return;
            }
            res.setHeader(
              'Content-Type',
              rawUrl.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8'
            );
            res.setHeader('Cache-Control', 'public, max-age=3600');
            fs.createReadStream(filePath).pipe(res);
          });
        },
        writeBundle(): void {
          const sfDir = path.resolve(import.meta.dirname, 'node_modules/stockfish/bin');
          const outDir = path.resolve(import.meta.dirname, 'dist/stockfish');
          if (!fs.existsSync(sfDir)) return;
          fs.mkdirSync(outDir, { recursive: true });
          // stockfish-19-single.wasm (~95 MB) is downloaded once on demand instead of bundled
          for (const file of [
            'stockfish-19-lite-single.js',
            'stockfish-19-lite-single.wasm',
            'stockfish-19-single.js',
          ]) {
            const src = path.join(sfDir, file);
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, path.join(outDir, file));
            }
          }
        },
      },
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['icon.svg', 'apple-touch-icon.png', 'pwa-192x192.png', 'pwa-512x512.png', 'pwa-maskable-512x512.png'],
        manifest: {
          id: './',
          name: 'Tactica',
          short_name: 'Tactica',
          description: 'Offline procedural chess puzzle trainer, bot games, and Stockfish 19 analysis.',
          theme_color: '#2F6F4E',
          background_color: '#0E1116',
          display: 'standalone',
          start_url: './',
          scope: './',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,mp3,wasm,webmanifest}'],
          globIgnores: ['**/stockfish-19-single.*'],
          runtimeCaching: [
            {
              urlPattern: /stockfish-19-single\.(js|wasm)(\?.*)?$/i,
              handler: 'CacheFirst',
              options: {
                // Bump this cacheName version whenever upgrading the Stockfish WASM bundle
                cacheName: 'tactica-stockfish-full-v2',
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    // Pre-bundle pre-installed React hook libraries at boot so lazy discovery
    // with HMR disabled cannot split React across mismatched .vite/deps hashes.
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

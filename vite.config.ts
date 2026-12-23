import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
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
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Serves Stockfish 19 Lite & Full single-threaded WASM binaries locally
      // at /stockfish/* in dev and bundles them into dist/stockfish on build.
      {
        name: 'serve-stockfish-wasm',
        configureServer(server) {
          const sfDir = path.resolve(__dirname, 'node_modules/stockfish/bin');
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
        closeBundle(error?: Error): void {
          if (error) return;
          const sfDir = path.resolve(__dirname, 'node_modules/stockfish/bin');
          const outDir = path.resolve(__dirname, 'dist/stockfish');
          if (!fs.existsSync(sfDir)) return;
          fs.mkdirSync(outDir, {recursive: true});
          for (const file of [
            'stockfish-19-lite-single.js',
            'stockfish-19-lite-single.wasm',
            'stockfish-19-single.js',
            'stockfish-19-single.wasm',
          ]) {
            const src = path.join(sfDir, file);
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, path.join(outDir, file));
            }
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
        '@': path.resolve(__dirname, '.'),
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

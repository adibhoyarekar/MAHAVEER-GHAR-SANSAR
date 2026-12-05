import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

const DB_PATH = path.resolve(process.cwd(), 'data', 'ledgerflow-db.json');

function readDb() {
  try {
    if (!fs.existsSync(DB_PATH)) {
      return { updatedAt: 0 };
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    return JSON.parse(raw) || { updatedAt: 0 };
  } catch {
    return { updatedAt: 0 };
  }
}

function writeDb(nextState) {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextState, null, 2), 'utf8');
  fs.renameSync(tmpPath, DB_PATH);
}

function attachSyncMiddleware(middlewares) {
  middlewares.use('/api/sync', (req, res, next) => {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'GET') {
      const data = readDb();
      res.statusCode = 200;
      res.end(JSON.stringify(data));
      return;
    }

    if (req.method === 'POST') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body || '{}');
          const current = readDb();
          const next = {
            ...current,
            ...(payload.patch && typeof payload.patch === 'object'
              ? payload.patch
              : payload),
            updatedAt: Date.now(),
          };
          writeDb(next);
          res.statusCode = 200;
          res.end(JSON.stringify(next));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: String(err) }));
        }
      });
      return;
    }

    next();
  });
}

function ledgerflowSyncPlugin() {
  return {
    name: 'ledgerflow-sync-api',
    configureServer(server) {
      attachSyncMiddleware(server.middlewares);
    },
    configurePreviewServer(server) {
      attachSyncMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [
    ledgerflowSyncPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
      workbox: { globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'] },
      manifest: {
        name: 'LedgerFlow — Accounting ERP',
        short_name: 'LedgerFlow',
        description: 'LedgerFlow Accounting ERP Progressive Web Application',
        theme_color: '#0F3D2E',
        background_color: '#F6F7F5',
        display: 'standalone',
        scope: '/',
        start_url: '/',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
          },
        ],
      },
    }),
  ],
});

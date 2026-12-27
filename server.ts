import 'dotenv/config';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { initializeOwner } from './src/server/initialAdmin.ts';
import { SqliteRepository } from './src/server/db/sqliteRepository.ts';
import { csrfProtectionMiddleware } from './src/server/httpContext.ts';
import { RealtimeHub } from './src/server/realtime.ts';
import { ensureVaultDirectory, resolveSecurityKeys } from './src/server/security.ts';
import { createAuthRouter } from './src/server/routes/authRoutes.ts';
import { createCaseRouter } from './src/server/routes/caseRoutes.ts';
import { createAdminRouter } from './src/server/routes/adminRoutes.ts';
import { createMediaRouter } from './src/server/routes/mediaRoutes.ts';
import { createGovernanceRouter } from './src/server/routes/governanceRoutes.ts';

import type { PreviewFiles } from './src/server/previewStorage.ts';

export interface AppServerOptions {
  files?: PreviewFiles;
  dbPath?: string;
  vaultDir?: string;
  mediaDir?: string;
  serveFrontend?: boolean;
}

export async function createOperationalServer(options: AppServerOptions = {}) {
  const dbPath =
    options.dbPath ||
    process.env.SQLITE_DB_PATH ||
    path.resolve(process.cwd(), 'data', 'thanhtraso_staging.db');
  const vaultDir =
    options.vaultDir ||
    process.env.VAULT_DIR ||
    path.resolve(process.cwd(), 'data', 'vault');
  const mediaDir =
    options.mediaDir ||
    process.env.MEDIA_UPLOAD_DIR ||
    path.resolve(process.cwd(), 'data', 'media_uploads');

  ensureVaultDirectory(vaultDir);
  ensureVaultDirectory(mediaDir);
  const { vaultKey } = resolveSecurityKeys();
  const repo = new SqliteRepository(dbPath);

  // Finish setup before opening a port, on the same persistent database used for login.
  try {
    const state = initializeOwner(repo);
    if (state === 'name-conflict') {
      console.warn('[ThanhTraSo] Tên doquang đã được sử dụng. Giữ nguyên tài khoản và quyền hiện tại.');
    } else if (state === 'created') {
      console.info('[ThanhTraSo] Đã tạo quản trị viên. Có thể gỡ INITIAL_ADMIN_PASSWORD.');
    }
  } catch (error) {
    repo.close();
    throw error;
  }

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Security headers compatible with iframe preview (no X-Frame-Options: DENY)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  // Allowlist-only CORS for separated frontend deployments (e.g. Vercel -> Node backend)
  const allowedOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  app.use('/api', (req, res, next) => {
    const origin = String(req.headers.origin || '').trim().replace(/\/+$/, '');
    if (origin && allowedOrigins.includes(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS');
      res.setHeader(
        'Access-Control-Allow-Headers',
        'Content-Type, Authorization, X-Requested-With, Idempotency-Key'
      );
      res.setHeader('Access-Control-Expose-Headers', 'X-Backup-Sha256, Content-Disposition');
      if (req.method.toUpperCase() === 'OPTIONS') {
        res.status(204).end();
        return;
      }
    }
    next();
  });

  app.use('/api', csrfProtectionMiddleware);

  const httpServer = http.createServer(app);
  const realtime = new RealtimeHub(httpServer, repo);

  app.use('/api', createAuthRouter(repo, realtime, vaultKey));
  app.use('/api', createCaseRouter(repo, realtime, vaultDir, vaultKey, options.files));
  app.use('/api', createAdminRouter(repo, vaultKey));
  app.use('/api', createMediaRouter(repo, mediaDir, options.files));
  app.use('/api', createGovernanceRouter(repo, realtime));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint không tồn tại.' });
  });

  // Error handler (sanitized JSON error, never stack trace to client)
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(400).json({ error: err.message || 'Lỗi xử lý yêu cầu.' });
  });

  if (options.serveFrontend !== false) {
    const isProd = process.env.NODE_ENV === 'production';
    if (!isProd) {
      const { createServer: createViteServer } = await import('vite');
      const hmrDisabled = process.env.DISABLE_HMR === 'true' || Boolean(process.env.APPLET_ID);
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          allowedHosts: true,
          hmr: hmrDisabled ? false : { server: httpServer, path: '/vite-hmr' },
          ws: { server: httpServer, path: '/vite-hmr' },
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } else {
      const distDir = path.resolve(process.cwd(), 'dist');
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  return {
    app,
    httpServer,
    repo,
    realtime,
    close: async () => {
      realtime.close();
      repo.close();
      await new Promise<void>((resolve) => {
        if (!httpServer.listening) {
          resolve();
          return;
        }
        httpServer.close(() => resolve());
      });
    },
  };
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.filename || '');

if (isDirectEntry) {
  const port = Number(process.env.PORT || 3000);
  createOperationalServer()
    .then(({ httpServer }) => {
      const host = process.env.LISTEN_HOST || '0.0.0.0';
      httpServer.listen(port, host, () => {
        console.log(`[ThanhTraSo] Server running on http://${host}:${port}`);
      });
    })
    .catch((err) => {
      console.error('[ThanhTraSo] Fatal startup error:', err);
      process.exit(1);
    });
}

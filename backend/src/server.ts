import express from 'express';
import { portal } from './portal';
import path from 'node:path';
import { appDir } from './paths.mjs';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('X-Frame-Options', 'SAMEORIGIN');
    next();
  });
  app.use('/api/portal', portal());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Return JSON for unknown API routes.
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });
  const apiError: express.ErrorRequestHandler = (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    res
      .status(status)
      .json({
        error:
          status === 413
            ? 'Request exceeds the size limit.'
            : 'Could not process request.',
      });
  };
  app.use('/api', apiError);

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      root: appDir,
      server: { middlewareMode: true },
      appType: 'mpa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(appDir, 'dist');
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        immutable: true,
        maxAge: '1y',
      }),
    );
    app.use(express.static(distDir, { index: false }));
    app.get('/', (_req, res) => {
      res.set('Cache-Control', 'no-cache');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const listener = app.listen(PORT, process.env.HOST || '127.0.0.1', () => {
    const address = listener.address();
    console.log(
      `Expound Knowledge Hub server listening on http://localhost:${typeof address === 'object' && address ? address.port : PORT}`,
    );
  });
  listener.on('error', (error: NodeJS.ErrnoException) => {
    console.error(
      error.code === 'EADDRINUSE'
        ? `Port ${PORT} is busy. Stop the previous server before restarting, or set PORT to a free port.`
        : error,
    );
    process.exit(1);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Expound Knowledge Hub:', err);
  process.exit(1);
});

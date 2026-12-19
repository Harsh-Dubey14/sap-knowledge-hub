import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';
const UPLOAD_DIR = path.resolve(__dirname, '.uploads');
const CONFIG_PATH = path.resolve(__dirname, 'firebase-applet-config.json');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

interface FirebaseAppletConfig {
  projectId: string;
}

let firebaseProjectId = '';
try {
  const rawConfig = fs.readFileSync(CONFIG_PATH, 'utf8');
  const parsed = JSON.parse(rawConfig) as FirebaseAppletConfig;
  firebaseProjectId = parsed.projectId || '';
} catch {
  firebaseProjectId = '';
}

const ALLOWED_EXTENSIONS = new Set([
  '.pdf',
  '.docx',
  '.xlsx',
  '.pptx',
  '.csv',
  '.txt',
  '.md',
  '.mp4',
  '.webm',
  '.mov',
  '.png',
  '.jpg',
  '.jpeg',
]);

const MIME_BY_EXT: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.csv': 'text/csv; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

const INLINE_EXTS = new Set(['.pdf', '.mp4', '.webm', '.mov', '.png', '.jpg', '.jpeg']);
const SAFE_STORED_FILE_RE = /^[a-f0-9-]+\.(pdf|docx|xlsx|pptx|csv|txt|md|mp4|webm|mov|png|jpg|jpeg)$/;
const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;

let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com');
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase token verification certificates');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600_000;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + ttlMs;
  return cachedCerts;
}

interface VerifiedTokenPayload {
  uid: string;
  email: string;
  emailVerified: boolean;
}

function base64UrlDecode(segment: string): Buffer {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64');
}

async function verifyFirebaseBearerToken(authHeader: string | undefined): Promise<VerifiedTokenPayload | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ') || !firebaseProjectId) {
    return null;
  }
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, unknown>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8'));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') {
    return null;
  }

  const certs = await fetchGooglePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    return null;
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signatureOk = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!signatureOk) {
    return null;
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const exp = Number(payload.exp || 0);
  const iat = Number(payload.iat || 0);
  const iss = String(payload.iss || '');
  const aud = String(payload.aud || '');
  const sub = String(payload.sub || '');

  if (exp <= nowSec || iat > nowSec + 300) return null;
  if (iss !== `https://securetoken.google.com/${firebaseProjectId}`) return null;
  if (aud !== firebaseProjectId) return null;
  if (!sub || !SAFE_ID_RE.test(sub)) return null;

  return {
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : '',
    emailVerified: payload.email_verified === true,
  };
}

function sanitizeOriginalFileName(raw: string): string {
  const base = path.basename(raw.replace(/\\/g, '/'));
  return base.replace(/[^\w.\- ]+/g, '_').slice(0, 180) || 'asset';
}

function resolveInsideUploadDir(storedName: string): string | null {
  if (!SAFE_STORED_FILE_RE.test(storedName)) {
    return null;
  }
  const resolved = path.resolve(UPLOAD_DIR, storedName);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post(
    '/api/uploads',
    express.raw({ type: '*/*', limit: '100mb' }),
    async (req, res) => {
      try {
        const user = await verifyFirebaseBearerToken(req.headers.authorization);
        if (!user || !user.emailVerified) {
          res.status(401).json({ error: 'Verified sign-in required to upload files.' });
          return;
        }

        const rawSpaceId = String(req.headers['x-space-id'] || '');
        if (!SAFE_ID_RE.test(rawSpaceId)) {
          res.status(400).json({ error: 'Invalid space identifier.' });
          return;
        }

        const rawNameHeader = String(req.headers['x-file-name'] || 'document.bin');
        let decodedName = rawNameHeader;
        try {
          decodedName = decodeURIComponent(rawNameHeader);
        } catch {
          decodedName = rawNameHeader;
        }
        const safeName = sanitizeOriginalFileName(decodedName);
        const ext = path.extname(safeName).toLowerCase();

        if (!ALLOWED_EXTENSIONS.has(ext)) {
          res.status(415).json({
            error: `File type "${ext || 'unknown'}" is not supported. Allowed: PDF, DOCX, XLSX, PPTX, CSV, TXT, MD, MP4, WebM, MOV, PNG, JPG.`,
          });
          return;
        }

        const body = req.body;
        if (!Buffer.isBuffer(body) || body.length === 0) {
          res.status(400).json({ error: 'Uploaded file body is empty.' });
          return;
        }

        const storedName = `${crypto.randomUUID()}${ext}`;
        const targetPath = resolveInsideUploadDir(storedName);
        if (!targetPath) {
          res.status(400).json({ error: 'Invalid destination path.' });
          return;
        }

        await fs.promises.writeFile(targetPath, body);
        const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';

        res.status(201).json({
          storedName,
          url: `/api/files/${storedName}`,
          fileName: safeName,
          mimeType,
          fileSizeBytes: body.length,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Upload failed';
        res.status(500).json({ error: message });
      }
    }
  );

  app.get('/api/files/:storedName', async (req, res) => {
    try {
      const storedName = String(req.params.storedName || '');
      const filePath = resolveInsideUploadDir(storedName);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid file reference.' });
        return;
      }

      const stat = await fs.promises.stat(filePath).catch(() => null);
      if (!stat || !stat.isFile()) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }

      const ext = path.extname(storedName).toLowerCase();
      const mimeType = MIME_BY_EXT[ext] || 'application/octet-stream';
      const disposition = INLINE_EXTS.has(ext) ? 'inline' : 'attachment';

      res.setHeader('Content-Type', mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', `${disposition}; filename="${storedName}"`);
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'private, max-age=3600');

      const rangeHeader = req.headers.range;
      if (rangeHeader && (ext === '.mp4' || ext === '.webm' || ext === '.mov')) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
          if (start >= 0 && start <= end && end < stat.size) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
            res.setHeader('Content-Length', String(end - start + 1));
            fs.createReadStream(filePath, { start, end }).pipe(res);
            return;
          }
        }
      }

      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(filePath).pipe(res);
    } catch {
      res.status(500).json({ error: 'Failed to read file.' });
    }
  });

  app.delete('/api/files/:storedName', async (req, res) => {
    try {
      const user = await verifyFirebaseBearerToken(req.headers.authorization);
      if (!user || !user.emailVerified) {
        res.status(401).json({ error: 'Verified sign-in required.' });
        return;
      }
      const storedName = String(req.params.storedName || '');
      const filePath = resolveInsideUploadDir(storedName);
      if (!filePath) {
        res.status(400).json({ error: 'Invalid file reference.' });
        return;
      }
      await fs.promises.unlink(filePath).catch(() => null);
      res.json({ deleted: true });
    } catch {
      res.status(500).json({ error: 'Failed to delete file.' });
    }
  });

  if (!isProduction) {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Katalis server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Katalis server:', err);
  process.exit(1);
});

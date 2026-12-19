import { existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
if (
  !existsSync('backend/dist/server.js') ||
  !existsSync('app/dist/index.html')
) {
  if (!process.env.npm_execpath)
    throw new Error('Run npm run build before starting the server.');
  console.log('Building Expound Knowledge Hub...');
  execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'build'], {
    stdio: 'inherit',
  });
}

process.env.NODE_ENV = 'production';
await import('./dist/server.js');

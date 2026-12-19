import { existsSync, readFileSync } from 'node:fs';
import { setupFile } from './src/paths.mjs';

if (existsSync(setupFile)) {
  console.log(readFileSync(setupFile, 'utf8'));
} else {
  console.error(
    'No setup code found. Start the server first. After registration, use your super user account.',
  );
  process.exitCode = 1;
}

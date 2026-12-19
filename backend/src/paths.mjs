import path from 'node:path';
import os from 'node:os';
import dotenv from 'dotenv';

// backend/src and the compiled backend/dist are at the same depth.
export const root = path.resolve(import.meta.dirname, '../..');
dotenv.config({ path: path.join(root, '.env'), quiet: true });

// Keep existing accounts and uploads available after the rename.
export const dataDir = path.resolve(
  root,
  process.env.PORTAL_DATA_DIR || path.join(os.homedir(), '.katalis'),
);
export const setupFile = path.join(dataDir, 'setup-code');
export const appDir = path.join(root, 'app');

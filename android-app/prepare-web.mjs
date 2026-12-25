import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const sourceDist = path.join(rootDir, 'dist');
const targetDist = path.join(__dirname, 'web-dist');

if (!fs.existsSync(sourceDist)) {
  console.error('Missing root dist/ folder. Run "VITE_BASE_PATH=./ bun run build" in the repo root first.');
  process.exit(1);
}

fs.rmSync(targetDist, { recursive: true, force: true });
fs.cpSync(sourceDist, targetDist, { recursive: true });
console.log('Prepared android-app/web-dist');

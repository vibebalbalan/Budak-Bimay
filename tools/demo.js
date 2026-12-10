import { mkdirSync, mkdtempSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { localTlsEnvironment } from './localTls.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const data = path.join(root, 'data');
let database = path.join(data, 'myuang-demo.sqlite');
if (process.argv.includes('--fresh')) {
  const runs = path.join(data, 'demo-runs');
  mkdirSync(runs, { recursive: true });
  database = path.join(mkdtempSync(path.join(runs, 'demo-')), 'myuang-demo.sqlite');
}
console.log('Database demo:', database);
const server = spawn(process.execPath, ['server/index.js'], {
  cwd: root,
  env: { ...localTlsEnvironment(root), MYUANG_DB: database },
  stdio: 'inherit',
});
process.on('SIGINT', () => server.kill());
process.on('SIGTERM', () => server.kill());
server.on('exit', (code) => {
  process.exitCode = code ?? 0;
});

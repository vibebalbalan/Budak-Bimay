import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { localTlsEnvironment } from './localTls.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
function build() {
  return (
    spawnSync(process.execPath, ['tools/build.js'], { cwd: root, stdio: 'inherit' }).status === 0
  );
}
if (!build()) process.exit(1);
const server = spawn(process.execPath, ['server/index.js'], {
  cwd: root,
  env: localTlsEnvironment(root),
  stdio: 'inherit',
});
let timer;
for (const directory of ['src', 'shared'])
  watch(path.join(root, directory), { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (build()) console.log('Build diperbarui. Muat ulang browser untuk melihat perubahan.');
    }, 200);
  });
process.on('SIGINT', () => {
  server.kill();
  process.exit();
});
server.on('exit', (code) => process.exit(code || 0));

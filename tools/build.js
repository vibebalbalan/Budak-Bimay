import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const executable =
  process.platform === 'win32'
    ? require.resolve('@esbuild/win32-x64/esbuild.exe')
    : require.resolve(`@esbuild/${process.platform}-${process.arch}/bin/esbuild`);
mkdirSync(path.join(root, 'dist/assets'), { recursive: true });
const result = spawnSync(
  executable,
  [
    'src/main.jsx',
    '--bundle',
    '--minify',
    '--format=esm',
    '--jsx=automatic',
    '--target=es2020',
    '--outdir=dist/assets',
    '--entry-names=app-[hash]',
    '--asset-names=[name]-[hash]',
    '--loader:.jpg=file',
    '--metafile=dist/metafile.json',
  ],
  { cwd: root, stdio: 'inherit' },
);
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
const meta = JSON.parse(readFileSync(path.join(root, 'dist/metafile.json'), 'utf8'));
const entry = Object.entries(meta.outputs).find(
  ([, output]) => output.entryPoint === 'src/main.jsx',
);
if (!entry) throw new Error('Bundle aplikasi tidak ditemukan.');
const source = readFileSync(path.join(root, 'index.html'), 'utf8');
const javascript = '/' + entry[0].replace(/^dist\//, '');
const css = '/' + entry[1].cssBundle.replace(/^dist\//, '');
const html = source.replace(
  '<script type="module" src="/src/main.jsx"></script>',
  `<link rel="stylesheet" href="${css}" /><script type="module" src="${javascript}"></script>`,
);
copyFileSync(path.join(root, 'src/assets/favicon.png'), path.join(root, 'dist/favicon.png'));
writeFileSync(path.join(root, 'dist/index.html'), html);
console.log('Build siap di project/dist.');

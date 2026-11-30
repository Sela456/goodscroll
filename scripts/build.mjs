// Copies the AI runtime into extension/lib so the folder can be loaded in the browser.
// With --zip, also writes dist/goodscroll-v<version>.zip (needs the `zip` command).
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, rmSync, cpSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const ext = join(root, 'extension');
const lib = join(ext, 'lib');
const nm = join(root, 'node_modules');

const files = [
  ['@huggingface/transformers/dist/transformers.min.js', 'transformers.min.js'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs', 'ort-wasm-simd-threaded.asyncify.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm', 'ort-wasm-simd-threaded.asyncify.wasm'],
  ['@huggingface/transformers/LICENSE', 'LICENSE-transformers.txt']
];

mkdirSync(lib, { recursive: true });
for (const [from, to] of files) {
  const src = join(nm, from);
  if (!existsSync(src)) {
    console.error(`Missing ${from}. Run "npm install" first.`);
    process.exit(1);
  }
  copyFileSync(src, join(lib, to));
  console.log('copied', to);
}
writeFileSync(join(lib, 'NOTICE-onnxruntime.txt'),
  'ONNX Runtime Web (ort-wasm-simd-threaded.asyncify.*)\nCopyright (c) Microsoft Corporation.\nLicensed under the MIT License: https://github.com/microsoft/onnxruntime/blob/main/LICENSE\n');

if (process.argv.includes('--zip')) {
  const { version } = JSON.parse(readFileSync(join(ext, 'manifest.json'), 'utf8'));
  const dist = join(root, 'dist');
  const stage = join(dist, 'goodscroll');
  rmSync(dist, { recursive: true, force: true });
  mkdirSync(dist, { recursive: true });
  cpSync(ext, stage, { recursive: true });
  copyFileSync(join(root, 'LICENSE'), join(stage, 'LICENSE.txt'));
  const zipName = `goodscroll-v${version}.zip`;
  execFileSync('zip', ['-rq', zipName, 'goodscroll'], { cwd: dist, stdio: 'inherit' });
  rmSync(stage, { recursive: true, force: true });
  console.log('wrote dist/' + zipName);
}

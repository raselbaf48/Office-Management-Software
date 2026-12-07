import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The Android APK and the Windows EXE are stored in the repo as base64
// text chunks (the push tooling only accepts text) and are decoded back
// into dist/ during the Cloudflare Pages build, so both are served as
// direct downloads from the site itself.
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
if (!existsSync(distDir)) {
  console.error('decode: dist/ missing — run after vite build');
  process.exit(1);
}

function emit(partsDirName, outName) {
  const partsDir = join(root, partsDirName);
  if (!existsSync(partsDir)) {
    console.log(`decode: ${partsDirName} not present, skipping ${outName}`);
    return;
  }
  const parts = readdirSync(partsDir)
    .filter((f) => f.endsWith('.txt'))
    .sort();
  const b64 = parts
    .map((f) => readFileSync(join(partsDir, f), 'utf8').trim())
    .join('');
  const buf = Buffer.from(b64, 'base64');
  writeFileSync(join(distDir, outName), buf);
  console.log(`decode: ${outName} written (${buf.length} bytes)`);
}

emit('apk-parts', 'OfficeManagement.apk');
emit('setup-parts', 'OfficeManagement-Setup.exe');

// Gera a apresentação autocontida (HTML único, imagens embutidas em base64).
// Uso: node build.mjs   (precisa do sharp do projeto smartcounter)
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire('/home/opencode/projects/smartcounter/package.json');
const sharp = require('sharp');

const here = path.dirname(new URL(import.meta.url).pathname);
const telas = '/home/opencode/projects/front-compasso/telas';

const images = {
  '{{IMG_FOCUS}}': '02-cronometro-preferencias/screen.png',
  '{{IMG_REPORT}}': '03-desempenho/screen.png',
  '{{IMG_INSIGHT}}': '01-autorreflexao/screen.png',
  '{{IMG_WIDGET}}': '06-modo-widget/screen.png',
  '{{IMG_VISION}}': '12-visao-local-sinais/screen.png',
};

let html = await readFile(path.join(here, 'fonte.html'), 'utf8');

for (const [token, file] of Object.entries(images)) {
  const src = path.join(telas, file);
  const buf = await sharp(src)
    .resize({ width: 1000, withoutEnlargement: true })
    .jpeg({ quality: 82, mozjpeg: true })
    .toBuffer();
  html = html.replaceAll(token, `data:image/jpeg;base64,${buf.toString('base64')}`);
  console.log(`embutido ${file} -> ${(buf.length / 1024).toFixed(0)} KB`);
}

const missing = html.match(/\{\{[A-Z_]+\}\}/g);
if (missing) throw new Error(`placeholders sem imagem: ${missing.join(', ')}`);

const out = path.join(here, 'apresentacao-compasso.html');
await writeFile(out, html);
console.log(`\nOK -> ${out} (${(Buffer.byteLength(html) / 1024 / 1024).toFixed(2)} MB)`);

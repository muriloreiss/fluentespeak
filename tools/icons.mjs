// Gera os ícones PNG/ICO a partir do desenho do logo (usa o Chromium do Playwright).
// Uso: node tools/icons.mjs <pasta-com-node_modules-do-playwright>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv[2] || process.env.FL_DEV;
const { chromium } = await import(pathToFileURL(path.join(dev, 'node_modules', 'playwright', 'index.mjs')).href);

const logo = (size, { round = true, scale = 1 } = {}) => `<!doctype html><html><body style="margin:0;background:transparent">
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7C5CFF"/><stop offset="1" stop-color="#4F8CFF"/></linearGradient></defs>
<rect width="512" height="512" rx="${round ? 116 : 0}" fill="url(#g)"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
<path d="M176 368V144h168" fill="none" stroke="#fff" stroke-width="52" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M176 256h120" fill="none" stroke="#fff" stroke-width="52" stroke-linecap="round"/>
<circle cx="364" cy="352" r="30" fill="#FFC83D"/></g></svg></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
async function shot(size, opts, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(logo(size, opts));
  const buf = await page.locator('svg').screenshot({ omitBackground: true });
  if (file) fs.writeFileSync(path.join(ROOT, 'icons', file), buf);
  return buf;
}
await shot(192, {}, 'icon-192.png');
await shot(512, {}, 'icon-512.png');
await shot(512, { round: false, scale: 0.78 }, 'maskable-512.png');
await shot(180, { round: false }, 'apple-touch-icon.png');
const sizes = [16, 32, 48, 256];
const pngs = [];
for (const s of sizes) pngs.push(await shot(s, {}, null));
await browser.close();

// ICO com PNGs embutidos.
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let off = head.length;
sizes.forEach((s, i) => {
  const e = 6 + i * 16;
  head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1);
  head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(pngs[i].length, e + 8); head.writeUInt32LE(off, e + 12);
  off += pngs[i].length;
});
fs.writeFileSync(path.join(ROOT, 'icons', 'fluente.ico'), Buffer.concat([head, ...pngs]));
console.log('Ícones gerados.');

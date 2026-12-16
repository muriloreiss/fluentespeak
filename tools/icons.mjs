// Gera os ícones PNG/ICO a partir do desenho do logo (usa o Chromium do Playwright).
// Uso: node tools/icons.mjs <pasta-com-node_modules-do-playwright>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dev = process.argv[2] || process.env.FL_DEV;
const { chromium } = await import(pathToFileURL(path.join(dev, 'node_modules', 'playwright', 'index.mjs')).href);

// O desenho vem de icons/icon.svg (a mesma logo usada dentro do app).
const SVG = fs.readFileSync(path.join(ROOT, 'icons', 'icon.svg'), 'utf8');
const inner = SVG.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const defs = (inner.match(/<defs>[\s\S]*?<\/defs>/) || [''])[0];
const art = inner.replace(defs, '').replace(/<rect width="512" height="512"[^>]*\/>/, '');
const logo = (size, { round = true, scale = 1 } = {}) => `<!doctype html><html><body style="margin:0;background:transparent">
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${defs}
<rect width="512" height="512" rx="${round ? 112 : 0}" fill="url(#bg)"/>
<g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${art}</g></svg></body></html>`;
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
for (const [a, b] of [['icon.svg', 'fafa.svg'], ['icon-192.png', 'fafa-192.png'], ['icon-512.png', 'fafa-512.png'], ['maskable-512.png', 'fafa-mask-512.png'], ['apple-touch-icon.png', 'fafa-180.png'], ['fluente.ico', 'fafa.ico']]) fs.copyFileSync(path.join(ROOT, 'icons', a), path.join(ROOT, 'icons', b));
console.log('Ícones gerados.');

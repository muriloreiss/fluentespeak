// Monta icons/icon.svg com a Fafá (desenho aprovado) no fundo escuro, a partir de js/ui/fafa.js.
// Depois rode tools/icons.mjs para gerar os PNG/ICO.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { fafa } = await import(pathToFileURL(path.join(ROOT, 'js', 'ui', 'fafa.js')).href);
const raw = fafa({ mood: 'happy', size: 512 });
const inner = raw.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
const defs = (inner.match(/<defs>([\s\S]*?)<\/defs>/) || ['', ''])[1];
const art = inner.replace(/<defs>[\s\S]*?<\/defs>/, '')
  .replace(/<g class="fafa-lids">[\s\S]*?<\/g>/, '') // pálpebras só aparecem piscando (com CSS)
  .replace(/ class="[^"]*"/g, '')
  .replace(/\n\s*\n/g, '\n');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1C2547"/><stop offset="1" stop-color="#0C1022"/></linearGradient>
${defs.trim()}
</defs>
<rect width="512" height="512" rx="112" fill="url(#bg)"/>
<g transform="translate(256 266) scale(.92) translate(-276 -248)">
${art.trim()}
</g>
</svg>
`;
fs.writeFileSync(path.join(ROOT, 'icons', 'icon.svg'), svg);
console.log('icons/icon.svg com a Fafá:', svg.length, 'bytes');

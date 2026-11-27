// Builds index.html from template.html, inlining the real Rennlli mark and Arabic wordmark.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const assets = join(here, '..', 'rennlli-brand-guidelines', 'assets');
const mark = readFileSync(join(assets, 'rennlli-mark-color.svg'), 'utf8');
const logo = readFileSync(join(assets, 'rennlli-logo-bilingual-vertical-700-color.svg'), 'utf8');

// mark order: card path, 3 card rects, loop path, 3 spark rects
const parts = mark.match(/<(path|rect)\b[^>]*\/>/g);
if (parts.length !== 8) throw new Error('unexpected mark structure: ' + parts.length);
const word = logo.match(/<g transform="translate\(0\.00 680\.99\)">[\s\S]*?<\/g>/)[0];

let html = readFileSync(join(here, 'template.html'), 'utf8');
html = html
  .replace('%%CARD%%', parts.slice(0, 4).join(''))
  .replace('%%LOOP%%', parts[4])
  .replace('%%SP1%%', parts[5])
  .replace('%%SP2%%', parts[6])
  .replace('%%SP3%%', parts[7])
  .replace('%%WORD%%', word);
writeFileSync(join(here, 'index.html'), html);
console.log('index.html written', html.length, 'bytes');

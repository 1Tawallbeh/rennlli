// Builds index.html: the Rennlli vector logos drawing themselves (loop stroke reveal, card pop, sparks, name wipe), looping.
// Variants come straight from the final vector files: symbol only, symbol + Arabic name, symbol + English name.
// The loop is a filled shape, so it is revealed through a ribbon that follows its measured edges (ribbon.json).
//   node rennlli-motion/icon-loader/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const FINAL = join(here, '..', '..', 'rennlli-logo-vector', 'rennlli-logo-final');
const FILES = { symbol: 'rennlli-1-symbol.svg', ar: 'rennlli-2-symbol-arabic.svg', en: 'rennlli-3-symbol-english.svg' };

const variants = {};
for (const [key, file] of Object.entries(FILES)) {
  const svg = readFileSync(join(FINAL, file), 'utf8');
  const [, vw, vh] = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  // mark order: card path, 3 card rects, loop path, 3 spark rects (all before any wordmark group)
  const markSrc = key === 'symbol' ? svg : svg.match(/<g transform="translate\(0\.00 0\)">([\s\S]*?)<\/g>/)[1];
  const parts = markSrc.match(/<(path|rect)\b[^>]*\/>/g);
  if (parts.length !== 8) throw new Error(`${file}: unexpected mark structure: ${parts.length}`);
  const word = key === 'symbol' ? '' : svg.match(/<g transform="translate\((?!0\.00 0\))[^"]*">[\s\S]*?<\/g>/)[0];
  variants[key] = {
    w: +vw, h: +vh,
    card: parts.slice(0, 4).join(''),
    loopD: parts[4].match(/ d="([^"]+)"/)[1],
    loopFill: parts[4].match(/fill="(#[0-9A-Fa-f]+)"/)[1],
    sparks: parts.slice(5),
    word,
  };
}

let html = readFileSync(join(here, 'template.html'), 'utf8');
html = html.replace('%%VARIANTS%%', JSON.stringify(variants).replace(/</g, '\\u003c'));
// ribbon.json: the loop's left/right edges measured along its centerline (from the rasterised outline), used for the reveal
html = html.replace('%%RIBBON%%', () => readFileSync(join(here, 'ribbon.json'), 'utf8'));
writeFileSync(join(here, 'index.html'), html);
console.log('index.html written', html.length, 'bytes');

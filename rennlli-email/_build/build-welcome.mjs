// Rennlli welcome email: renders the graphic pieces in the social kit's visual language, then writes welcome.html.
//   RENDER_DEPS=<folder with node_modules/puppeteer-core> node rennlli-email/_build/build-welcome.mjs
// Pieces (all 2x, shown at half size):
//   logo-loop.gif     the logo loader (symbol + Arabic), recoloured to the reversed logo and matted on Ink
//   panel-hello.png   Sand post: Arabic headline with the hand-drawn underline, English line, Ink ribbon
//   panel-met.png     Ink post: the "met today" campaign line, Sand ribbon
//   icon-*.png        story glyphs (card, wallet, qr) on Paper tiles
//   doodle-*.png      seamless doodle tiles from the social kit (ink, paper) for section backgrounds
//   illustration.jpg  the exchange illustration multiplied onto Paper (email cannot blend)
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const EMAIL = dirname(HERE);
const ROOT = dirname(EMAIL);
const OUT = join(EMAIL, 'images', 'welcome');
const TMP = join(HERE, '_tmp');
mkdirSync(OUT, { recursive: true }); mkdirSync(TMP, { recursive: true });
const req = createRequire(join(process.env.RENDER_DEPS || HERE, 'package.json'));
const puppeteer = req('puppeteer-core');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PYTHON = process.env.PYTHON || 'python';
const url = p => pathToFileURL(join(ROOT, p)).href;

// brand tokens, as in rennlli-social-kit/_build/build.mjs
const INK = '#2F2629', PAPER = '#F7F2EB', SAND = '#E4D3C1', CARD = '#CAB39E', STONE = '#A8998C', CREAM = '#F3ECE2';
const THEMES = {
  ink:  { bg: INK, fg: PAPER, mute: STONE, mark: CARD, ribbon: SAND },
  sand: { bg: SAND, fg: INK, mute: '#5E4E43', mark: '#8A7361', ribbon: INK },
};
const FONT = url('Baloo_Bhaijaan_2Arabic/Baloo_Bhaijaan_2/BalooBhaijaan2-VariableFont_wght.ttf');
const underline = col => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 24' preserveAspectRatio='none'><path d='M5 15 Q 40 6 75 13 T 140 12 T 195 9' fill='none' stroke='${col}' stroke-width='9' stroke-linecap='round'/></svg>`)}")`;
const U = t => `<span class="u">${t}</span>`;
const GLYPHS = {
  card:   'M22 30 H78 Q86 30 86 38 V64 Q86 72 78 72 H22 Q14 72 14 64 V38 Q14 30 22 30 Z M26 44 H58 M26 54 H50 M26 62 H54',
  wallet: 'M22 30 H78 Q86 30 86 38 V72 Q86 80 78 80 H22 Q14 80 14 72 V38 Q14 30 22 30 Z M14 44 H86 M62 56 H86 V68 H62 Q56 68 56 62 Q56 56 62 56 Z',
  qr:     'M18 18 H42 V42 H18 Z M58 18 H82 V42 H58 Z M18 58 H42 V82 H18 Z M58 58 H66 M76 58 H82 V66 M58 72 V82 H70 M82 78 V82',
};

const css = th => `<style>
@font-face{font-family:"Rennlli Baloo";src:url("${FONT}") format("truetype");font-weight:400 800;}
*{box-sizing:border-box;margin:0;padding:0} html,body{background:transparent}
.c{position:relative;overflow:hidden;font-family:"Rennlli Baloo",sans-serif;-webkit-font-smoothing:antialiased;background:${THEMES[th]?.bg};color:${THEMES[th]?.fg}}
.abs{position:absolute} .mute{color:${THEMES[th]?.mute}}
.u{background-image:${underline(THEMES[th]?.mark)};background-repeat:no-repeat;background-size:100% .22em;background-position:0 82%}
</style>`;

// a post-style panel: headline block on top, the thick ribbon meandering through the lower part
function post(th, W, H, ar, en, ribbon) {
  return `<!doctype html><html><head><meta charset="utf-8">${css(th)}</head><body>
<div class="c" style="width:${W}px;height:${H}px">
  <svg class="abs" style="left:0;top:0" width="${W}" height="${H}"><path d="${ribbon}" fill="none" stroke="${THEMES[th].ribbon}" stroke-width="56" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <div class="abs" style="left:52px;right:52px;top:56px">
    <div dir="rtl" lang="ar" style="text-align:right;font-size:52px;font-weight:800;line-height:1.38">${ar}</div>
    <div class="mute" dir="ltr" lang="en" style="text-align:left;font-size:21px;font-weight:500;line-height:1.4;margin-top:34px;max-width:420px">${en}</div>
  </div>
</div></body></html>`;
}

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars', '--allow-file-access-from-files'] });
const page = await browser.newPage();

async function shot(name, html, w, h, { transparent = false } = {}) {
  const f = join(TMP, name + '.html'); writeFileSync(f, html);
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(f).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(OUT, name + '.png'), omitBackground: transparent });
  console.log(name + '.png');
}

// ---------- panels ----------
await shot('panel-hello', post('sand', 600, 560,
  `أهلاً فيك<br>بطاقتك رح تعيش<br>${U('بمحفظتك')}`,
  'Welcome. Your business card is about to live in your wallet',
  'M-60 470 C 60 380, 150 560, 270 500 S 420 380, 520 450 S 640 520, 700 470'), 600, 560);

await shot('panel-met', post('ink', 600, 600,
  `مش عارف وين<br>ممكن يوصلك شخص<br>قابلته ${U('اليوم')}`,
  'You never know where someone you met today could take you',
  'M-60 520 C 40 450, 140 600, 260 540 S 400 430, 500 500 S 620 580, 700 520'), 600, 600);

// ---------- step icons (as in the "how it works" story) ----------
for (const g of ['card', 'wallet', 'qr']) {
  await shot('icon-' + g, `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}</style></head><body>
<svg width="64" height="64" viewBox="0 0 100 100" style="display:block"><rect width="100" height="100" rx="24" fill="${PAPER}"/><path d="${GLYPHS[g]}" transform="translate(14 14) scale(.72)" fill="none" stroke="${INK}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg></body></html>`, 64, 64, { transparent: true });
}

// ---------- doodle tiles (social kit seamless tiles, 300 px shown, 600 px file) ----------
for (const th of ['ink', 'paper']) {
  await shot('doodle-' + th, `<!doctype html><html><head><style>html,body{margin:0}</style></head><body>
<img src="${url(`rennlli-social-kit/01-doodle-backgrounds/${th}/rennlli-doodle-${th}-seamless-tile-600.svg`)}" style="width:300px;height:300px;display:block"></body></html>`, 300, 300);
}

// ---------- logo loop, reversed (cream line, card stays Card), on Ink ----------
const LOADER = pathToFileURL(join(ROOT, 'rennlli-motion/icon-loader/index.html')).href;
const GIF_W = 240, FPS = 100 / 3;
await page.goto(`${LOADER}?render&name=ar&bg=none`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true');
const [lw, lh] = await page.evaluate('window.LOGO_SIZE');
const gh = Math.round(GIF_W * lh / lw);
const fdir = join(TMP, 'frames'); rmSync(fdir, { recursive: true, force: true }); mkdirSync(fdir);
await page.setViewport({ width: GIF_W, height: gh, deviceScaleFactor: 2 });
await page.goto(`${LOADER}?render&name=ar&w=${GIF_W}&h=${gh}&bg=none`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true');
await page.addStyleTag({ content: `[fill="#2F2629"],#loop{fill:${CREAM}!important} #sparks [fill="#8F7661"]{fill:${CREAM}!important}` });
const dur = await page.evaluate('window.DUR');
const n = Math.round(dur * FPS);
for (let i = 0; i < n; i++) {
  await page.evaluate(t => window.renderAt(t), i / FPS);
  await page.screenshot({ path: join(fdir, `f${String(i).padStart(4, '0')}.png`), omitBackground: true });
}
await browser.close();
const py = spawnSync(PYTHON, [join(HERE, 'email-gif.py'), fdir, join(OUT, 'logo-loop.gif'), String(GIF_W * 2), String(gh * 2), '30', INK], { stdio: 'inherit' });
if (py.status) process.exit(py.status);

// ---------- illustration on Paper, and the small reversed Arabic lockup for the footer ----------
spawnSync(PYTHON, ['-c', `
from PIL import Image, ImageChops
im = Image.open(r'${join(ROOT, 'rennlli-brand-guidelines/assets/illustration-exchange.jpg')}').convert('RGB')
im = im.crop((40, 170, 1500, 910)).resize((1040, 527), Image.LANCZOS)
im = im.point([min(255, int(v * 255 / 236)) for v in range(256)] * 3)  # lift the off-white to white first
ImageChops.multiply(im, Image.new('RGB', im.size, (247, 242, 235))).save(r'${join(OUT, 'illustration.jpg')}', quality=84, optimize=True, progressive=True)
print('illustration.jpg')
`], { stdio: 'inherit' });
rmSync(TMP, { recursive: true, force: true });
console.log('done; now run: python rennlli-email/_build/write-welcome.py');

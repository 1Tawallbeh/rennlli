// Rennlli social kit generator.
// Writes one HTML file per design into _build/html, then renders each to PNG with headless Chrome.
//   node rennlli-social-kit/_build/build.mjs            (build + render everything)
//   node rennlli-social-kit/_build/build.mjs --no-render (HTML + SVG only)
// Everything visual grows from the logo's single line: a looping stroke, round caps, one weight.
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = dirname(HERE);
const ROOT = dirname(KIT);
const HTML_DIR = join(HERE, 'html');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const RENDER = !process.argv.includes('--no-render');
const ONLY = process.argv.find(a => a.startsWith('--only='))?.slice(7); // render only names containing this text

const rel = p => relative(HTML_DIR, join(ROOT, p)).replace(/\\/g, '/');
const FONT = rel('Baloo_Bhaijaan_2Arabic/Baloo_Bhaijaan_2/BalooBhaijaan2-VariableFont_wght.ttf');
const LOGO = {
  mark: { light: rel('rennlli-logo-final/rennlli-1-symbol.svg'), dark: rel('rennlli-logo-final/dark/rennlli-1-symbol-reversed.svg') },
  ar: { light: rel('rennlli-logo-final/rennlli-2-symbol-arabic.svg'), dark: rel('rennlli-logo-final/dark/rennlli-2-symbol-arabic-reversed.svg') },
  hz: { light: rel('rennlli-brand-guidelines/assets/rennlli-logo-horizontal-700-color.svg'), dark: rel('rennlli-brand-guidelines/assets/rennlli-logo-horizontal-700-reversed.svg') },
  hzar: { light: rel('rennlli-brand-guidelines/assets/rennlli-logo-horizontal-ar-700-color.svg'), dark: rel('rennlli-brand-guidelines/assets/rennlli-logo-horizontal-ar-700-reversed.svg') },
  en: { light: rel('rennlli-logo-final/rennlli-3-symbol-english.svg'), dark: rel('rennlli-logo-final/dark/rennlli-3-symbol-english-reversed.svg') },
};
const ILLU = rel('rennlli-brand-guidelines/assets/illustration-exchange.jpg');

// ---------- themes (brand tokens; doodle is one tone off the background) ----------
const THEMES = {
  ink:   { bg: '#2F2629', fg: '#F7F2EB', mute: '#A8998C', doodle: '#463C40', doodle2: '#564B4E', line: '#4A4245', mark: '#CAB39E', logo: 'dark' },
  paper: { bg: '#F7F2EB', fg: '#2F2629', mute: '#735E4E', doodle: '#EBE0D2', doodle2: '#E1D3C2', line: '#DCD0C1', mark: '#CAB39E', logo: 'light' },
  sand:  { bg: '#E4D3C1', fg: '#2F2629', mute: '#5E4E43', doodle: '#D7C4B0', doodle2: '#CDB7A1', line: '#CAB39E', mark: '#8A7361', logo: 'light' },
};
const SPARK = '#EE7828';

// ---------- seeded random ----------
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- doodle glyphs: 100x100 boxes, drawn as strokes like the logo line ----------
const GLYPHS = {
  loop:    'M8 64 C 20 30, 52 20, 60 42 C 68 64, 36 74, 36 54 C 36 34, 70 28, 92 42',
  card:    'M22 30 H78 Q86 30 86 38 V64 Q86 72 78 72 H22 Q14 72 14 64 V38 Q14 30 22 30 Z M26 44 H58 M26 54 H50 M26 62 H54',
  spark:   'M30 70 L18 50 M50 64 L50 40 M70 70 L84 54',
  arrow:   'M12 62 C 28 30, 70 28, 86 56 M86 56 L70 54 M86 56 L88 40',
  qr:      'M18 18 H42 V42 H18 Z M58 18 H82 V42 H58 Z M18 58 H42 V82 H18 Z M58 58 H66 M76 58 H82 V66 M58 72 V82 H70 M82 78 V82',
  phone:   'M40 12 H60 Q70 12 70 22 V78 Q70 88 60 88 H40 Q30 88 30 78 V22 Q30 12 40 12 Z M45 78 H55',
  link:    'M16 50 C 16 32, 42 32, 50 50 C 58 68, 84 68, 84 50 C 84 32, 58 32, 50 50 C 42 68, 16 68, 16 50 Z',
  wallet:  'M22 30 H78 Q86 30 86 38 V72 Q86 80 78 80 H22 Q14 80 14 72 V38 Q14 30 22 30 Z M14 44 H86 M62 56 H86 V68 H62 Q56 68 56 62 Q56 56 62 56 Z',
  sparkle: 'M50 16 C 52 40, 60 48, 84 50 C 60 52, 52 60, 50 84 C 48 60, 40 52, 16 50 C 40 48, 48 40, 50 16 Z',
  wave:    'M8 50 Q 22 32, 36 50 T 64 50 T 92 50',
  ring:    'M50 34 A 16 16 0 1 1 49.9 34 Z',
  dot:     'M50 46 A 4 4 0 1 1 49.9 46 Z',
  hand:    'M20 70 C 30 60, 40 56, 52 56 L74 50 Q80 49 80 55 Q80 60 74 61 L58 64 M52 56 L56 44 Q58 38 64 40 Q68 42 66 48 L62 60 M20 70 L32 86',
  check:   'M24 52 L42 70 L78 32',
};
const GLYPH_BAG = ['loop','card','spark','arrow','qr','phone','link','wallet','sparkle','wave','ring','dot','check','card','loop','sparkle','spark','link'];

// ---------- the pattern: short pieces of the logo's line, thick, round-capped, tone on tone ----------
// Each fragment sits in a 100x100 box and is drawn with one even stroke, like a piece cut from the mark.
const FRAGS = [
  'M30 50 H70',                                                   // dash
  'M34 32 V56 Q34 72 50 72 Q66 72 66 56 V32',                     // U
  'M28 60 A 22 22 0 0 1 72 60',                                   // arch
  'M70 22 C 28 14 24 46 50 50 C 76 54 72 86 30 78',               // S
  'M50 32 A 18 18 0 1 1 49.9 32 Z',                               // ring
  'M22 54 Q 36 36 50 50 T 78 46',                                 // tilde
  'M42 26 V56 Q42 72 56 72 Q66 72 68 62',                         // hook
  'M10 70 C 30 72 50 58 50 40 C 50 22 26 24 28 42 C 30 62 62 76 92 60', // small loop (the mark)
  'M28 46 Q28 20 54 20 Q78 20 78 44 Q78 64 56 70',                // curl
  'M30 50 H70',                                                   // dash (weighted: most common in the guide)
  'M34 32 V56 Q34 72 50 72 Q66 72 66 56 V32',                     // U (weighted)
];
const DOT = 'M50 44 A 6 6 0 1 1 49.9 44 Z';

// Poisson-disc scatter so the pattern is even but never a grid.
function scatter(W, H, r, minD, wrap = false) {
  const pts = []; const tries = Math.round((W * H) / (minD * minD) * 6);
  for (let i = 0; i < tries; i++) {
    const x = r() * W, y = r() * H;
    let ok = true;
    for (const p of pts) {
      let dx = Math.abs(p[0] - x), dy = Math.abs(p[1] - y);
      if (wrap) { dx = Math.min(dx, W - dx); dy = Math.min(dy, H - dy); }
      if (dx * dx + dy * dy < minD * minD) { ok = false; break; }
    }
    if (ok) pts.push([x, y]);
  }
  return pts;
}
function fragment(x, y, r, T, scale) {
  const size = (74 + r() * 30) * scale;
  const isDot = r() < 0.07;
  const d = isDot ? DOT : FRAGS[Math.floor(r() * FRAGS.length)];
  const col = r() < 0.28 ? T.doodle2 : T.doodle;
  const rot = r() * 360;
  return `<path d="${d}" transform="translate(${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}) rotate(${rot.toFixed(0)} ${(size / 2).toFixed(1)} ${(size / 2).toFixed(1)}) scale(${(size / 100).toFixed(3)})" stroke="${col}" ${isDot ? `fill="${col}"` : ''}/>`;
}

// Build a pattern field.  opts.clear = [{cx,cy,rx,ry}] keeps those zones empty (never behind text or the logo).
function doodle(W, H, theme, opts = {}) {
  const T = THEMES[theme];
  const r = rng(opts.seed ?? 7);
  const scale = opts.scale ?? Math.max(W, H * 0.75) / 1080;
  const pts = scatter(W + 120, H + 120, r, 112 * scale).map(p => [p[0] - 60, p[1] - 60]);
  // pieces inside a clear zone are dropped whole (crisp edges, never half-faded)
  const inClear = (x, y) => (opts.clear || []).some(c => ((x - c.cx) / (c.rx + 40 * scale)) ** 2 + ((y - c.cy) / (c.ry + 40 * scale)) ** 2 < 1);
  const body = pts.map(([x, y]) => { const f = fragment(x, y, r, T, scale); return inClear(x, y) ? '' : f; }).join('');
  let mask = '', maskAttr = '';
  if (opts.mask && opts.clear?.length) {
    const id = 'm' + Math.floor(r() * 1e6);
    mask = `<defs><filter id="${id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.round(W / 36)}"/></filter><mask id="${id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="#fff"/>${opts.clear.map(c => `<ellipse cx="${c.cx}" cy="${c.cy}" rx="${c.rx}" ry="${c.ry}" fill="#000" filter="url(#${id}b)"/>`).join('')}</mask></defs>`;
    maskAttr = ` mask="url(#${id})"`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${mask}<g${maskAttr} fill="none" stroke-width="19" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
}

// Seamless tile: same fragments, scattered on a torus and wrapped across the edges.
function tile(theme, S = 600, seed = 3) {
  const T = THEMES[theme]; const r = rng(seed);
  const out = [];
  for (const [x, y] of scatter(S, S, r, 112, true)) {
    const st = r(); // keep each fragment identical across its wrapped copies
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) out.push(fragment(x + dx, y + dy, rng(Math.floor(st * 1e9)), T, 1));
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}"><rect width="${S}" height="${S}" fill="${T.bg}"/><g fill="none" stroke-width="19" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g></svg>`;
}

// ---------- page shell ----------
const CSS = `
@font-face{font-family:"Rennlli Baloo";src:url("${FONT}") format("truetype");font-weight:400 800;}
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:transparent}
.c{position:relative;overflow:hidden;font-family:"Rennlli Baloo","Baloo Bhaijaan 2",sans-serif;-webkit-font-smoothing:antialiased}
.bg{position:absolute;inset:0}
.bg svg{display:block}
.abs{position:absolute}
.ar{direction:rtl;font-feature-settings:"kern"}
.en{direction:ltr}
.ctr{left:0;right:0;text-align:center}
img{display:block}
.illu{mix-blend-mode:multiply;filter:brightness(1.06) contrast(1.12)}
`;
function page(name, W, H, theme, inner, bgSvg) {
  const T = THEMES[theme];
  return { name, W, H, html: `<!doctype html><html><head><meta charset="utf-8"><title>${name}</title><style>${CSS}
.c{width:${W}px;height:${H}px;background:${T.bg};color:${T.fg}}
.mute{color:${T.mute}}</style></head><body><div class="c"><div class="bg">${bgSvg ?? ''}</div>${inner}</div></body></html>` };
}
const logo = (kind, theme) => LOGO[kind][THEMES[theme].logo];
const sparkDot = (s = 22) => `<span style="display:inline-block;width:${s}px;height:${s}px;border-radius:50%;background:${SPARK};vertical-align:baseline;margin-inline-start:${s * 0.3}px"></span>`;

const designs = [];
const add = d => designs.push(d);

// ======================= DOODLE BACKGROUNDS (3 themes x story / post / square + tile) =======================
const svgOut = [];
for (const th of Object.keys(THEMES)) {
  for (const [label, W, H, seed] of [['story-1080x1920', 1080, 1920, 11], ['post-1080x1350', 1080, 1350, 12], ['square-1080x1080', 1080, 1080, 13], ['landscape-1600x900', 1600, 900, 14]]) {
    const svg = doodle(W, H, th, { seed });
    add({ ...page(`01-doodle-backgrounds/${th}/rennlli-doodle-${th}-${label}`, W, H, th, '', svg) });
    svgOut.push([`01-doodle-backgrounds/${th}/rennlli-doodle-${th}-${label}.svg`, svg.replace('<svg ', `<svg style="background:${THEMES[th].bg}" `).replace('><', `><rect width="${W}" height="${H}" fill="${THEMES[th].bg}"/><`)]);
  }
  svgOut.push([`01-doodle-backgrounds/${th}/rennlli-doodle-${th}-seamless-tile-600.svg`, tile(th)]);
}

// ======================= LOGO: profile pictures + highlight covers =======================
for (const th of Object.keys(THEMES)) {
  add(page(`02-logo/profile/rennlli-profile-${th}-1080`, 1080, 1080, th,
    `<img class="abs" src="${logo('mark', th)}" style="width:640px;left:220px;top:262px">`));
}
const HL = [['about', 'loop', 'عنّا', 'About'], ['how', 'card', 'كيف', 'How'], ['soon', 'sparkle', 'قريباً', 'Soon'], ['wallet', 'wallet', 'المحفظة', 'Wallet'], ['scan', 'qr', 'امسح', 'Scan']];
for (const th of ['ink', 'sand']) for (const [k, g] of HL) {
  const T = THEMES[th];
  add(page(`02-logo/highlight-covers/${th}/rennlli-highlight-${th}-${k}`, 1080, 1080, th,
    `<svg class="abs" style="left:340px;top:340px" width="400" height="400" viewBox="0 0 100 100"><path d="${GLYPHS[g]}" fill="none" stroke="${T.fg}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>`));
}
for (const th of Object.keys(THEMES)) for (const [k, w] of [['arabic', 560], ['english', 760]]) {
  add(page(`02-logo/lockups/rennlli-logo-${k}-${th}-1080`, 1080, 1080, th,
    `<div class="abs" style="inset:0;display:flex;align-items:center;justify-content:center"><img src="${logo(k === 'arabic' ? 'ar' : 'en', th)}" style="width:${w}px;max-height:820px;object-fit:contain"></div>`));
}

// ======================= INSTAGRAM: first 3 posts (one line runs through all three) =======================
const igBg = (th, i, clear) => doodle(1080, 1350, th, { seed: 40 + i, clear });
// Post 1 — the reveal
add(page('03-instagram/posts/rennlli-ig-post-1-reveal-1080x1350', 1080, 1350, 'ink', `
  <img class="abs" src="${logo('ar', 'ink')}" style="width:400px;left:340px;top:170px">
  <div class="abs ctr" style="top:830px"><div class="ar" style="font-size:66px;font-weight:700;line-height:1.3">بطاقات أعمال. تجمع الناس.</div>
  <div class="en mute" style="font-size:38px;font-weight:500;margin-top:8px">Business cards. Connect people.</div></div>`,
  igBg('ink', 0, [{ cx: 540, cy: 560, rx: 420, ry: 520 }, { cx: 540, cy: 900, rx: 520, ry: 140 }])));
// Post 2 — the idea
add(page('03-instagram/posts/rennlli-ig-post-2-idea-1080x1350', 1080, 1350, 'paper', `
  <div class="abs ar" style="top:150px;right:96px;left:96px;font-size:84px;font-weight:800;line-height:1.25">التعارف ما بيخلص<br>بالمصافحة.</div>
  <div class="abs en mute" style="top:390px;left:96px;right:96px;text-align:right;font-size:40px;font-weight:500">A meeting should lead somewhere.</div>
  <img class="abs illu" src="${ILLU}" style="width:880px;left:100px;top:470px">
  <div class="abs ctr ar" style="top:1060px;font-size:38px;font-weight:600">رنلّي: بطاقة أعمالك الرقمية، بالعربي والإنجليزي.</div>`,
  igBg('paper', 1, [{ cx: 540, cy: 300, rx: 560, ry: 220 }, { cx: 540, cy: 820, rx: 520, ry: 330 }, { cx: 540, cy: 1080, rx: 540, ry: 80 }])));
// Post 3 — soon
add(page('03-instagram/posts/rennlli-ig-post-3-soon-1080x1350', 1080, 1350, 'sand', `
  <img class="abs" src="${logo('mark', 'sand')}" style="width:300px;left:390px;top:170px">
  <div class="abs ctr ar" style="top:430px;font-size:240px;font-weight:800;line-height:1.2">قريباً</div>
  <div class="abs ctr en" style="top:760px;font-size:96px;font-weight:700;line-height:1">Soon${sparkDot(26)}</div>
  <div class="abs ctr" style="top:930px"><div class="ar" style="font-size:42px;font-weight:600">بطاقتك بتعيش بمحفظتك.</div><div class="en mute" style="font-size:34px;font-weight:500;margin-top:4px">Your card lives in your wallet.</div></div>`,
  igBg('sand', 2, [{ cx: 540, cy: 640, rx: 520, ry: 520 }, { cx: 540, cy: 1010, rx: 480, ry: 110 }])));
// Grid preview of the three together (posted order 1,2,3 shows on the profile as 3 · 2 · 1)
// (built after render, see below)

// ======================= LINKEDIN + X =======================
add(page('04-linkedin/rennlli-linkedin-post-1200x627', 1200, 627, 'paper', `
  <img class="abs" src="${logo('hz', 'paper')}" style="height:64px;left:70px;top:60px">
  <div class="abs en" style="left:70px;top:170px;width:560px;font-size:56px;font-weight:800;line-height:1.1">Rennlli is coming soon.</div>
  <div class="abs en mute" style="left:70px;top:330px;width:540px;font-size:23px;font-weight:400;line-height:1.5">A bilingual digital business card. Make it in a minute, add it to Apple Wallet or Google Wallet, and anyone who scans it saves your details. No app needed.</div>
  <div class="abs ar" style="left:70px;top:494px;width:540px;text-align:left;font-size:30px;font-weight:700">رنلّي قريباً. بطاقات أعمال. تجمع الناس.</div>
  <img class="abs illu" src="${ILLU}" style="width:600px;left:600px;top:150px">`,
  doodle(1200, 627, 'paper', { seed: 60, clear: [{ cx: 330, cy: 320, rx: 360, ry: 330 }, { cx: 900, cy: 340, rx: 330, ry: 220 }] })));
add(page('04-linkedin/rennlli-linkedin-post-square-1200x1200', 1200, 1200, 'ink', `
  <img class="abs" src="${logo('mark', 'ink')}" style="width:360px;left:420px;top:170px">
  <div class="abs ctr en" style="top:520px;font-size:84px;font-weight:800;line-height:1.1">Rennlli is coming soon.</div>
  <div class="abs ctr ar" style="top:650px;font-size:60px;font-weight:700">رنلّي قريباً</div>
  <div class="abs ctr en mute" style="top:790px;left:170px;right:170px;font-size:30px;line-height:1.5">Business cards that are simple to share and hard to forget, so a quick exchange becomes a real connection.</div>`,
  doodle(1200, 1200, 'ink', { seed: 61, clear: [{ cx: 600, cy: 640, rx: 560, ry: 520 }] })));
add(page('05-x-twitter/rennlli-x-post-1600x900', 1600, 900, 'ink', `
  <img class="abs" src="${logo('mark', 'ink')}" style="width:420px;left:150px;top:230px">
  <div class="abs" style="left:700px;top:230px;width:780px">
    <div class="ar" style="font-size:120px;font-weight:800;line-height:1.15;text-align:left">قريباً</div>
    <div class="en" style="font-size:72px;font-weight:700;line-height:1.1">Soon${sparkDot(20)}</div>
    <div class="en mute" style="font-size:34px;font-weight:500;margin-top:34px">Business cards. Connect people.</div>
    <div class="ar mute" style="font-size:34px;font-weight:500;text-align:left">بطاقات أعمال. تجمع الناس.</div></div>`,
  doodle(1600, 900, 'ink', { seed: 70, clear: [{ cx: 360, cy: 440, rx: 330, ry: 300 }, { cx: 1080, cy: 450, rx: 470, ry: 330 }] })));
add(page('05-x-twitter/rennlli-x-header-1500x500', 1500, 500, 'paper', `
  <img class="abs" src="${logo('hz', 'paper')}" style="height:120px;left:50%;top:190px;transform:translateX(-50%)">`,
  doodle(1500, 500, 'paper', { seed: 71, clear: [{ cx: 750, cy: 260, rx: 330, ry: 190 }] })));

// ======================= STORIES: launch set (1080x1920, safe area 250px top/bottom) =======================
const st = (n, slug, th, inner, clear, seed) => add(page(`06-stories/launch/rennlli-story-${n}-${slug}-1080x1920`, 1080, 1920, th, inner, doodle(1080, 1920, th, { seed, clear })));
st(1, 'teaser', 'ink', `
  <div class="abs ctr" style="top:760px"><div class="ar" style="font-size:96px;font-weight:800;line-height:1.3">في إشي جديد<br>جاي…</div>
  <div class="en mute" style="font-size:46px;font-weight:500;margin-top:24px">Something new is on its way.</div></div>`,
  [{ cx: 540, cy: 960, rx: 520, ry: 320 }], 81);
st(2, 'meet-rennlli', 'paper', `
  <img class="abs" src="${logo('ar', 'paper')}" style="width:520px;left:280px;top:420px">
  <div class="abs ctr" style="top:1290px"><div class="ar" style="font-size:70px;font-weight:700">بطاقات أعمال. تجمع الناس.</div>
  <div class="en mute" style="font-size:44px;font-weight:500;margin-top:6px">Business cards. Connect people.</div></div>`,
  [{ cx: 540, cy: 790, rx: 440, ry: 520 }, { cx: 540, cy: 1360, rx: 560, ry: 150 }], 82);
const step = (top, g, ar, en) => `<div class="abs" style="top:${top}px;left:110px;right:110px;display:flex;align-items:center;gap:40px;flex-direction:row-reverse">
  <svg width="150" height="150" viewBox="0 0 100 100" style="flex:none;background:#F7F2EB;border-radius:36px"><path d="${GLYPHS[g]}" transform="translate(14 14) scale(.72)" fill="none" stroke="#2F2629" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>
  <div style="flex:1;text-align:right"><div class="ar" style="font-size:54px;font-weight:700;line-height:1.3">${ar}</div><div class="en mute" style="font-size:34px;font-weight:500;text-align:right">${en}</div></div></div>`;
st(3, 'how-it-works', 'sand', `
  <div class="abs ctr" style="top:300px"><div class="ar" style="font-size:92px;font-weight:800;line-height:1.3">بطاقة أعمالك،<br>على جوالك.</div>
  <div class="en mute" style="font-size:44px;font-weight:500;margin-top:10px">Your business card, on your phone.</div></div>
  ${step(780, 'card', 'اعملها بدقيقة', 'Make it in a minute')}
  ${step(1010, 'wallet', 'ضيفها لمحفظتك', 'Add it to Apple or Google Wallet')}
  ${step(1240, 'qr', 'صوّر الرمز، واحفظ الرقم', 'Scan the code, save the contact')}
  <div class="abs ctr" style="top:1480px"><div class="ar" style="font-size:46px;font-weight:700">بدون تطبيق.</div><div class="en mute" style="font-size:34px;font-weight:500">No app needed.</div></div>`,
  [{ cx: 540, cy: 420, rx: 520, ry: 230 }, { cx: 540, cy: 1150, rx: 560, ry: 470 }], 83);
st(4, 'both-ways', 'paper', `
  <div class="abs ctr" style="top:330px"><div class="ar" style="font-size:96px;font-weight:800;line-height:1.3">وصلك كرت؟<br>ردّ بكرتك.</div>
  <div class="en mute" style="font-size:46px;font-weight:500;margin-top:10px">Got a card? Send yours back.</div></div>
  <img class="abs illu" src="${ILLU}" style="width:1000px;left:40px;top:860px">
  <div class="abs ctr ar" style="top:1530px;font-size:42px;font-weight:600">التعارف بالاتجاهين، بنفس اللحظة.</div>`,
  [{ cx: 540, cy: 470, rx: 540, ry: 260 }, { cx: 540, cy: 1200, rx: 560, ry: 420 }], 84);
st(5, 'soon', 'ink', `
  <img class="abs" src="${logo('mark', 'ink')}" style="width:360px;left:360px;top:400px">
  <div class="abs ctr ar" style="top:760px;font-size:260px;font-weight:800;line-height:1.2">قريباً</div>
  <div class="abs ctr en" style="top:1110px;font-size:110px;font-weight:700;line-height:1">Soon${sparkDot(28)}</div>
  <div class="abs ctr" style="top:1360px"><div class="ar" style="font-size:46px;font-weight:600">تابعونا، وكونوا أول من يجرّبها.</div>
  <div class="en mute" style="font-size:38px;font-weight:500;margin-top:4px">Follow along and be first to try it.</div></div>`,
  [{ cx: 540, cy: 930, rx: 520, ry: 640 }], 85);
// Story frames with an empty centre: drop any post on top (repost / share-to-story frame)
for (const th of Object.keys(THEMES)) {
  add(page(`06-stories/share-frames/rennlli-story-frame-${th}-1080x1920`, 1080, 1920, th, `
    <img class="abs" src="${logo('mark', th)}" style="width:150px;left:465px;top:250px">
    <!-- empty area 110,470 to 970,1550 (860 x 1080): place the post here -->
    <div class="abs ctr ar" style="top:1600px;font-size:44px;font-weight:600">بطاقات أعمال. تجمع الناس.</div>`,
    doodle(1080, 1920, th, { seed: 90 + th.length, clear: [{ cx: 540, cy: 1000, rx: 520, ry: 720 }] })));
}


// ======================= CAMPAIGN: "don't lose the people you meet" =======================
// Typographic posts. Arabic headline first, English beneath it, the logo always in the bottom-left corner,
// pattern kept away from the text (at least a third of the frame stays empty). One hand-drawn underline
// (a piece of the logo line) marks the key words; Spark appears once, as the dot after "Soon".
const underline = col => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 24' preserveAspectRatio='none'><path d='M5 15 Q 40 6 75 13 T 140 12 T 195 9' fill='none' stroke='${col}' stroke-width='9' stroke-linecap='round'/></svg>`)}")`;
const U = txt => `<span class="u">${txt}</span>`;
const KEYS = `<span class="keys" dir="ltr"><kbd>Ctrl</kbd><b>+</b><kbd>Z</kbd></span>`;
const FORMATS = {
  post:   { W: 1080, H: 1350, box: [96, 150, 96, 300], h: 98, e: 40, logo: 68, foot: 100, folder: '03-instagram/campaign', tag: 'ig', suffix: '1080x1350' },
  story:  { W: 1080, H: 1920, box: [90, 330, 90, 560], h: 104, e: 44, logo: 76, foot: 290, folder: '06-stories/campaign', tag: 'story', suffix: '1080x1920' },
  square: { W: 1200, H: 1200, box: [110, 140, 110, 290], h: 96, e: 46, logo: 70, foot: 110, folder: '04-linkedin/campaign', tag: 'linkedin', suffix: '1200x1200' },
  wide:   { W: 1600, H: 900,  box: [520, 110, 110, 230], h: 92, e: 38, logo: 66, foot: 90, folder: '05-x-twitter/campaign', tag: 'x', suffix: '1600x900' },
};
// o: { box, foot, logo, name, clear: [...extra clear zones], over: '...svg drawn above the pattern' }
function hook(fmt, slug, th, ar, en, seed, o = {}) {
  const F = { ...FORMATS[fmt], ...(o.box && { box: o.box }), ...(o.foot && { foot: o.foot }), ...(o.logo && { logo: o.logo }) }, T = THEMES[th];
  const [bl, bt, br, bb] = F.box;
  const bw = F.W - bl - br, bh = F.H - bt - bb;
  const logoLeft = fmt === 'wide' ? 110 : bl;
  const clear = [{ cx: bl + bw / 2, cy: bt + bh / 2, rx: bw / 2 + 120, ry: bh / 2 + 110 },
                 { cx: F.W / 2, cy: F.H - F.foot - F.logo / 2, rx: F.W / 2 + 60, ry: F.logo + 30 }, ...(o.clear || [])];
  const css = `<style>.u{background-image:${underline(T.mark)};background-repeat:no-repeat;background-size:100% .22em;background-position:0 82%}
    .keys{display:inline-flex;align-items:center;gap:.18em;vertical-align:.06em;margin:0 .1em}
    .keys kbd{font:inherit;font-size:.62em;font-weight:700;line-height:1;padding:.22em .38em .26em;border:.07em solid currentColor;border-bottom-width:.16em;border-radius:.26em}
    .keys b{font-size:.6em;font-weight:600}</style>`;
  const inner = `${css}
  <div class="abs" style="left:${bl}px;top:${bt}px;width:${bw}px;height:${bh}px;display:flex;flex-direction:column;justify-content:center;align-items:stretch">
    <div class="ar" dir="rtl" lang="ar" style="text-align:right;font-size:${F.h}px;font-weight:800;line-height:1.38">${ar}</div>
    <div class="en mute" dir="ltr" lang="en" style="text-align:left;font-size:${F.e}px;font-weight:500;line-height:1.4;margin-top:${Math.round(F.h * 0.8)}px;max-width:${Math.round(bw * 0.86)}px">${en}</div></div>
  <img class="abs" src="${logo('hzar', th)}" style="height:${F.logo}px;left:${logoLeft}px;bottom:${F.foot}px">`;
  add(page(o.name || `${F.folder}/rennlli-${F.tag}-${slug}-${F.suffix}`, F.W, F.H, th, inner, (o.noPattern ? '' : doodle(F.W, F.H, th, { seed, clear })) + (o.over || '')));
}

// ---------- connected carousels: one thick doodle line runs unbroken across three slides ----------
// The line is a cursive loop (a prolate trochoid, like the mark) drawn once over a 3 x 1080 strip;
// each slide shows its own third, so swiping reads as one continuous stroke.
function loopPath(r, x0, y0, len, a, b, drift) {
  const pts = []; const ph1 = r() * 6, ph2 = r() * 6;
  const steps = Math.round(len / 3);
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * (len / a);
    const bb = b * (0.9 + 0.28 * Math.sin(t * 0.53 + ph1));
    pts.push([x0 + a * t - bb * Math.sin(t), y0 - bb * Math.cos(t) * 0.8 + drift * Math.sin(t * 0.16 + ph2)]);
  }
  return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
}
// Connected line: one bold ribbon that meanders through the lower half of every post, edge to edge,
// so a row of three posts reads as one piece. High contrast, like a road drawn through the set.
const RIBBON = { ink: '#E4D3C1', paper: '#2F2629', sand: '#2F2629' };
function ribbonPath(r, totalW, yMin, yMax) {
  // meander points: alternate high / low with varied spacing, then a smooth Catmull-Rom curve through them
  const pts = [[-220, yMin + (yMax - yMin) * 0.25]];
  let x = -220, up = false;
  while (x < totalW + 220) {
    x += 270 + r() * 260;
    const t = r() * 0.28;
    pts.push([x, up ? yMin + (yMax - yMin) * t : yMax - (yMax - yMin) * t]);
    up = !up;
  }
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
}
// Seam-locked wave: one crest sits exactly on every edge between posts, with a flat (horizontal) tangent,
// and one trough of varied depth and position falls inside each post. Because the line is level where
// posts meet, it joins whether the posts sit side by side at full 4:5 or Instagram's grid trims 34 px off
// each side (the trimmed strip is the flat top of a crest, so the visible tiles still meet).
function seamPath(r, N, W, yHi, yLo) {
  const pts = [[-240, yHi + 30]];
  for (let i = 0; i < N; i++) {
    pts.push([i * W + W * (0.42 + r() * 0.16), yLo - r() * 60]);
    pts.push([(i + 1) * W, yHi + r() * 40]);
  }
  pts.push([N * W + 240, yHi + 60]);
  let d = `M${pts[0][0]} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1], [x2, y2] = pts[i], h = (x2 - x1) / 2;
    d += ` C${(x1 + h).toFixed(1)} ${y1.toFixed(1)} ${(x2 - h).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return d;
}
// items: [{ th, copy: [ar, en], name }] laid left to right; the ribbon runs unbroken through all of them.
// grid: true is for posts that sit next to each other on the profile grid; it uses the seam-locked wave
// so the line reads as one piece both on the grid and when the full posts are viewed side by side.
function linked(items, seed, { grid = false } = {}) {
  const W = 1080, H = 1350, N = items.length;
  const step = W, trim = 0;
  const d = grid ? seamPath(rng(seed), N, W, 820, 1150) : ribbonPath(rng(seed), step * N, 735, 1175);
  items.forEach(({ th, copy: [ar, en], name }, i) => {
    const over = `<svg class="abs" style="left:0;top:0" width="${W}" height="${H}" viewBox="${i * step - trim} 0 ${W} ${H}"><path d="${d}" fill="none" stroke="${RIBBON[th]}" stroke-width="100" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    hook('post', '', th, ar, en, seed + i, { name, over, noPattern: true, box: [96, 110, 96, 660], foot: 70, logo: 58 });
  });
}
// Icon line: the Rennlli mark itself, drawn large in the background tone, with its stroke extended back
// through the earlier posts. The lead-in meets the mark's free tail end at (78, 139.4) in mark units,
// with the same direction (0.875, -0.485) and width (43.1 units), so the join reads as one stroke.
const ICON_TONE = { ink: '#4A3F43', paper: '#E1D3C2', sand: '#C6B09B' };
function iconLinked(items, { s = 1.7, ox = 1560, oy = 110, lead } = {}) {
  const W = 1080, H = 1350;
  const src = readFileSync(join(ROOT, 'rennlli-brand-guidelines/assets/rennlli-mark-black.svg'), 'utf8');
  items.forEach(({ th, copy: [ar, en], name }, i) => {
    const tone = ICON_TONE[th];
    const mark = src.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, '').replace(/fill="#[0-9A-Fa-f]{3,6}"/g, `fill="${tone}"`);
    const tail = [ox + 78 * s, oy + 139.4 * s], dir = [0.875, -0.485], k = 420;
    // end 2 px inside the mark so the butt cap overlaps the tail instead of leaving a hairline
    const end = [tail[0] + dir[0] * 2, tail[1] + dir[1] * 2];
    const d = `${lead} C${(1080 + 260)} 1000 ${(tail[0] - dir[0] * k).toFixed(1)} ${(tail[1] - dir[1] * k).toFixed(1)} ${end[0].toFixed(1)} ${end[1].toFixed(1)}`;
    const over = `<svg class="abs" style="left:0;top:0" width="${W}" height="${H}" viewBox="${i * W} 0 ${W} ${H}">`
      + `<path d="${d}" fill="none" stroke="${tone}" stroke-width="${(43.1 * s).toFixed(1)}" stroke-linecap="butt" stroke-linejoin="round"/>`
      + `<g transform="translate(${ox} ${oy}) scale(${s})">${mark}</g></svg>`;
    hook('post', '', th, ar, en, 711 + i, { name, over, noPattern: true, box: [96, 110, 96, 660], foot: 70, logo: 58 });
  });
}
const carousel = (slug, th, slides, seed) => linked(slides.map((copy, i) => ({ th, copy, name: `03-instagram/carousels/${slug}/rennlli-carousel-${slug}-slide-${i + 1}-1080x1350` })), seed);
// Campaign lines: no full stop at the end of any sentence
const COPY = {
  'come-back-1':   ['اللي راح…<br>ممكن يرجع؟', 'What’s gone… could it come back?'],
  'come-back-2':   [`طيب، لو في طريقة<br>تعمل فيها ${KEYS}<br>${U('لعلاقاتك')}؟`, 'What if your connections had a Ctrl + Z?'],
  'come-back':     [`اللي راح… ممكن يرجع؟<br>طيب، لو في طريقة تعمل<br>فيها ${KEYS} ${U('لعلاقاتك')}؟`, 'What’s gone… could it come back? What if your connections had a Ctrl + Z?'],
  'remember':      [`بتتذكره؟<br>هو غالباً ${U('ناسيك')}`, 'You remember them? They’ve probably forgotten you'],
  'met-today':     [`مش عارف وين<br>ممكن يوصلك شخص<br>قابلته ${U('اليوم')}`, 'You never know where someone you met today could take you'],
  'no-story':      [`عندك رقم…<br>بس ما عندك ${U('قصة')}؟`, 'You have their number… but not their story?'],
  'stay-in-touch': [`في حدا كان لازم<br>تضل ${U('على تواصل')} معه`, 'There’s someone you should have stayed in touch with'],
  'never-forget':  [`لو في طريقة ما تنسى<br>حتى ${U('اللي ناسيك')}؟`, 'What if you never forgot, not even the ones who forgot you?'],
};
const c = k => COPY[k];
// Instagram: 6 posts (the first is a 2-slide carousel). Posted 01 → 06, the profile grid shows
// row 1: 06 · 05 · 04 and row 2: 03 · 02 · 01; each row is one piece with one ribbon running through it.
const ig = (n, slug, th, k) => ({ th, copy: c(k), name: `03-instagram/campaign/rennlli-ig-${n}-${slug}-1080x1350` });
linked([ig('06', 'never-forget', 'ink', 'never-forget'), ig('05', 'stay-in-touch', 'ink', 'stay-in-touch'), ig('04', 'no-story', 'ink', 'no-story')], 701, { grid: true });
// Row 2 triptych: the whole mark, unscaled in proportion and never cut by the outer edges, sits across
// posts 02 and 01 below the headlines; its own stroke is drawn back through post 03 so the row reads as one line.
// English here follows the campaign brief word for word (it overrides COPY for these three posts only).
const brief = (item, en) => ({ ...item, copy: [item.copy[0], en] });
iconLinked([
  brief(ig('03', 'met-today', 'sand', 'met-today'), 'You never know where someone you met today could take you.'),
  brief(ig('02', 'remember', 'sand', 'remember'), 'You remember them?<br>They’re probably forgotten you.'),
  brief(ig('01', 'come-back-slide-1', 'sand', 'come-back-1'), 'Maybe gone... could it come back?'),
],{ s: 1.6, ox: 1640, oy: 215, lead: 'M-200 860 C150 860 300 1120 600 1120 C860 1120 900 1000 1080 1000' });
hook('post', '01-come-back-slide-2', 'sand', ...c('come-back-2'), 202, { box: [96, 120, 96, 410], foot: 70, logo: 58 });
// Carousels: three slides joined by one line
carousel('forgotten', 'ink', [c('remember'), c('no-story'), c('never-forget')], 601);
carousel('ctrl-z', 'sand', [c('come-back-1'), c('come-back-2'), c('stay-in-touch')], 611);
carousel('met-today', 'paper', [c('met-today'), c('stay-in-touch'), c('never-forget')], 621);
// Stories: the same lines, the Ctrl + Z one split over two frames
hook('story', '01-come-back-a', 'ink', ...c('come-back-1'), 301);
hook('story', '02-come-back-b', 'ink', ...c('come-back-2'), 302);
hook('story', '03-remember', 'sand', ...c('remember'), 303);
hook('story', '04-met-today', 'paper', ...c('met-today'), 304);
hook('story', '05-no-story', 'ink', ...c('no-story'), 305);
hook('story', '06-stay-in-touch', 'sand', ...c('stay-in-touch'), 306);
hook('story', '07-never-forget', 'paper', ...c('never-forget'), 307);
// LinkedIn: the three lines closest to professional networking
hook('square', '01-met-today', 'paper', ...c('met-today'), 401);
hook('square', '02-stay-in-touch', 'ink', ...c('stay-in-touch'), 402);
hook('square', '03-no-story', 'sand', ...c('no-story'), 403);
// X: short, sharp lines
hook('wide', '01-remember', 'ink', ...c('remember'), 501);
hook('wide', '02-come-back', 'sand', ...c('come-back'), 502);
hook('wide', '03-never-forget', 'paper', ...c('never-forget'), 503);

// ---------- write + render ----------
mkdirSync(HTML_DIR, { recursive: true });
for (const [p, svg] of svgOut) { const f = join(KIT, p); mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, svg); }
for (const d of designs) {
  const f = join(HTML_DIR, d.name.replace(/\//g, '__') + '.html');
  writeFileSync(f, d.html);
  d.file = f;
}
console.log(`${designs.length} designs, ${svgOut.length} SVGs`);
if (RENDER) {
  for (const d of designs.filter(d => !ONLY || d.name.includes(ONLY))) {
    const out = join(KIT, d.name + '.png');
    mkdirSync(dirname(out), { recursive: true });
    execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--force-color-profile=srgb',
      '--allow-file-access-from-files', '--virtual-time-budget=4000', `--window-size=${d.W},${d.H}`, `--screenshot=${out}`, pathToFileURL(d.file).href], { stdio: 'ignore' });
    if (!existsSync(out)) console.error('FAILED', d.name);
  }
  console.log('rendered');
}

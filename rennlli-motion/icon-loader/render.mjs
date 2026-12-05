// Renders the logo loader for three variants (symbol, symbol + Arabic, symbol + English) to:
//   *.gif   transparent, infinite loop, 2x size for sharp email display (show at half width)
//   *.webm  transparent (VP9 alpha), one seamless cycle, for web pages and video editors (use with loop)
//   *.mp4   paper background, H.264, the cycle repeated 4 times so it reads as a loop in any player
// Every frame is drawn at 2x and scaled down for clean edges.
// Needs puppeteer-core and ffmpeg-static installed in a folder passed as RENDER_DEPS, Google Chrome, and Python with Pillow.
//   node rennlli-motion/icon-loader/build.mjs
//   RENDER_DEPS=<folder with node_modules> node rennlli-motion/icon-loader/render.mjs [--only=en] [--gif-only]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const req = createRequire(join(process.env.RENDER_DEPS || here, 'package.json'));
const puppeteer = req('puppeteer-core');
const ffmpeg = req('ffmpeg-static');
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PYTHON = process.env.PYTHON || 'python';
const ONLY = process.argv.find(a => a.startsWith('--only='))?.slice(7);
const OUT = join(here, 'out');
mkdirSync(OUT, { recursive: true });

const VIDEO = 1080, VIDEO_FPS = 60, REPEATS = 4, PAPER = '#F7F2EB';
const GIF_W = 480, GIF_FPS = 100 / 3; // GIF delays are in 1/100 s: 3 = 33.3 fps
const JOBS = [
  { name: 'symbol', file: 'rennlli-logo-loader' },
  { name: 'ar', file: 'rennlli-logo-loader-ar' },
  { name: 'en', file: 'rennlli-logo-loader-en' },
].filter(j => !ONLY || j.name === ONLY);

const exec = (cmd, args) => new Promise((res, rej) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'inherit', 'pipe'] });
  let err = ''; p.stderr.on('data', d => err += d);
  p.on('close', c => c ? rej(new Error(`${cmd} failed:\n${err.slice(-3000)}`)) : res());
});

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
const page = await browser.newPage();
const base = pathToFileURL(join(here, 'index.html')).href;

// draws one cycle with a transparent background at 2x into dir/f0000.png …
async function frames(job, w, h, fps, dir) {
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.goto(`${base}?render&name=${job.name}&w=${w}&h=${h}&bg=none`, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true');
  const dur = await page.evaluate('window.DUR');
  const n = Math.round(dur * fps);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.renderAt(t), i / fps);
    writeFileSync(join(dir, `f${String(i).padStart(4, '0')}.png`), await page.screenshot({ type: 'png', omitBackground: true }));
  }
  return n;
}

const GIF_ONLY = process.argv.includes('--gif-only');
for (const job of JOBS) {
  // ---- video: 1080 square, 60 fps ----
  const vdir = join(OUT, '_v_' + job.name);
  if (!GIF_ONLY) {
  const n = await frames(job, VIDEO, VIDEO, VIDEO_FPS, vdir);
  const src = ['-framerate', String(VIDEO_FPS), '-i', join(vdir, 'f%04d.png')];
  const down = `scale=${VIDEO}:${VIDEO}:flags=lanczos`;
  await exec(ffmpeg, ['-y', ...src, '-vf', `${down},format=yuva420p`,
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '18', '-row-mt', '1', '-auto-alt-ref', '0', join(OUT, job.file + '.webm')]);
  await exec(ffmpeg, ['-y', '-f', 'lavfi', '-i', `color=c=${PAPER}:s=${VIDEO}x${VIDEO}:r=${VIDEO_FPS}`, '-stream_loop', String(REPEATS - 1), ...src,
    '-filter_complex', `[1:v]${down}[l];[0:v][l]overlay=shortest=1:format=auto,format=yuv420p`,
    '-c:v', 'libx264', '-profile:v', 'high', '-crf', '12', '-preset', 'slow', '-tune', 'animation', '-movflags', '+faststart', join(OUT, job.file + '.mp4')]);
  console.log(`${job.file}: video ${n} frames x${REPEATS}`);
  }

  // ---- GIF: logo-shaped canvas, transparent ----
  await page.goto(`${base}?render&name=${job.name}`, { waitUntil: 'load' });
  await page.waitForFunction('window.__ready === true');
  const [lw, lh] = await page.evaluate('window.LOGO_SIZE');
  const gh = Math.round(GIF_W * lh / lw);
  const gdir = join(OUT, '_g_' + job.name);
  await frames(job, GIF_W, gh, GIF_FPS, gdir);
  await exec(PYTHON, [join(here, 'gif.py'), gdir, join(OUT, job.file + '.gif'), String(GIF_W), String(gh), '30']);
  console.log(`${job.file}: gif ${GIF_W}x${gh}`);

  rmSync(vdir, { recursive: true, force: true }); rmSync(gdir, { recursive: true, force: true });
}
await browser.close();

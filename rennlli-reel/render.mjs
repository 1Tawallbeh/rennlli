// Renders index.html to rennlli-reel.mp4 (1080x1920, 30 fps, H.264) for Instagram Reels.
// Run `node audio.mjs` first to make reel-audio.wav (music + sound effects).
// Needs puppeteer-core and ffmpeg-static installed in a folder passed as RENDER_DEPS,
// the local preview server running on :5181, and Google Chrome installed.
//   RENDER_DEPS=<folder with node_modules> node render.mjs
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const req = createRequire(join(process.env.RENDER_DEPS || here, 'package.json'));
const puppeteer = req('puppeteer-core');
const ffmpeg = req('ffmpeg-static');
const FPS = 30;
const URL = process.env.REEL_URL || 'http://127.0.0.1:5181/rennlli-reel/index.html?render';
const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--force-color-profile=srgb', '--hide-scrollbars'] });
const page = await browser.newPage();
await page.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
await page.goto(URL, { waitUntil: 'networkidle0' });
await page.waitForFunction('window.__ready === true');
const DUR = await page.evaluate('window.DUR');
const frames = Math.round(DUR * FPS);

const out = join(here, 'rennlli-reel.mp4');
const ff = spawn(ffmpeg, ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'png', '-i', '-',
  '-i', join(here, 'reel-audio.wav'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-crf', '17', '-preset', 'slow',
  '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out], { stdio: ['pipe', 'ignore', 'inherit'] });

for (let i = 0; i < frames; i++) {
  await page.evaluate(t => window.renderAt(t), i / FPS);
  const buf = await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1920 } });
  if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 90 === 0) console.log(`frame ${i}/${frames}`);
}
ff.stdin.end();
await new Promise(r => ff.on('close', r));
await browser.close();
console.log('written', out);

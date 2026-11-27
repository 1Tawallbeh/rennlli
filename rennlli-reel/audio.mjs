// Generates reel-audio.wav: original background music (D major, 96 BPM, warm plucks + soft drums)
// and sound effects timed to the motion in index.html. Pure synthesis, no samples.
//   node audio.mjs
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const SR = 48000, DUR = 35.6, N = Math.ceil(SR * DUR);
const mus = [new Float32Array(N), new Float32Array(N)];
const sfx = [new Float32Array(N), new Float32Array(N)];
let seed = 12345; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const noise = () => rnd() * 2 - 1;
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
function add(bus, t, buf, gain = 1, pan = 0) {
  const s0 = Math.round(t * SR), L = Math.cos((pan + 1) * Math.PI / 4) * gain, R = Math.sin((pan + 1) * Math.PI / 4) * gain;
  for (let i = 0; i < buf.length; i++) { const j = s0 + i; if (j < 0 || j >= N) continue; bus[0][j] += buf[i] * L; bus[1][j] += buf[i] * R; }
}
// state-variable filter (Chamberlin); cutoff may be a function of sample index
function svf(buf, mode, cut, q = .7) {
  let lo = 0, bp = 0; const out = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) {
    const fc = typeof cut === 'function' ? cut(i) : cut; const f = 2 * Math.sin(Math.PI * Math.min(fc, SR / 6) / SR);
    lo += f * bp; const hi = buf[i] - lo - q * bp; bp += f * hi;
    out[i] = mode === 'lp' ? lo : mode === 'hp' ? hi : bp;
  }
  return out;
}
const len = s => Math.round(s * SR);

/* ---------------- instruments ---------------- */
function pluck(m, dur = 1.6, bright = .5) {
  const f = mtof(m), P = Math.max(2, Math.round(SR / f)), d = new Float32Array(P), out = new Float32Array(len(dur));
  let prev = 0; for (let i = 0; i < P; i++) { prev = prev * (1 - bright) + noise() * bright; d[i] = prev; }
  let k = 0;
  for (let i = 0; i < out.length; i++) { const a = d[k], b = d[(k + 1) % P]; d[k] = (a + b) * .5 * .9965; out[i] = a; k = (k + 1) % P; }
  const fade = len(.05); for (let i = 0; i < fade; i++) out[out.length - 1 - i] *= i / fade;
  return out;
}
function bell(m, dur = 1.2, amp = 1) {
  const f = mtof(m), out = new Float32Array(len(dur));
  for (let i = 0; i < out.length; i++) { const t = i / SR, e = Math.exp(-t * 4.2) * Math.min(1, t * 400);
    out[i] = amp * e * (Math.sin(2 * Math.PI * f * t) + .28 * Math.exp(-t * 6) * Math.sin(2 * Math.PI * f * 2.76 * t) + .12 * Math.exp(-t * 9) * Math.sin(2 * Math.PI * f * 5.4 * t)); }
  return out;
}
function bass(m, dur = .55) {
  const f = mtof(m), out = new Float32Array(len(dur));
  for (let i = 0; i < out.length; i++) { const t = i / SR, e = Math.min(1, t * 200) * Math.exp(-t * 3.2) * Math.min(1, (dur - t) * 30);
    out[i] = e * (Math.sin(2 * Math.PI * f * t) + .25 * Math.sin(4 * Math.PI * f * t)); }
  return out;
}
function pad(ms, dur) {
  const out = new Float32Array(len(dur));
  for (const m of ms) for (const det of [-.07, .07]) { const f = mtof(m + det); let ph = rnd();
    for (let i = 0; i < out.length; i++) { ph += f / SR; ph -= Math.floor(ph); out[i] += (2 * Math.abs(2 * ph - 1) - 1) * .5; } }
  const lp = svf(out, 'lp', 1100);
  for (let i = 0; i < lp.length; i++) { const t = i / SR; lp[i] *= Math.min(1, t / .6) * Math.min(1, (dur - t) / .6) / ms.length; }
  return lp;
}
function kick() { const out = new Float32Array(len(.35)); let ph = 0;
  for (let i = 0; i < out.length; i++) { const t = i / SR, f = 45 + 85 * Math.exp(-t * 30); ph += f / SR; out[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 9); }
  return out; }
function snap() { const n = new Float32Array(len(.18)); for (let i = 0; i < n.length; i++) n[i] = noise() * Math.exp(-i / SR * 32);
  return svf(n, 'bp', 1800, .9); }
function shaker() { const n = new Float32Array(len(.07)); for (let i = 0; i < n.length; i++) { const t = i / SR; n[i] = noise() * Math.min(1, t * 300) * Math.exp(-t * 60); }
  return svf(n, 'hp', 6500); }

/* ---------------- music ---------------- */
const BEAT = 60 / 96, BAR = BEAT * 4;
const CH = [[50, 54, 57, 62, 66, 69], [47, 50, 54, 59, 62, 66], [43, 55, 59, 62, 67, 71], [45, 52, 57, 61, 64, 69]];
const BASS = [38, 35, 43, 45];
const ARP = [0, 2, 3, 4, 5, 4, 3, 2];
const MEL = [[78, null, 81, null, 83, 81, 78, null], [76, null, 74, null, 71, null, null, null], [74, null, 76, null, 78, null, 79, 78], [76, null, null, null, 73, null, 76, null]];
const bars = Math.ceil(DUR / BAR);
for (let b = 0; b < bars; b++) {
  const t0 = b * BAR, c = b % 4, last = t0 >= 32.4, brk = t0 >= 29.9 && !last;
  if (last) { add(mus, t0, pad([50, 57, 62, 66], DUR - t0 + .1), .5); [62, 66, 69, 74].forEach((m, i) => add(mus, t0 + i * .09, pluck(m, 2.6, .45), .32, i % 2 ? .3 : -.3)); continue; }
  add(mus, t0, pad(CH[c].slice(1, 5), BAR + .3), .32);
  for (let e = 0; e < 8; e++) add(mus, t0 + e * BEAT / 2 + (e % 2 ? .012 : 0), pluck(CH[c][ARP[e]] + 12, 1.4, .42), b === 0 ? .2 : .26, e % 2 ? .35 : -.35);
  if (b === 0) continue;
  for (let q = 0; q < 4; q++) {
    const tb = t0 + q * BEAT;
    if (q === 0 || q === 2) add(mus, tb, kick(), .75);
    if (!brk && (q === 1 || q === 3)) add(mus, tb, snap(), .32, .1);
    if (!brk) for (let s = 0; s < 4; s++) add(mus, tb + s * BEAT / 4, shaker(), s % 2 ? .07 : .12, .4);
  }
  add(mus, t0, bass(BASS[c], BEAT * 1.4), .55); add(mus, t0 + BEAT * 1.5, bass(BASS[c] + 12, BEAT * .45), .3); add(mus, t0 + BEAT * 2, bass(BASS[c], BEAT * 1.4), .5);
  if ((b >= 2 && b <= 5) || (b >= 8 && b <= 11)) MEL[c].forEach((m, e) => { if (m) add(mus, t0 + e * BEAT / 2, bell(m, 1.1), .13, -.1); });
}

/* ---------------- sound effects ---------------- */
function whoosh(dur = .7, f0 = 300, f1 = 2400) { const n = new Float32Array(len(dur)); for (let i = 0; i < n.length; i++) n[i] = noise();
  const o = svf(n, 'bp', i => f0 * Math.pow(f1 / f0, Math.sin(Math.PI / 2 * i / n.length)), .5);
  for (let i = 0; i < o.length; i++) { const k = i / o.length; o[i] *= Math.pow(Math.sin(Math.PI * k), 1.6); } return o; }
function pop(f0 = 900, f1 = 320) { const o = new Float32Array(len(.12)); let ph = 0;
  for (let i = 0; i < o.length; i++) { const t = i / SR; ph += (f1 + (f0 - f1) * Math.exp(-t * 45)) / SR; o[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 30); } return o; }
function key() { const o = new Float32Array(len(.04)); const f = 1800 + rnd() * 900;
  for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (noise() * .6 + Math.sin(2 * Math.PI * f * t) * .5) * Math.exp(-t * 160); } return svf(o, 'hp', 900); }
function tapS() { const o = new Float32Array(len(.09)); let ph = 0;
  for (let i = 0; i < o.length; i++) { const t = i / SR; ph += (500 + 900 * Math.exp(-t * 80)) / SR; o[i] = Math.sin(2 * Math.PI * ph) * Math.exp(-t * 45) + noise() * .2 * Math.exp(-t * 200); } return o; }
function tick(f = 1500) { const o = new Float32Array(len(.06)); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * f * t) * Math.exp(-t * 70); } return o; }
function thock() { const o = new Float32Array(len(.08)); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.sin(2 * Math.PI * 220 * t) * Math.exp(-t * 60) + noise() * .3 * Math.exp(-t * 250); } return o; }
function beep(f = 1760, d = .12) { const o = new Float32Array(len(d)); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = Math.tanh(2 * Math.sin(2 * Math.PI * f * t)) * .5 * Math.min(1, t * 400, (d - t) * 200); } return o; }
function hum(d = 1.4) { const o = new Float32Array(len(d)); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(2 * Math.PI * 140 * t) * .6 + Math.sin(2 * Math.PI * 283 * t) * .3) * (.6 + .4 * Math.sin(2 * Math.PI * 6 * t)) * Math.min(1, t * 8, (d - t) * 8); } return o; }
const chime = (t, ms, g = .35, gap = .09) => ms.forEach((m, i) => add(sfx, t + i * gap, bell(m, 1.4), g, i % 2 ? .2 : -.2));

const OFF = 3.6;
// transitions (wipes)
[2.2, 7.2, 9.0 + OFF, 13.9 + OFF, 21.3 + OFF, 25.7 + OFF, 28.4 + OFF].forEach(w => add(sfx, w - .05, whoosh(.95, 250, 3000), .55, 0));
// 1 intro: logo builds
add(sfx, .2, whoosh(.8, 400, 2000), .3, -.3); add(sfx, .62, pop(700, 260), .5); [1.25, 1.34, 1.43].forEach((t, i) => add(sfx, t, tick(2200 + i * 300), .3, .4)); chime(1.35, [74, 78], .22);
// 2 editor
add(sfx, 2.7, whoosh(.6, 200, 1200), .35);
const typ = [['فلان الفلاني', 3.6, 4.3], ['مدير تطوير الأعمال', 4.45, 5.25], ['استوديو المثال', 5.4, 6.0], ['+962 7 1234 5678', 6.15, 6.9]];
typ.forEach(([s, a, b]) => { const n = [...s].length; for (let i = 1; i <= n; i++) add(sfx, a + (b - a) * (i - .5) / n, key(), .22 + rnd() * .1, (rnd() - .5) * .3); });
add(sfx, 7.05, tapS(), .45);
// 2b card types
add(sfx, 7.9, pop(800, 300), .45, -.1); add(sfx, 8.9, pop(650, 240), .45, .2);
add(sfx, 9.0, whoosh(.45, 800, 3500), .35, -.2); add(sfx, 11.3, whoosh(.45, 800, 3500), .35, -.2);
[10.1, 10.7].forEach(t => add(sfx, t, tick(1700), .3, -.2)); [10.4, 11.1, 11.8].forEach(t => add(sfx, t, tick(1300), .3, .2));
// 3 wallet
add(sfx, 10.5 + OFF, tapS(), .45); add(sfx, 10.75 + OFF, whoosh(.6, 300, 1800), .4); add(sfx, 11.15 + OFF, pop(900, 400), .35); chime(11.3 + OFF, [81, 86], .25);
add(sfx, 12.5 + OFF, thock(), .6, .4); add(sfx, 12.85 + OFF, thock(), .6, .4); chime(13.0 + OFF, [86], .22);
// 4 exchange
add(sfx, 14.35 + OFF, whoosh(.7, 200, 1500), .4);
add(sfx, 15.2 + OFF, hum(1.4), .14, .3); add(sfx, 16.5 + OFF, beep(1760, .1), .3, .3); add(sfx, 16.62 + OFF, beep(2350, .12), .3, .3);
add(sfx, 16.8 + OFF, whoosh(.45, 400, 2500), .3, .3);
add(sfx, 17.5 + OFF, tapS(), .45, .3); chime(17.72 + OFF, [79, 83, 86], .28, .07);
add(sfx, 18.7 + OFF, tapS(), .45, .3); add(sfx, 18.85 + OFF, whoosh(1.1, 300, 2800), .45, 0);
chime(19.9 + OFF, [86, 81], .32, .12);
// 5 follow-up
add(sfx, 21.7 + OFF, whoosh(.5, 200, 1200), .3);
for (let i = 0; i < 5; i++) add(sfx, 21.95 + OFF + i * .12, pop(1000 + i * 60, 500), .18, -.2);
add(sfx, 23.25 + OFF, tapS(), .45, .1); add(sfx, 23.4 + OFF, tick(1200), .2);
add(sfx, 24.15 + OFF, tapS(), .45); chime(24.4 + OFF, [74, 78, 81], .26, .08);
// 6 language + dark mode
add(sfx, 26.95 + OFF, whoosh(.8, 2500, 200), .4); add(sfx, 27.1 + OFF, bass(38, .9), .35);
// 7 logo
chime(28.95 + OFF, [74, 78, 81, 86, 90], .3, .08); add(sfx, 28.9 + OFF, pop(600, 220), .45);

/* ---------------- mix ---------------- */
// reel-audio.wav = music + sfx; the music and sfx stems are also written so vo.py can duck the music under the voice-over
function wav(name, fn) {
  const out = new Int16Array(N * 2);
  for (let i = 0; i < N; i++) {
    const t = i / SR, fade = Math.min(1, t / .3, (DUR - t) / 1.2);
    for (let c = 0; c < 2; c++) out[i * 2 + c] = Math.round(Math.tanh(fn(c, i) * fade) * 32767 * .89);
  }
  const head = Buffer.alloc(44), data = Buffer.from(out.buffer);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVE', 8); head.write('fmt ', 12);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 4, 28); head.writeUInt16LE(4, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  writeFileSync(join(here, name), Buffer.concat([head, data]));
  console.log(name, 'written', DUR, 's');
}
wav('reel-audio.wav', (c, i) => mus[c][i] * .55 + sfx[c][i] * .9);
wav('reel-music.wav', (c, i) => mus[c][i] * .55);
wav('reel-sfx.wav', (c, i) => sfx[c][i] * .9);

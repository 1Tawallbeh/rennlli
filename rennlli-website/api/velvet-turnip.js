// /api/velvet-turnip: data behind the private admin page /velvet-turnip (the odd name keeps it out of sight).
// Signed in with TURNIP_USER + TURNIP_PASS (Vercel environment variables). Without them it stays shut.
//   POST ?a=login            { u, p } -> session cookie (12 hours, HttpOnly, only sent to this endpoint)
//   POST ?a=logout
//   GET  ?a=data             every interest signup, every published card (with counts) and every company request
//   GET  ?a=photo&id=<card>  a card's profile photo (also hidden ones)
//   POST ?a=send-welcome     the welcome email to signups who never got it (10 per call; the page repeats)
//                            { id } sends it to that one signup now, even if they had it before (a test or a resend)
//   POST ?a=send-activation  the "card activated" email to cards with an email that never got it (10 per call)
//   POST ?a=upload           { data: <png|jpeg data URL> } a picture for an email -> { url } (public, /api/mail-image)
//   POST ?a=preview          { compose, lang } the email as it will look -> { subject, html }
//   POST ?a=compose-send     { to, compose, lang, batch } the composed email to these people (10 per call; the page repeats).
//                            to: [{ t: 'i', id, card? }] a subscriber, [{ t: 'c', id }] a card owner, [{ t: 'e', email }] any address
//   POST ?a=delete           { interest: <id>, card: <id>, company: <id> } deletes a subscriber, a card and/or a company request for good
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { list } from '@vercel/blob';
import { readRecord, writeRecord, unsubUrl, toSheet, SITE, mailLang, idFor } from './_shared.js';
import { readJSON, readBin, saveCard, getCard, removePrefix, releaseSlug, releaseEmail, writeBin, randomHex, dataUrlBuffer } from './_store.js';
import { forgetSerial } from './_wallet-sync.js';
import { welcomeEmail, activationEmail, composeEmail, TEMPLATES, sendMail, mailReady } from './_email.js';

const COOKIE = 'vt';
const TTL = 12 * 3600;
const ALLOWED = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;
const sha = (s) => createHash('sha256').update(s).digest();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function creds() {
  const u = process.env.TURNIP_USER, p = process.env.TURNIP_PASS;
  return u && p && p.length >= 12 ? { u, p } : null;
}
// the signing key changes with the password, so changing the password signs everybody out
const key = (c) => sha(`${c.u}\n${c.p}\n${process.env.LINK_SECRET || ''}`);
const sign = (c, exp) => createHmac('sha256', key(c)).update(`vt.${exp}`).digest('hex');
const same = (a, b) => timingSafeEqual(sha(String(a)), sha(String(b)));

function session(req, c) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)vt=(\d+)\.([a-f0-9]{64})/);
  if (!m || +m[1] < Date.now() / 1000) return false;
  return same(m[2], sign(c, m[1]));
}
function setCookie(res, value, maxAge) {
  res.setHeader('Set-Cookie', `${COOKIE}=${value}; Path=/api/velvet-turnip; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`);
}
function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(req.body || '{}'); } catch { return {}; }
}

// failed sign-ins per address, per warm instance: slows guessing down
const fails = new Map();

async function paths(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor, limit: 1000 }); out.push(...r.blobs.map((b) => b.pathname)); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}
async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]); } }));
  return out;
}
const idOf = (p) => p.split('/').pop().replace(/\.json$/, '');

async function interestAll() {
  const ids = (await paths('interest/')).map(idOf).filter((id) => /^[a-f0-9]{32}$/.test(id));
  const recs = await pool(ids, 16, async (id) => { const r = await readRecord(id); return r && { id, ...r }; });
  return recs.filter(Boolean);
}

// requests from /companies (api/company.js)
async function companiesAll() {
  const ids = (await paths('companies/')).map(idOf).filter((id) => /^[a-f0-9]{32}$/.test(id));
  return (await pool(ids, 16, async (id) => { const r = await readJSON(`companies/${id}.json`); return r && { id, ...r }; })).filter(Boolean);
}

async function data() {
  const [interest, companies, cardPaths, exPaths, walletPaths] = await Promise.all([
    interestAll(), companiesAll(), paths('cards/'), paths('exchanges/'), paths('wallet/reg/'),
  ]);
  const count = (arr, at) => arr.reduce((m, p) => { const k = p.split('/')[at]; m[k] = (m[k] || 0) + 1; return m; }, {});
  const ex = count(exPaths, 1), wallet = count(walletPaths, 2);
  const cards = (await pool(cardPaths.map(idOf), 16, (id) => readJSON(`cards/${id}.json`))).filter(Boolean).map((c) => ({
    id: c.id, number: 'RN-' + c.id.slice(0, 4).toUpperCase(), slug: c.slug, url: `${SITE}/${c.slug}`,
    name: c.name, name2: c.name2, title: c.title, company: c.company, lang: c.lang, color: c.color || '',
    contacts: c.contacts || {}, hasPhoto: !!c.hasPhoto, showPhoto: c.showPhoto !== false,
    createdAt: c.createdAt, updatedAt: c.updatedAt, version: c.version || 1,
    activationEmailedAt: c.activationEmailedAt || null, exchanges: ex[c.id] || 0, walletDevices: wallet[c.id] || 0,
  }));
  return { interest, companies, cards, mail: { ready: mailReady(), unsub: !!process.env.UNSUB_SECRET, defaults: TEMPLATES, site: SITE } };
}

const BATCH = 10;
async function sendWelcomes(one) {
  if (!mailReady() || !process.env.UNSUB_SECRET) return { error: 'mail' };
  let todo;
  if (one) {
    const rec = /^[a-f0-9]{32}$/.test(String(one)) ? await readRecord(one) : null;
    if (!rec) return { error: 'missing' };
    todo = [{ id: one, ...rec }];
  } else {
    todo = (await interestAll()).filter((r) => r.status !== 'unsubscribed' && !r.emailedAt)
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
  }
  let sent = 0, failed = 0;
  for (const r of todo.slice(0, BATCH)) {
    const { id, ...rec } = r;
    const unsub = unsubUrl(id);
    const { subject, html, text, lang } = welcomeEmail({ name: rec.name, lang: mailLang(rec), unsubscribeUrl: unsub, site: SITE });
    let ok = false;
    try {
      ok = await sendMail({ to: rec.email, subject, html, text, lang, tag: 'interest_welcome', idempotencyKey: one ? `welcome-${id}-${Date.now()}` : `welcome-${id}` });
    } catch (e) { console.error('turnip: welcome failed', e && e.message); }
    if (ok) { rec.emailedAt = new Date().toISOString(); await writeRecord(id, rec); sent++; } else failed++;
    if (!one) await sleep(550); // Resend allows about 2 emails a second
  }
  return { sent, failed, left: Math.max(0, todo.length - sent - failed) };
}
async function sendActivations() {
  if (!mailReady()) return { error: 'mail' };
  const ids = (await paths('cards/')).map(idOf);
  const cards = (await pool(ids, 16, (id) => getCard(id))).filter((c) => c && !c.activationEmailedAt && c.contacts && c.contacts.email && c.contacts.email.value);
  let sent = 0, failed = 0;
  for (const c of cards.slice(0, BATCH)) {
    const { subject, html, text, lang } = activationEmail({ name: c.name, lang: mailLang(c), cardUrl: `${SITE}/${c.slug}` });
    let ok = false;
    try { ok = await sendMail({ to: c.contacts.email.value, subject, html, text, lang, tag: 'card_activated', idempotencyKey: `activated-${c.id}` }); }
    catch (e) { console.error('turnip: activation failed', e && e.message); }
    if (ok) { c.activationEmailedAt = new Date().toISOString(); await saveCard(c); sent++; } else failed++;
    await sleep(550);
  }
  return { sent, failed, left: Math.max(0, cards.length - sent - failed) };
}

// ---------- emails written in the admin page ----------
const clipT = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n);
function cleanCompose(c) {
  c = c || {};
  const two = (o, n) => ({ ar: clipT(o && o.ar, n), en: clipT(o && o.en, n) });
  const link = clipT(c.link, 500);
  const img = c.image && String(c.image.url || '');
  return {
    mode: Object.prototype.hasOwnProperty.call(TEMPLATES, c.mode) ? c.mode : 'custom',
    subject: two(c.subject, 200), body: two(c.body, 5000),
    link: /^https?:\/\/[^\s"<>]+$/i.test(link) ? link : '',
    image: img && img.startsWith(`${SITE}/api/mail-image?id=`) ? { url: img, w: +c.image.w || 600, h: +c.image.h || 600 } : null,
  };
}
async function upload(data) {
  const type = String(data || '').startsWith('data:image/png') ? 'image/png' : 'image/jpeg';
  const buf = dataUrlBuffer(data, type, 2.5 * 1024 * 1024);
  if (!buf) return null;
  const id = `${randomHex(12)}.${type === 'image/png' ? 'png' : 'jpg'}`;
  await writeBin(`mailimg/${id}`, buf, type);
  return `${SITE}/api/mail-image?id=${id}`;
}
const EMAIL_RE = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,}$/i;
const cardEmail = (card) => String((card && card.contacts && card.contacts.email && card.contacts.email.value) || '').trim();
// who one entry is: their address, name, phone language, subscriber record (for the unsubscribe link) and card (for its link)
async function resolveTo(r, fallbackLang) {
  const t = r && r.t;
  let rec = null, recId = null, card = null, email = '', name = '', lang = null;
  if (t === 'i' && /^[a-f0-9]{32}$/.test(String(r.id))) {
    recId = r.id; rec = await readRecord(recId);
    if (!rec) return null;
    email = rec.email;
    if (/^[a-f0-9]{32}$/.test(String(r.card || ''))) card = await getCard(r.card);
  } else if (t === 'c' && /^[a-f0-9]{32}$/.test(String(r.id))) {
    card = await getCard(r.id);
    email = cardEmail(card);
    if (!email) return null;
  } else if (t === 'e' && EMAIL_RE.test(String(r.email || '').trim())) {
    email = String(r.email).trim();
  } else return null;
  // anyone who also registered interest: use that record (and respect it if they unsubscribed)
  if (!rec) { recId = idFor(email); rec = await readRecord(recId); if (!rec) recId = null; }
  name = (card && card.name) || (rec && rec.name) || '';
  lang = rec ? mailLang(rec) : card ? mailLang(card) : (fallbackLang === 'en' ? 'en' : 'ar');
  return { email, name, lang, rec, recId, card };
}
async function composeSend(to, compose, fallbackLang, batch) {
  if (!mailReady() || !process.env.UNSUB_SECRET) return { error: 'mail' };
  const c = cleanCompose(compose);
  if (c.mode === 'custom' && !c.image && !c.body.ar && !c.body.en) return { error: 'empty' };
  const b = /^[a-z0-9]{6,32}$/.test(String(batch || '')) ? batch : randomHex(6);
  let sent = 0, failed = 0, skipped = 0;
  const seen = new Set();
  for (const r of (Array.isArray(to) ? to : []).slice(0, BATCH)) {
    const p = await resolveTo(r, fallbackLang);
    if (!p || seen.has(p.email.toLowerCase()) || (p.rec && p.rec.status === 'unsubscribed')) { skipped++; continue; }
    seen.add(p.email.toLowerCase());
    // the card email links to the person's own card unless another link was written
    const link = c.link || (p.card && p.card.slug && (c.mode === 'activated' || c.mode === 'custom') ? `${SITE}/${p.card.slug}` : '');
    const { subject, html, text, lang } = composeEmail({ ...c, link }, { name: p.name, lang: p.lang, unsubscribeUrl: p.recId ? unsubUrl(p.recId) : '', site: SITE });
    let ok = false;
    try {
      ok = await sendMail({ to: p.email, subject, html, text, lang, tag: `admin_${c.mode}`, idempotencyKey: `compose-${b}-${idFor(p.email).slice(0, 16)}` });
    } catch (e) { console.error('turnip: compose send failed', e && e.message); }
    if (ok) {
      const now = new Date().toISOString();
      if (p.rec) {
        p.rec.lastEmail = { at: now, subject, mode: c.mode };
        if (c.mode === 'welcome' && !p.rec.emailedAt) p.rec.emailedAt = now;
        if ((c.mode === 'gift' || c.mode === 'hello') && !p.rec.giftAt) p.rec.giftAt = now;
        await writeRecord(p.recId, p.rec);
      }
      if (p.card && c.mode === 'activated' && !p.card.activationEmailedAt) { p.card.activationEmailedAt = now; await saveCard(p.card); }
      sent++;
    } else failed++;
    await sleep(550);
  }
  return { sent, failed, skipped };
}

// for good: the signup (and its Google Sheet row), and/or the card with its page, photo, shared contacts and Wallet registrations
async function remove({ interest, card, company }) {
  const done = { interest: false, card: false, company: false };
  if (/^[a-f0-9]{32}$/.test(String(company || '')) && await readJSON(`companies/${company}.json`)) {
    await removePrefix(`companies/${company}.json`);
    done.company = true;
  }
  if (/^[a-f0-9]{32}$/.test(String(interest || ''))) {
    const rec = await readRecord(interest);
    if (rec) {
      await removePrefix(`interest/${interest}.json`);
      // a sheet script without delete support just marks the row unsubscribed
      try { await toSheet({ ...rec, action: 'delete', status: 'unsubscribed' }); } catch (e) { console.error('turnip: sheet delete failed', e && e.message); }
      done.interest = true;
    }
  }
  const c = /^[a-f0-9]{32}$/.test(String(card || '')) ? await getCard(card) : null;
  if (c) {
    await removePrefix(`photos/${c.id}/`);
    await removePrefix(`exchanges/${c.id}/`);
    await releaseSlug(c.slug, c.id);
    await releaseEmail(String((c.contacts && c.contacts.email && c.contacts.email.value) || ''), c.id);
    try { await forgetSerial(c.id); } catch (e) { console.error('turnip: wallet cleanup failed', e && e.message); }
    await removePrefix(`cards/${c.id}.json`);
    done.card = true;
  }
  return done;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const a = String((req.query && req.query.a) || '');
  const c = creds();
  if (!c) return res.status(503).json({ ok: false, error: 'setup' });
  if (req.method === 'POST') {
    const o = req.headers.origin;
    if (o) { try { if (!ALLOWED.test(new URL(o).host)) return res.status(403).json({ ok: false }); } catch { return res.status(403).json({ ok: false }); } }
  }

  if (a === 'login' && req.method === 'POST') {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'local';
    const f = fails.get(ip) || { n: 0, t: 0 };
    if (f.n >= 5 && Date.now() - f.t < 15 * 60 * 1000) return res.status(429).json({ ok: false, error: 'wait' });
    const b = body(req);
    const ok = same(b.u || '', c.u) & same(b.p || '', c.p); // both compared, always
    if (!ok) {
      fails.set(ip, { n: f.n + 1, t: Date.now() }); if (fails.size > 5000) fails.clear();
      await sleep(700);
      return res.status(401).json({ ok: false, error: 'creds' });
    }
    fails.delete(ip);
    const exp = Math.floor(Date.now() / 1000) + TTL;
    setCookie(res, `${exp}.${sign(c, exp)}`, TTL);
    return res.status(200).json({ ok: true });
  }
  if (a === 'logout' && req.method === 'POST') { setCookie(res, '', 0); return res.status(200).json({ ok: true }); }

  if (!session(req, c)) return res.status(401).json({ ok: false, error: 'auth' });

  if (a === 'data' && req.method === 'GET') return res.status(200).json({ ok: true, ...(await data()) });
  if (a === 'photo' && req.method === 'GET') {
    const id = String(req.query.id || '');
    const buf = /^[a-f0-9]{32}$/.test(id) ? await readBin(`photos/${id}/profile.jpg`) : null;
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    return res.status(200).send(buf);
  }
  if (a === 'send-welcome' && req.method === 'POST') { const r = await sendWelcomes(body(req).id); return res.status(r.error === 'missing' ? 404 : r.error ? 503 : 200).json({ ok: !r.error, ...r }); }
  if (a === 'send-activation' && req.method === 'POST') { const r = await sendActivations(); return res.status(r.error ? 503 : 200).json({ ok: !r.error, ...r }); }
  if (a === 'upload' && req.method === 'POST') {
    const url = await upload(body(req).data);
    return res.status(url ? 200 : 400).json({ ok: !!url, url });
  }
  if (a === 'preview' && req.method === 'POST') {
    const b = body(req);
    const r = composeEmail(cleanCompose(b.compose), { name: b.name, lang: b.lang, unsubscribeUrl: `${SITE}/api/unsubscribe?e=preview`, site: SITE });
    return res.status(200).json({ ok: true, subject: r.subject, html: r.html });
  }
  if (a === 'compose-send' && req.method === 'POST') {
    const b = body(req);
    const r = await composeSend(b.to, b.compose, b.lang, b.batch);
    return res.status(r.error ? (r.error === 'mail' ? 503 : 400) : 200).json({ ok: !r.error, ...r });
  }
  if (a === 'delete' && req.method === 'POST') {
    const b = body(req);
    const done = await remove({ interest: b.interest, card: b.card, company: b.company });
    const any = done.interest || done.card || done.company;
    return res.status(any ? 200 : 404).json({ ok: any, ...done });
  }
  return res.status(404).json({ ok: false });
}

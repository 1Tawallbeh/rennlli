// Rennlli card store (published digital cards). Private Vercel Blob storage:
//   cards/<id>.json          the card (one Rennlli identity: web profile, vCard, QR and Wallet pass all read it)
//   slugs/<slug>.json        slug -> card id
//   photos/<id>/<name>       profile photo (profile.jpg for the web, thumb@2x.png / thumb@3x.png for Wallet)
//   wallet/reg/<serial>/<device>.json, wallet/dev/<device>/<serial>.json   Apple Wallet registrations
// Files in /api that start with "_" are not deployed as endpoints.
import { get, put, del, list } from '@vercel/blob';
import { randomBytes, createHash, timingSafeEqual, createHmac } from 'node:crypto';

export const SITE = process.env.SITE_URL || 'https://rennlli.com';
export const sha256 = (s) => createHash('sha256').update(s).digest('hex');
export const randomHex = (bytes = 16) => randomBytes(bytes).toString('hex');

// ---------- blob helpers ----------
export async function readJSON(path) {
  try {
    const r = await get(path, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch { return null; }
}
export async function writeJSON(path, obj, { overwrite = true } = {}) {
  await put(path, JSON.stringify(obj), { access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: overwrite });
}
export async function readBin(path) {
  try {
    const r = await get(path, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    return Buffer.from(await new Response(r.stream).arrayBuffer());
  } catch { return null; }
}
export async function writeBin(path, buf, contentType) {
  await put(path, buf, { access: 'private', contentType, addRandomSuffix: false, allowOverwrite: true });
}
export async function removePrefix(prefix) {
  let cursor;
  do {
    const r = await list({ prefix, cursor });
    if (r.blobs.length) await del(r.blobs.map((b) => b.url));
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
}
export async function listPaths(prefix) {
  const out = []; let cursor;
  do { const r = await list({ prefix, cursor }); out.push(...r.blobs.map((b) => b.pathname)); cursor = r.hasMore ? r.cursor : undefined; } while (cursor);
  return out;
}

// ---------- cards ----------
export const getCard = (id) => (/^[a-f0-9]{32}$/.test(id) ? readJSON(`cards/${id}.json`) : null);
export const saveCard = (c) => writeJSON(`cards/${c.id}.json`, c);

export const RESERVED = new Set(['api', 'assets', 'wallet', 'en', 'ar', 'edit', 'admin', 'login', 'signup', 'publish', 'sheet', 'index',
  'about', 'help', 'support', 'privacy', 'terms', 'rennlli', 'www', 'mail', 'app', 'card', 'cards', 'pass', 'passes', 'v1', 'try', 'classic', 'start', 'interest', 'companies', 'velvet-turnip']);
export function cleanSlug(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9-]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 30);
}
export function validSlug(s) { return /^[a-z0-9][a-z0-9-]{1,29}$/.test(s) && !RESERVED.has(s); }
// slug -> id remembered by a warm function instance, so a repeat visit reads one blob instead of two in a row.
// Always checked against the card itself: a renamed or deleted card falls through to a fresh slug read.
const slugIds = new Map();
export function slugIdHint(slug) { return slugIds.get(slug) || null; }
export async function cardBySlug(slug) {
  if (!validSlug(slug)) return null;
  const hint = slugIds.get(slug);
  if (hint) {
    const c = await getCard(hint);
    if (c && c.slug === slug) return c;
    slugIds.delete(slug);
  }
  const s = await readJSON(`slugs/${slug}.json`);
  const c = s ? await getCard(s.id) : null;
  if (c && c.slug === slug) { if (slugIds.size > 2000) slugIds.clear(); slugIds.set(slug, c.id); }
  return c;
}
// claim a slug for a card; false if another card has it
export async function claimSlug(slug, id) {
  const cur = await readJSON(`slugs/${slug}.json`);
  if (cur && cur.id !== id) return false;
  if (!cur) {
    try { await writeJSON(`slugs/${slug}.json`, { id }, { overwrite: false }); }
    catch { const again = await readJSON(`slugs/${slug}.json`); return !!(again && again.id === id); }
  }
  return true;
}
export async function releaseSlug(slug, id) {
  const cur = await readJSON(`slugs/${slug}.json`);
  if (cur && cur.id === id) await removePrefix(`slugs/${slug}.json`);
}
export async function freeSlug(base, id) {
  const b = validSlug(base) ? base : (validSlug(base + '-card') ? base + '-card' : 'card-' + randomHex(3));
  for (let i = 0; i < 20; i++) {
    const s = i === 0 ? b : `${b.slice(0, 26)}-${i + 1}`;
    if (await claimSlug(s, id)) return s;
  }
  const s = `card-${randomHex(4)}`; await claimSlug(s, id); return s;
}

// ---------- one card per email: emails/<key>.json = { id } ----------
export const emailKey = (email) => createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex').slice(0, 32);
const cardEmailOf = (c) => String((c && c.contacts && c.contacts.email && c.contacts.email.value) || '').trim().toLowerCase();
// cards made before this index existed are added to it once, on first use
async function buildEmailIndex() {
  if (await readJSON('emails/_built.json')) return;
  for (const p of await listPaths('cards/')) {
    const c = await readJSON(p);
    const e = cardEmailOf(c);
    if (c && e && !(await readJSON(`emails/${emailKey(e)}.json`))) await writeJSON(`emails/${emailKey(e)}.json`, { id: c.id });
  }
  await writeJSON('emails/_built.json', { at: new Date().toISOString() });
}
// the id of the card that uses this email, or null (an index entry whose card is gone or changed email is ignored)
export async function emailOwner(email) {
  const e = String(email || '').trim().toLowerCase(); if (!e) return null;
  await buildEmailIndex();
  const cur = await readJSON(`emails/${emailKey(e)}.json`);
  if (!cur) return null;
  const c = await getCard(cur.id);
  return c && cardEmailOf(c) === e ? c.id : null;
}
export async function claimEmail(email, id) {
  const e = String(email || '').trim().toLowerCase(), path = `emails/${emailKey(e)}.json`;
  const owner = await emailOwner(e);
  if (owner && owner !== id) return false;
  await writeJSON(path, { id });
  return true;
}
export async function releaseEmail(email, id) {
  const e = String(email || '').trim().toLowerCase(); if (!e) return;
  const path = `emails/${emailKey(e)}.json`, cur = await readJSON(path);
  if (cur && cur.id === id) await removePrefix(path);
}
export const slugFree = async (slug, id) => { const cur = await readJSON(`slugs/${slug}.json`); return !cur || cur.id === id; };

// ---------- owner keys: "<id>.<secret>"; only the hash of the secret is stored ----------
export function newOwnerKey(id) { const secret = randomHex(24); return { key: `${id}.${secret}`, hash: sha256(secret) }; }
export async function cardForOwner(req) {
  const h = String(req.headers.authorization || '');
  const m = h.match(/^Bearer ([a-f0-9]{32})\.([a-f0-9]{48})$/);
  if (!m) return null;
  const card = await getCard(m[1]);
  if (!card) return null;
  // the key made when the card was published, or one made later from an emailed edit link (card.ownerKeyHashes)
  const a = Buffer.from(sha256(m[2]));
  const ok = [card.ownerKeyHash, ...(card.ownerKeyHashes || [])].some((h) => { const b = Buffer.from(h || ''); return a.length === b.length && timingSafeEqual(a, b); });
  return ok ? card : null;
}

// ---------- short-lived signed links (pass download) ----------
function linkKey() { const s = process.env.LINK_SECRET; return s && s.length >= 32 ? s : null; }
export function signLink(id, ttlSec = 300) {
  const k = linkKey(); if (!k) return null;
  const exp = Math.floor(Date.now() / 1000) + ttlSec;
  const sig = createHmac('sha256', k).update(`${id}.${exp}`).digest('hex').slice(0, 40);
  return { exp, sig };
}
export function checkLink(id, exp, sig) {
  const k = linkKey(); if (!k || !/^\d+$/.test(String(exp)) || +exp < Date.now() / 1000) return false;
  const want = createHmac('sha256', k).update(`${id}.${exp}`).digest('hex').slice(0, 40);
  return typeof sig === 'string' && sig.length === want.length && timingSafeEqual(Buffer.from(sig), Buffer.from(want));
}

// ---------- validation ----------
const clip = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const PHONE = /^\+?[\d\s()-]{6,24}$/;
export const COLORS = new Set(['', 'sand', 'ink']);

// apply visitor input onto a card; returns an error code or null
export function applyInput(card, b) {
  const name = clip(b.name, 40); if (name.length < 2) return 'name';
  const c = b.contacts || {};
  const val = (k) => clip(c[k] && c[k].value, k === 'email' ? 254 : 120);
  const pub = (k) => !!(c[k] && c[k].public);
  const phone = val('phone'), email = val('email').toLowerCase(), website = val('website'), linkedin = val('linkedin');
  if (phone && !PHONE.test(phone)) return 'phone';
  if (email && !EMAIL.test(email)) return 'email';
  if (website && !/^(https?:\/\/)?[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(website)) return 'website';
  if (linkedin && !/^(https?:\/\/)?((www\.)?linkedin\.com\/)?(in|company)\/[\w%.-]{2,100}\/?$/i.test(linkedin)) return 'linkedin';
  Object.assign(card, {
    name, name2: clip(b.name2, 40), title: clip(b.title, 48), company: clip(b.company, 40),
    color: COLORS.has(b.color) ? b.color : '', lang: b.lang === 'en' ? 'en' : 'ar',
    contacts: {
      phone: { value: phone, public: pub('phone') }, email: { value: email, public: pub('email') },
      website: { value: website, public: pub('website') }, linkedin: { value: linkedin, public: pub('linkedin') },
    },
    showPhoto: b.showPhoto !== false,
  });
  return null;
}

// a visitor sharing their details back with a card owner (from the owner's public page)
export function exchangeInput(b) {
  const name = clip(b.name, 60), phone = clip(b.phone, 24), email = clip(b.email, 254).toLowerCase();
  const title = clip(b.title, 60), company = clip(b.company, 60), note = clip(b.note, 280);
  if (name.length < 2) return { err: 'name' };
  if (!phone && !email) return { err: 'contact' };
  if (phone && !PHONE.test(phone)) return { err: 'phone' };
  if (email && !EMAIL.test(email)) return { err: 'email' };
  return { x: { name, phone, email, title, company, note } };
}

// what anyone may see: the profile page, the vCard, the QR and the Wallet pass all use only this
export function publicView(card) {
  const c = card.contacts || {}, out = {};
  for (const k of ['phone', 'email', 'website', 'linkedin']) if (c[k] && c[k].public && c[k].value) out[k] = c[k].value;
  return {
    slug: card.slug, url: `${SITE}/${card.slug}`, name: card.name, name2: card.name2, title: card.title, company: card.company,
    color: card.color || '', lang: card.lang, contacts: out, photo: !!(card.hasPhoto && card.showPhoto), number: 'RN-' + card.id.slice(0, 4).toUpperCase(),
    updatedAt: card.updatedAt,
  };
}
// what the owner gets back (everything except secrets)
export function ownerView(card) {
  const { ownerKeyHash, ownerKeyHashes, passAuthToken, ...rest } = card;
  return { ...rest, url: `${SITE}/${card.slug}` };
}

export const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export function dataUrlBuffer(s, type, maxBytes) {
  const m = String(s || '').match(/^data:([a-z/+]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!m || m[1] !== type) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length || buf.length > maxBytes) return null;
  if (type === 'image/png' && !buf.subarray(0, 8).equals(PNG_SIG)) return null;
  if (type === 'image/jpeg' && !(buf[0] === 0xff && buf[1] === 0xd8)) return null;
  return buf;
}

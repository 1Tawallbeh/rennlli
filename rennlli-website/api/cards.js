// /api/cards — publish and manage a Rennlli digital card (one identity: web page, vCard, QR, Wallet pass).
//   POST   /api/cards                     publish a new card -> returns the private owner key (shown once)
//   GET    /api/cards                     owner: read own card            (Authorization: Bearer <owner key>)
//   PUT    /api/cards                     owner: update own card; installed Wallet passes are told to refresh
//   DELETE /api/cards                     owner: delete card, page, photo and Wallet registrations
//   POST   /api/cards?action=pass-link    owner: short-lived link to download the signed .pkpass
//   GET    /api/cards?action=status       public: { wallet: true|false } (false = Apple credentials not set up yet)
import {
  SITE, randomHex, newOwnerKey, cardForOwner, saveCard, getCard, applyInput, ownerView, publicView, cleanSlug, validSlug,
  claimSlug, releaseSlug, freeSlug, writeBin, removePrefix, dataUrlBuffer, signLink,
} from './_store.js';
import { isConfigured, passJson } from './_pass.js';
import { pushPassUpdate, forgetSerial } from './_wallet-sync.js';

const ALLOWED = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;
const ERR = { name: 400, phone: 400, email: 400, website: 400, linkedin: 400, slug: 409, photo: 400 };

function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}
function originOk(req) {
  const o = req.headers.origin; if (!o) return true;
  try { return ALLOWED.test(new URL(o).host); } catch { return false; }
}

// photo arrives already resized in the browser: a JPEG for the web page, two square PNGs for Wallet
async function savePhoto(card, photo) {
  if (photo === undefined) return null;
  if (photo === null) { await removePrefix(`photos/${card.id}/`); card.hasPhoto = false; return null; }
  const jpg = dataUrlBuffer(photo.profile, 'image/jpeg', 400 * 1024);
  const t2 = dataUrlBuffer(photo.thumb2, 'image/png', 200 * 1024);
  const t3 = dataUrlBuffer(photo.thumb3, 'image/png', 300 * 1024);
  if (!jpg || !t2 || !t3) return 'photo';
  await writeBin(`photos/${card.id}/profile.jpg`, jpg, 'image/jpeg');
  await writeBin(`photos/${card.id}/thumb@2x.png`, t2, 'image/png');
  await writeBin(`photos/${card.id}/thumb@3x.png`, t3, 'image/png');
  card.hasPhoto = true;
  return null;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const action = String((req.query && req.query.action) || '');
  if (!originOk(req)) return res.status(403).json({ ok: false, error: 'origin' });

  if (action === 'status' && req.method === 'GET') return res.status(200).json({ ok: true, wallet: isConfigured() });

  // ---------- publish ----------
  if (req.method === 'POST' && !action) {
    const b = body(req);
    if (String(b.company_site || '').trim()) return res.status(200).json({ ok: true }); // honeypot
    const id = randomHex(16), now = new Date().toISOString();
    const owner = newOwnerKey(id);
    const card = { id, ownerKeyHash: owner.hash, passAuthToken: randomHex(24), createdAt: now, updatedAt: now, version: 1, hasPhoto: false };
    const err = applyInput(card, b);
    if (err) return res.status(ERR[err] || 400).json({ ok: false, error: err });
    const wanted = cleanSlug(b.slug) || cleanSlug(b.name2) || cleanSlug(b.name);
    card.slug = await freeSlug(wanted, id);
    const perr = await savePhoto(card, b.photo || undefined);
    if (perr) { await releaseSlug(card.slug, id); return res.status(400).json({ ok: false, error: perr }); }
    await saveCard(card);
    return res.status(201).json({ ok: true, card: ownerView(card), ownerKey: owner.key, editUrl: `${SITE}/#edit=${owner.key}` });
  }

  // everything below is owner-only
  const card = await cardForOwner(req);
  if (!card) return res.status(401).json({ ok: false, error: 'owner' });

  if (req.method === 'GET' && !action) return res.status(200).json({ ok: true, card: ownerView(card), wallet: isConfigured() });

  if (req.method === 'PUT' && !action) {
    const b = body(req);
    const err = applyInput(card, b);
    if (err) return res.status(ERR[err] || 400).json({ ok: false, error: err });
    if (b.slug !== undefined) {
      const s = cleanSlug(b.slug);
      if (s !== card.slug) {
        if (!validSlug(s) || !(await claimSlug(s, card.id))) return res.status(409).json({ ok: false, error: 'slug' });
        await releaseSlug(card.slug, card.id); card.slug = s;
      }
    }
    const perr = await savePhoto(card, b.photo);
    if (perr) return res.status(400).json({ ok: false, error: perr });
    card.updatedAt = new Date().toISOString(); card.version = (card.version || 1) + 1;
    await saveCard(card);
    let pushed = 0;
    try { pushed = await pushPassUpdate(card.id); } catch (e) { console.error('cards: wallet push failed', e && e.message); }
    return res.status(200).json({ ok: true, card: ownerView(card), walletDevicesNotified: pushed });
  }

  if (req.method === 'DELETE' && !action) {
    await removePrefix(`photos/${card.id}/`);
    await releaseSlug(card.slug, card.id);
    await forgetSerial(card.id);
    await removePrefix(`cards/${card.id}.json`);
    return res.status(200).json({ ok: true });
  }

  if (req.method === 'POST' && action === 'pass-link') {
    if (!isConfigured()) {
      // no Apple credentials yet: say so, and return what the pass will contain (not a pass file)
      return res.status(503).json({ ok: false, status: 'setup_pending', preview: passJson(card, null), card: publicView(card) });
    }
    const l = signLink(card.id, 300);
    if (!l) return res.status(503).json({ ok: false, status: 'setup_pending' });
    return res.status(200).json({ ok: true, url: `/api/pass?id=${card.id}&exp=${l.exp}&sig=${l.sig}` });
  }
  return res.status(405).json({ ok: false, error: 'method' });
}

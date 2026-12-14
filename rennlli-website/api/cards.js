// /api/cards — publish and manage a Rennlli digital card (one identity: web page, vCard, QR, Wallet pass).
//   POST   /api/cards                     publish a new card -> returns the private owner key (shown once)
//   GET    /api/cards                     owner: read own card            (Authorization: Bearer <owner key>)
//   PUT    /api/cards                     owner: update own card; installed Wallet passes are told to refresh
//   DELETE /api/cards                     owner: delete card, page, photo and Wallet registrations
//   POST   /api/cards?action=pass-link    owner: short-lived link to download the signed .pkpass
//   GET    /api/cards?action=status       public: { wallet: true|false } (false = Apple credentials not set up yet)
//   POST   /api/cards?action=exchange     public: a visitor shares their details back with a card owner { slug, name, phone, email, ... }
//   GET    /api/cards?action=exchanges    owner: the details people shared back (newest first)
//   GET    /api/cards?action=photo        owner: their own photo (also when it is hidden from the public page)
//   POST   /api/cards?action=edit-link    public: { slug } emails the card's owner a link to edit it (valid 1 hour)
//   POST   /api/cards?action=claim        public: { token } from that link -> a new owner key for this device
import {
  SITE, randomHex, newOwnerKey, cardForOwner, saveCard, getCard, applyInput, ownerView, publicView, cleanSlug, validSlug,
  claimSlug, releaseSlug, freeSlug, writeBin, removePrefix, dataUrlBuffer, signLink, checkLink,
  cardBySlug, exchangeInput, writeJSON, readJSON, listPaths, readBin,
} from './_store.js';
import { isConfigured, passJson } from './_pass.js';
import { pushPassUpdate, forgetSerial } from './_wallet-sync.js';
import { activationEmail, composeEmail, sendMail, mailReady } from './_email.js';
import { phoneLang, mailLang } from './_shared.js';

const ALLOWED = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;
const ERR = { name: 400, phone: 400, email: 400, website: 400, linkedin: 400, slug: 409, photo: 400, contact: 400 };
const MAX_EXCHANGES = 500;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ve = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');

function exchangeVcf(x) {
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${ve(x.name)};;;;`, `FN:${ve(x.name)}`];
  if (x.company) L.push(`ORG:${ve(x.company)}`);
  if (x.title) L.push(`TITLE:${ve(x.title)}`);
  if (x.phone) L.push(`TEL;TYPE=CELL:${x.phone.replace(/[^\d+]/g, '')}`);
  if (x.email) L.push(`EMAIL;TYPE=INTERNET:${x.email}`);
  if (x.note) L.push(`NOTE:${ve(x.note)}`);
  L.push('END:VCARD');
  return L.join('\r\n');
}

// tell the owner by email when Resend is set up and the card has an email (public or not)
async function mailOwner(card, x, id) {
  const to = card.contacts && card.contacts.email && card.contacts.email.value;
  if (!mailReady() || !to) return false;
  const role = [x.title, x.company].filter(Boolean).join(' · ');
  const rows = [['الهاتف · Phone', x.phone], ['الإيميل · Email', x.email], ['الوظيفة · Role', role], ['ملاحظة · Note', x.note]].filter((r) => r[1]);
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;background:#F7F2EB;color:#2F2629;padding:24px;border-radius:12px;max-width:520px">
<p style="margin:0 0 4px;font-size:20px;font-weight:700">${esc(x.name)} بادلك معلوماته</p>
<p dir="ltr" style="margin:0 0 16px;color:#5E4E43;text-align:right">${esc(x.name)} shared their details with you on Rennlli</p>
<table style="border-collapse:collapse;width:100%">${rows.map(([l, v]) => `<tr><td style="padding:6px 0;color:#735E4E;font-size:13px">${l}</td><td dir="ltr" style="padding:6px 0;text-align:right;font-weight:600">${esc(v)}</td></tr>`).join('')}</table>
<p style="margin:16px 0 0;font-size:13px;color:#735E4E">جهة الاتصال مرفقة، افتحها عشان تحفظها · The contact is attached; open it to save.</p></div>`;
  const text = [`${x.name} shared their details with you on Rennlli`, ...rows.map(([l, v]) => `${l}: ${v}`)].join('\n');
  try {
    return await sendMail({
      to, subject: `${x.name} بادلك معلوماته · shared their details with you`, html, text, tag: 'card_exchange', idempotencyKey: `exchange-${id}`,
      attachments: [{ filename: 'contact.vcf', content: Buffer.from(exchangeVcf(x)).toString('base64') }], replyTo: x.email || undefined,
    });
  } catch (e) { console.error('exchange: email failed', e && e.message); return false; }
}

// "thanks for activating your card": once per card, as soon as it is published with an email (or the email is added later)
async function mailActivated(card) {
  const to = card.contacts && card.contacts.email && card.contacts.email.value;
  if (card.activationEmailedAt || !to || !mailReady()) return false;
  const { subject, html, text, lang } = activationEmail({ name: card.name, lang: mailLang(card), cardUrl: `${SITE}/${card.slug}` });
  let ok = false;
  try { ok = await sendMail({ to, subject, html, text, lang, tag: 'card_activated', idempotencyKey: `activated-${card.id}` }); }
  catch (e) { console.error('cards: activation email failed', e && e.message); }
  if (ok) {
    card.activationEmailedAt = new Date().toISOString();
    try { await saveCard(card); } catch (e) { console.error('cards: could not mark activation email', e && e.message); }
  }
  return ok;
}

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
  // square PNGs of a detailed photo can be large; these limits keep the whole request well under Vercel's 4.5 MB
  const t2 = dataUrlBuffer(photo.thumb2, 'image/png', 450 * 1024);
  const t3 = dataUrlBuffer(photo.thumb3, 'image/png', 900 * 1024);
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

  // ---------- a visitor shares their details back (public) ----------
  if (action === 'exchange' && req.method === 'POST') {
    const b = body(req);
    if (String(b.company_site || '').trim()) return res.status(200).json({ ok: true }); // honeypot
    const target = await cardBySlug(String(b.slug || '').toLowerCase());
    if (!target) return res.status(404).json({ ok: false, error: 'card' });
    const { err, x } = exchangeInput(b);
    if (err) return res.status(400).json({ ok: false, error: err });
    const prefix = `exchanges/${target.id}/`;
    if ((await listPaths(prefix)).length >= MAX_EXCHANGES) return res.status(429).json({ ok: false, error: 'full' });
    const at = new Date().toISOString(), id = `${at.replace(/[^0-9]/g, '').slice(0, 14)}-${randomHex(4)}`;
    await writeJSON(`${prefix}${id}.json`, { id, at, ...x });
    const emailed = await mailOwner(target, x, id);
    return res.status(201).json({ ok: true, emailed });
  }

  // ---------- edit from another phone: the edit link goes to the card's own email ----------
  if (action === 'edit-link' && req.method === 'POST') {
    const card = await cardBySlug(String(body(req).slug || '').toLowerCase());
    if (!card) return res.status(404).json({ ok: false, error: 'card' });
    const to = card.contacts && card.contacts.email && card.contacts.email.value;
    if (!mailReady()) return res.status(503).json({ ok: false, error: 'mail' });
    if (!to) return res.status(200).json({ ok: false, error: 'noemail' });
    const masked = to.replace(/^(.)(.*)(@.*)$/, (m, a, b, c) => a + '•'.repeat(Math.min(6, Math.max(2, b.length))) + c);
    // at most one email every 2 minutes per card (anyone can press the button)
    if (card.editLinkAt && Date.now() - Date.parse(card.editLinkAt) < 120000) return res.status(200).json({ ok: true, masked, again: true });
    const s = signLink(`edit.${card.id}`, 3600);
    if (!s) return res.status(503).json({ ok: false, error: 'setup' });
    const link = `${SITE}/#edit-token=${card.id}.${s.exp}.${s.sig}`;
    const T = {
      subject: { ar: 'رابط تعديل بطاقتك على رنلّي', en: 'Edit your Rennlli card' },
      body: {
        ar: `مرحبا {name}،\n\nطلبت تعدّل بطاقتك rennlli.com/${card.slug}. اكبس هون وبتفتحلك جاهزة للتعديل:\n{link}\n\nالرابط شغّال لمدة ساعة. إذا ما طلبته إنت، تجاهل هالإيميل وما رح يتغيّر إشي.\n\nتحياتي،\nمحمد طوالبه\nمؤسس رنلّي`,
        en: `Hi {name},\n\nYou asked to edit your card rennlli.com/${card.slug}. Tap here and it opens ready to edit:\n{link}\n\nThe link works for one hour. If you didn't ask for it, ignore this email and nothing changes.\n\nBest,\nMohammad Tawallbeh\nFounder, Rennlli`,
      },
    };
    const m = composeEmail({ mode: 'custom', ...T, link }, { name: card.name, lang: mailLang(card), link, site: SITE });
    let sent = false;
    try { sent = await sendMail({ to, subject: m.subject, html: m.html, text: m.text, lang: m.lang, tag: 'card_edit_link', idempotencyKey: `edit-${card.id}-${s.exp}` }); }
    catch (e) { console.error('cards: edit link email failed', e && e.message); }
    if (!sent) return res.status(502).json({ ok: false, error: 'mail' });
    card.editLinkAt = new Date().toISOString();
    await saveCard(card);
    return res.status(200).json({ ok: true, masked });
  }
  if (action === 'claim' && req.method === 'POST') {
    const m = String(body(req).token || '').match(/^([a-f0-9]{32})\.(\d+)\.([a-f0-9]{40})$/);
    if (!m || !checkLink(`edit.${m[1]}`, m[2], m[3])) return res.status(401).json({ ok: false, error: 'token' });
    const card = await getCard(m[1]);
    if (!card) return res.status(404).json({ ok: false, error: 'card' });
    const owner = newOwnerKey(card.id);
    card.ownerKeyHashes = [...(card.ownerKeyHashes || []), owner.hash].slice(-5); // up to 5 extra phones
    await saveCard(card);
    return res.status(200).json({ ok: true, ownerKey: owner.key });
  }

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
    card.deviceLang = phoneLang(req);
    const perr = await savePhoto(card, b.photo || undefined);
    if (perr) { await releaseSlug(card.slug, id); return res.status(400).json({ ok: false, error: perr }); }
    await saveCard(card);
    await mailActivated(card);
    return res.status(201).json({ ok: true, card: ownerView(card), ownerKey: owner.key, editUrl: `${SITE}/#edit=${owner.key}` });
  }

  // everything below is owner-only
  const card = await cardForOwner(req);
  if (!card) return res.status(401).json({ ok: false, error: 'owner' });

  if (req.method === 'GET' && !action) return res.status(200).json({ ok: true, card: ownerView(card), wallet: isConfigured() });

  if (req.method === 'GET' && action === 'photo') {
    const buf = card.hasPhoto ? await readBin(`photos/${card.id}/profile.jpg`) : null;
    if (!buf) return res.status(404).json({ ok: false, error: 'photo' });
    res.setHeader('Content-Type', 'image/jpeg');
    return res.status(200).send(buf);
  }

  if (req.method === 'GET' && action === 'exchanges') {
    const paths = (await listPaths(`exchanges/${card.id}/`)).sort().reverse().slice(0, 50);
    const items = (await Promise.all(paths.map((p) => readJSON(p)))).filter(Boolean);
    return res.status(200).json({ ok: true, items });
  }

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
    if (!card.deviceLang) card.deviceLang = phoneLang(req);
    card.updatedAt = new Date().toISOString(); card.version = (card.version || 1) + 1;
    await saveCard(card);
    let pushed = 0;
    try { pushed = await pushPassUpdate(card.id); } catch (e) { console.error('cards: wallet push failed', e && e.message); }
    await mailActivated(card);
    return res.status(200).json({ ok: true, card: ownerView(card), walletDevicesNotified: pushed });
  }

  if (req.method === 'DELETE' && !action) {
    await removePrefix(`photos/${card.id}/`);
    await removePrefix(`exchanges/${card.id}/`);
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

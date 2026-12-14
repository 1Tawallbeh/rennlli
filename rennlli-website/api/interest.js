// POST /api/interest — registers interest in the Rennlli app (launch waitlist).
// 1. Each signup is stored as one private JSON file in the "rennlli-interest" Vercel Blob store,
//    keyed by a hash of the email, so signing up twice updates the same entry.
// 2. Google Sheet: SHEET_WEBHOOK_URL (Apps Script web app, see sheet/rennlli-signups.gs) gets every signup.
// 3. Emails (RESEND_API_KEY, MAIL_FROM and UNSUB_SECRET set), once per address, in the visitor's language,
//    greeting them by name (api/_email.js):
//      welcome  straight away
//      hello    "ألووو؟ معك قسم العلاقات العامة جداً" picture email; scheduled with Resend GIFT_DELAY_MIN minutes
//               later (cancelled if they unsubscribe before it goes). Stored as giftAt / giftId.
//    The subject and the sender name are always Arabic.
//    Optional REPLY_TO. UNSUB_SECRET signs unsubscribe links.
import { idFor, readRecord, writeRecord, toSheet, unsubUrl, SITE, phoneLang, mailLang } from './_shared.js';
import { welcomeEmail, helloEmail, sendMail, mailReady } from './_email.js';

const GIFT_DELAY_MIN = 30; // the hello email follows the welcome email after this many minutes

const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const CARDS = new Set(['digital', 'classic', 'both']);
const ALLOWED_HOSTS = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;

function clean(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

// No List-Unsubscribe headers: those mark an email as a mailing (Gmail's Promotions tab). These two answer the
// person's own signup; the unsubscribe link is still in the email itself.

async function sendWelcome(record, id) {
  if (!mailReady() || !process.env.UNSUB_SECRET) return false;
  const unsub = unsubUrl(id);
  const { subject, html, text, lang } = welcomeEmail({ name: record.name, lang: mailLang(record), unsubscribeUrl: unsub, site: SITE });
  return sendMail({ to: record.email, subject, html, text, lang, tag: 'interest_welcome', idempotencyKey: `welcome-${id}` });
}
// returns the Resend id of the scheduled email (or true), false if it was not accepted
async function scheduleGift(record, id) {
  if (!mailReady() || !process.env.UNSUB_SECRET) return false;
  const unsub = unsubUrl(id);
  const { subject, html, text, lang } = helloEmail({ name: record.name, lang: mailLang(record), unsubscribeUrl: unsub, site: SITE });
  const base = { to: record.email, subject, html, text, lang, tag: 'interest_hello' };
  const at = new Date(Date.now() + GIFT_DELAY_MIN * 60000).toISOString();
  return (await sendMail({ ...base, scheduledAt: at, idempotencyKey: `hello-${id}` }))
    || sendMail({ ...base, idempotencyKey: `hello-now-${id}` }); // scheduling refused: send it now instead
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'method' });
  }
  const origin = req.headers.origin;
  if (origin) {
    try { if (!ALLOWED_HOSTS.test(new URL(origin).host)) return res.status(403).json({ ok: false, error: 'origin' }); }
    catch { return res.status(403).json({ ok: false, error: 'origin' }); }
  }

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body || {};

  // honeypot: real visitors never see or fill this field
  if (clean(body.company_site, 200)) return res.status(200).json({ ok: true });

  const email = clean(body.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, error: 'email' });
  const name = clean(body.name, 60);
  if (name.length < 2) return res.status(400).json({ ok: false, error: 'name' });
  const card = CARDS.has(body.card) ? body.card : 'both';
  const tried = Array.isArray(body.tried) ? body.tried.filter((t) => t === 'digital' || t === 'classic').slice(0, 2) : [];

  const id = idFor(email);
  const prev = await readRecord(id);
  const now = new Date().toISOString();
  const record = {
    email, name, card, tried,
    lang: body.lang === 'en' ? 'en' : 'ar',
    deviceLang: phoneLang(req) || (prev && prev.deviceLang) || null,
    source: clean(body.source, 40) || 'landing',
    createdAt: (prev && prev.createdAt) || now,
    updatedAt: now,
    status: 'subscribed', // signing up again after unsubscribing re-subscribes
    emailedAt: (prev && prev.emailedAt) || null,
    giftAt: (prev && prev.giftAt) || null,
    ...(prev && prev.giftId ? { giftId: prev.giftId } : {}),
    ...(prev && prev.lastEmail ? { lastEmail: prev.lastEmail } : {}),
  };

  try { await writeRecord(id, record); }
  catch (e) {
    console.error('interest: store failed', e && e.message);
    return res.status(500).json({ ok: false, error: 'store' });
  }

  let sheet = false;
  try { sheet = await toSheet(record); } catch (e) { console.error('interest: sheet failed', e && e.message); }
  if (process.env.SHEET_WEBHOOK_URL && !sheet) console.error('interest: sheet did not confirm', id);

  // the welcome email goes out once per address, never again on repeat signups
  let emailed = false;
  if (!record.emailedAt) {
    try { emailed = await sendWelcome(record, id); } catch (e) { console.error('interest: email failed', e && e.message); }
    if (emailed) {
      record.emailedAt = new Date().toISOString();
      try { await writeRecord(id, record); } catch (e) { console.error('interest: could not mark emailed', e && e.message); }
    }
  }
  // then the gift, once per address
  if (record.emailedAt && !record.giftAt) {
    let gift = false;
    try { gift = await scheduleGift(record, id); } catch (e) { console.error('interest: gift failed', e && e.message); }
    if (gift) {
      record.giftAt = new Date(Date.now() + GIFT_DELAY_MIN * 60000).toISOString();
      if (typeof gift === 'string') record.giftId = gift;
      try { await writeRecord(id, record); } catch (e) { console.error('interest: could not mark gift', e && e.message); }
    }
  }
  return res.status(200).json({ ok: true, sheet, emailed });
}

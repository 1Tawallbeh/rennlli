// POST /api/interest — registers interest in the Rennlli app (launch waitlist).
// 1. Each signup is stored as one private JSON file in the "rennlli-interest" Vercel Blob store,
//    keyed by a hash of the email, so signing up twice updates the same entry.
// 2. Google Sheet: SHEET_WEBHOOK_URL (Apps Script web app, see sheet/rennlli-signups.gs) gets every signup.
// 3. Email: with RESEND_API_KEY and MAIL_FROM set, the Arabic/English "thanks, here's a gift" email
//    (api/_email.js: 3 free months at launch, 3 more for sharing the card with 30 people) is sent once
//    per address, in the language the visitor used on the site (record.lang).
//    Optional REPLY_TO. UNSUB_SECRET signs unsubscribe links.
import { idFor, readRecord, writeRecord, toSheet, unsubUrl, SITE } from './_shared.js';
import { welcomeEmail } from './_email.js';

const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const CARDS = new Set(['digital', 'classic', 'both']);
const ALLOWED_HOSTS = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;

function clean(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

async function sendWelcome(record, id) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from || !process.env.UNSUB_SECRET) return false;
  const unsub = unsubUrl(id);
  const { subject, html, text } = welcomeEmail({ name: record.name, lang: record.lang, unsubscribeUrl: unsub, site: SITE });
  const payload = {
    from, to: [record.email], subject, html, text,
    headers: { 'List-Unsubscribe': `<${unsub}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
    tags: [{ name: 'type', value: 'interest_welcome' }],
  };
  if (process.env.REPLY_TO) payload.reply_to = process.env.REPLY_TO;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `welcome-${id}` },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) console.error('interest: email rejected', r.status, (await r.text().catch(() => '')).slice(0, 300));
  return r.ok;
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
    source: clean(body.source, 40) || 'landing',
    createdAt: (prev && prev.createdAt) || now,
    updatedAt: now,
    status: 'subscribed', // signing up again after unsubscribing re-subscribes
    emailedAt: (prev && prev.emailedAt) || null,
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
  return res.status(200).json({ ok: true, sheet, emailed });
}

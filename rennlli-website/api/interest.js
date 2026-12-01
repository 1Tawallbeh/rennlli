// POST /api/interest — registers interest in the Rennlli app (launch waitlist).
// Each signup is stored as one private JSON file in the "rennlli-interest" Vercel Blob store,
// keyed by a hash of the email, so signing up twice just updates the same entry.
// Google Sheet: set SHEET_WEBHOOK_URL to the Apps Script web app URL (see sheet/rennlli-signups.gs);
// every signup is also added to that sheet.
// Optional confirmation email: set RESEND_API_KEY and MAIL_FROM (e.g. "Rennlli <hello@rennlli.com>").
import { put } from '@vercel/blob';
import { createHash } from 'node:crypto';

const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const CARDS = new Set(['digital', 'classic', 'both']);
const ALLOWED_HOSTS = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;

function clean(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
}

async function toSheet(record) {
  const url = process.env.SHEET_WEBHOOK_URL;
  if (!url) return false;
  const r = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(record),
    redirect: 'follow',
    signal: AbortSignal.timeout(8000),
  });
  if (!r.ok) return false;
  const j = await r.json().catch(() => null);
  return !!(j && j.ok);
}

async function confirmationEmail(email, name) {
  const key = process.env.RESEND_API_KEY, from = process.env.MAIL_FROM;
  if (!key || !from) return false;
  const safe = name.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const hi = safe ? `أهلاً ${safe}،` : 'أهلاً،';
  const html = `<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.8;color:#2F2629">
    <p>${hi}</p><p>شكراً إنك جرّبت رنلّي وسجّلت اهتمامك. التطبيق قريباً، وأول ما ينزل رح نبعتلك إيميل عشان تعمل بطاقتك الحقيقية.</p>
    <p style="color:#5E4E43">فريق رنلّي</p></div>`;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to: [email], subject: 'سجّلنا اهتمامك برنلّي', html }),
  });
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

  const id = createHash('sha256').update(email).digest('hex').slice(0, 32);
  const record = { email, name, card, tried, lang: body.lang === 'en' ? 'en' : 'ar', source: clean(body.source, 40) || 'landing', createdAt: new Date().toISOString() };

  try {
    await put(`interest/${id}.json`, JSON.stringify(record, null, 2), {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    });
  } catch (e) {
    console.error('interest: store failed', e && e.message);
    return res.status(500).json({ ok: false, error: 'store' });
  }

  let sheet = false;
  try { sheet = await toSheet(record); } catch (e) { console.error('interest: sheet failed', e && e.message); }
  if (process.env.SHEET_WEBHOOK_URL && !sheet) console.error('interest: sheet did not confirm', id);

  let emailed = false;
  try { emailed = await confirmationEmail(email, name); } catch (e) { console.error('interest: email failed', e && e.message); }
  return res.status(200).json({ ok: true, sheet, emailed });
}

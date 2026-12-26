// POST /api/company — a company asks about cards for its team (the form on /companies).
// Stored as one private JSON file per work email: companies/<hash>.json. Asking again updates the same entry.
// Read in the private admin page (/velvet-turnip, "الشركات"). No email is sent from here, and these people are
// not added to the app waitlist (api/interest.js): they asked for a reply, not for the launch emails.
import { idFor } from './_shared.js';
import { readJSON, writeJSON } from './_store.js';

const EMAIL = /^[^\s@<>]{1,64}@[^\s@<>]{1,190}\.[^\s@<>]{2,24}$/;
const SIZES = new Set(['1-10', '11-50', '51-200', '200+']);
const ALLOWED_HOSTS = /(^|\.)rennlli\.com$|\.vercel\.app$|^localhost(:\d+)?$|^127\.0\.0\.1(:\d+)?$/;

function clean(v, max) {
  return String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max);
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

  const name = clean(body.name, 60);
  if (name.length < 2) return res.status(400).json({ ok: false, error: 'name' });
  const company = clean(body.company, 60);
  if (company.length < 2) return res.status(400).json({ ok: false, error: 'company' });
  const email = clean(body.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return res.status(400).json({ ok: false, error: 'email' });
  const phone = clean(body.phone, 24);
  if (phone && !/^\+?[\d\s()-]{6,}$/.test(phone)) return res.status(400).json({ ok: false, error: 'phone' });

  const id = idFor(email);
  const now = new Date().toISOString();
  try {
    const prev = await readJSON(`companies/${id}.json`);
    await writeJSON(`companies/${id}.json`, {
      name, company, email, phone,
      size: SIZES.has(body.size) ? body.size : '',
      note: clean(body.note, 600),
      lang: body.lang === 'en' ? 'en' : 'ar',
      createdAt: (prev && prev.createdAt) || now,
      updatedAt: now,
    });
  } catch (e) {
    console.error('company: store failed', e && e.message);
    return res.status(500).json({ ok: false, error: 'store' });
  }
  return res.status(200).json({ ok: true });
}

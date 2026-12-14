// /api/unsubscribe?e=<id>&t=<signed token>
// GET shows a small Arabic/English confirmation page with a button (so link scanners can't unsubscribe anyone);
// POST does it. Mail apps' one-click unsubscribe (List-Unsubscribe-Post) also POSTs here.
import { readRecord, writeRecord, toSheet, validToken, SITE } from './_shared.js';
import { cancelMail } from './_email.js';

function page(title, bodyHtml, status = 200) {
  return { status, html: `<!doctype html>
<html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex"><title>${title}</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<style>
  :root{--ink:#2F2629;--paper:#F7F2EB;--sand:#E4D3C1;--mute:#5E4E43}
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;background:#1E1A1B;font-family:'Segoe UI',Tahoma,Arial,sans-serif;color:var(--ink);padding:16px}
  .box{background:var(--paper);border-radius:16px;max-width:440px;width:100%;padding:32px 28px;text-align:center;box-shadow:0 30px 60px -30px rgba(0,0,0,.6)}
  .box img{width:56px;margin:0 auto 14px;display:block}
  h1{font-size:22px;margin:0 0 6px}
  p{margin:0 0 4px;color:var(--mute);line-height:1.7}
  .en{direction:ltr;font-size:14px}
  button,a.b{margin-top:18px;display:inline-block;background:var(--ink);color:var(--paper);border:0;border-radius:10px;padding:12px 22px;font:inherit;font-weight:700;cursor:pointer;text-decoration:none}
  a.l{color:var(--ink)}
</style></head><body><div class="box"><img src="/assets/favicon.svg" alt="رنلّي">${bodyHtml}</div></body></html>` };
}

function send(res, p) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  return res.status(p.status).send(p.html);
}

export default async function handler(req, res) {
  const id = String((req.query && req.query.e) || '');
  const token = String((req.query && req.query.t) || '');
  if (!/^[a-f0-9]{32}$/.test(id) || !validToken(id, token)) {
    return send(res, page('رابط غير صالح · Invalid link',
      `<h1>الرابط مش صالح</h1><p class="en">This unsubscribe link isn’t valid.</p><a class="b" href="${SITE}">rennlli.com</a>`, 400));
  }

  if (req.method === 'GET') {
    const q = `e=${id}&t=${token}`;
    return send(res, page('إلغاء الاشتراك · Unsubscribe',
      `<h1>إلغاء الاشتراك من رنلّي؟</h1><p>ما رح نبعتلك إيميلات عن إطلاق التطبيق.</p>
       <p class="en">Stop emails about the Rennlli launch?</p>
       <form method="post" action="/api/unsubscribe?${q}"><button type="submit">ألغِ اشتراكي · Unsubscribe</button></form>`));
  }
  if (req.method !== 'POST') { res.setHeader('Allow', 'GET, POST'); return res.status(405).end(); }

  const rec = await readRecord(id);
  if (rec && rec.status !== 'unsubscribed') {
    rec.status = 'unsubscribed';
    rec.unsubscribedAt = new Date().toISOString();
    // the gift email may still be waiting to go out: stop it
    if (rec.giftId && rec.giftAt && new Date(rec.giftAt) > new Date()) { try { if (await cancelMail(rec.giftId)) rec.giftAt = null; } catch {} }
    try { await writeRecord(id, rec); } catch (e) { console.error('unsubscribe: store failed', e && e.message); return res.status(500).send('error'); }
    try { await toSheet(rec); } catch (e) { console.error('unsubscribe: sheet failed', e && e.message); }
  }
  return send(res, page('تم إلغاء الاشتراك · Unsubscribed',
    `<h1>تم، ألغينا اشتراكك</h1><p>ما رح توصلك إيميلات منّا. إذا غيّرت رأيك، سجّل مرة ثانية على الموقع.</p>
     <p class="en">You’re unsubscribed. Changed your mind? Sign up again on the site.</p>
     <a class="b" href="${SITE}">rennlli.com</a>`));
}

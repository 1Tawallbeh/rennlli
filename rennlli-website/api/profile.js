// Public Rennlli profile: rennlli.com/<slug> (page), /<slug>.vcf (contact), /api/profile?slug=&format=photo.
// This is what the QR on the card and the Wallet pass opens. Only fields the owner marked public appear here.
import { cardBySlug, publicView, readBin, SITE } from './_store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ve = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const urlOf = (v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);
const liUrl = (v) => urlOf(/linkedin\.com/i.test(v) ? v : `linkedin.com/${String(v).replace(/^\/+/, '')}`);
const AR = /[\u0600-\u06FF]/;

function vcard(p, photoB64, photoType = 'JPEG') {
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${ve(p.name)};;;;`, `FN:${ve(p.name)}`];
  if (p.company) L.push(`ORG:${ve(p.company)}`);
  if (p.title) L.push(`TITLE:${ve(p.title)}`);
  if (p.contacts.phone) L.push(`TEL;TYPE=CELL:${p.contacts.phone.replace(/[^\d+]/g, '')}`);
  if (p.contacts.email) L.push(`EMAIL;TYPE=INTERNET:${p.contacts.email}`);
  if (p.contacts.website) L.push(`URL:${urlOf(p.contacts.website)}`);
  if (p.contacts.linkedin) L.push(`URL;TYPE=LinkedIn:${liUrl(p.contacts.linkedin)}`);
  L.push(`URL;TYPE=Rennlli:${p.url}`);
  if (photoB64) { const line = `PHOTO;ENCODING=b;TYPE=${photoType}:${photoB64}`; let out = line.slice(0, 75); for (let i = 75; i < line.length; i += 74) out += `\r\n ${line.slice(i, i + 74)}`; L.push(out); }
  L.push('END:VCARD');
  return L.join('\r\n');
}

const PANEL = { '': ['#F7F2EB', '#2F2629', '#5E4E43'], sand: ['#E4D3C1', '#2F2629', '#5E4E43'], ink: ['#2F2629', '#F7F2EB', '#CAB39E'] };
const ICON = {
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  email: 'M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l9 6 9-6',
  website: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18',
  linkedin: 'M4 4h16v16H4zM8 10v6M8 7v.01M12 16v-3a2 2 0 0 1 4 0v3M12 10v6',
};

function page(p, slug) {
  const en = p.lang === 'en', dir = en ? 'ltr' : 'rtl', T = (ar, e) => (en ? e : ar);
  const [pnl, txt, sub] = PANEL[p.color] || PANEL[''];
  const rows = [];
  if (p.contacts.phone) rows.push(['phone', T('اتصال', 'Call'), p.contacts.phone, `tel:${p.contacts.phone.replace(/[^\d+]/g, '')}`]);
  if (p.contacts.email) rows.push(['email', T('إيميل', 'Email'), p.contacts.email, `mailto:${p.contacts.email}`]);
  if (p.contacts.website) rows.push(['website', T('الموقع', 'Website'), p.contacts.website.replace(/^https?:\/\//, ''), urlOf(p.contacts.website)]);
  if (p.contacts.linkedin) rows.push(['linkedin', 'LinkedIn', p.contacts.linkedin.replace(/^https?:\/\/(www\.)?/, ''), liUrl(p.contacts.linkedin)]);
  const role = [p.title, p.company].filter(Boolean).map(esc).join(' · ');
  const nameDir = AR.test(p.name) ? 'rtl' : 'ltr';
  const photo = p.photo ? `${SITE}/api/profile?slug=${slug}&format=photo&v=${encodeURIComponent(p.updatedAt)}` : '';
  return `<!doctype html>
<html lang="${p.lang}" dir="${dir}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.name)} · Rennlli</title>
<meta name="description" content="${esc([p.title, p.company].filter(Boolean).join(' · ') || 'Rennlli')}">
<meta name="robots" content="noindex">
<meta property="og:title" content="${esc(p.name)} · Rennlli"><meta property="og:url" content="${p.url}">
${photo ? `<meta property="og:image" content="${photo}">` : `<meta property="og:image" content="${SITE}/assets/og.png">`}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;600;700;800&display=swap" rel="stylesheet">
<style>
:root{--page:#141112;--line:#2C2527;--fg:#F7F2EB;--mute:#8D8079;--ink:#2F2629;--paper:#F7F2EB;--card:#E4D3C1;--pnl:${pnl};--txt:${txt};--sub:${sub};--font:'Baloo Bhaijaan 2','Segoe UI',Tahoma,sans-serif}
*{box-sizing:border-box}html{color-scheme:dark}
body{margin:0;background:var(--page);color:var(--fg);font-family:var(--font);line-height:1.6;min-height:100vh;display:grid;justify-items:center;padding:max(20px,env(safe-area-inset-top)) 16px 32px}
main{width:100%;max-width:420px;display:grid;gap:14px}
.card{background:var(--card);border-radius:22px;overflow:hidden;position:relative;box-shadow:0 30px 50px -30px rgba(0,0,0,.7)}
.ph{aspect-ratio:4/3.4;background:#E6D5C2 center/cover no-repeat;display:grid;place-items:center}
.ph img{width:34%;height:auto;opacity:.9}
.pn{background:var(--pnl);color:var(--txt);padding:20px 22px 18px}
.nm{font-size:30px;font-weight:800;line-height:1.1;margin:0}
.n2{font-size:15px;color:var(--sub);margin-top:2px}
.rl{font-size:15px;color:var(--sub);margin-top:8px}
.ft{display:flex;justify-content:space-between;align-items:center;margin-top:16px;padding-top:10px;border-top:1px solid color-mix(in srgb,var(--sub) 35%,transparent);font-size:12px;color:var(--sub)}
.ft b{color:var(--txt)}
.save{display:flex;justify-content:center;align-items:center;gap:8px;background:var(--fg);color:var(--ink);border-radius:12px;padding:14px;font-weight:700;font-size:16px;text-decoration:none}
.rows{display:grid;gap:8px}
.row{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--fg);text-decoration:none;background:#1C1819}
.row svg{width:20px;height:20px;fill:none;stroke:var(--card);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.row span{flex:1}.row em{font-style:normal;color:var(--mute);font-size:13px;direction:ltr;unicode-bidi:isolate;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}
footer{margin-top:22px;text-align:center;color:var(--mute);font-size:13px}
footer a{color:var(--card)}
</style></head>
<body><main>
  <article class="card">
    <div class="ph"${photo ? ` style="background-image:url('${photo}')"` : ''}>${photo ? '' : '<img src="/assets/rennlli-mark-color.svg" alt="" width="140">'}</div>
    <div class="pn">
      <h1 class="nm" dir="${nameDir}">${esc(p.name)}</h1>
      ${p.name2 ? `<div class="n2" dir="auto">${esc(p.name2)}</div>` : ''}
      ${role ? `<div class="rl">${role}</div>` : ''}
      <div class="ft"><b>${esc(p.company || 'Rennlli')}</b><span dir="ltr">${esc(p.number)}</span></div>
    </div>
  </article>
  <a class="save" href="/${slug}.vcf">${T('احفظ جهة الاتصال', 'Save contact')}</a>
  ${rows.length ? `<div class="rows">${rows.map(([k, l, v, h]) => `<a class="row" href="${esc(h)}"${k === 'website' || k === 'linkedin' ? ' target="_blank" rel="noopener"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg><span>${l}</span><em>${esc(v)}</em></a>`).join('')}</div>` : ''}
  <footer>${T('بطاقة أعمال على', 'A business card on')} <a href="${SITE}">rennlli.com</a> · ${T('اعمل بطاقتك', 'Make yours')}</footer>
</main></body></html>`;
}

function notFound() {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>مش موجود · Not found</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#141112;color:#F7F2EB;font-family:'Segoe UI',Tahoma,sans-serif;text-align:center;padding:16px}a{color:#E4D3C1}</style></head>
<body><div><h1 style="font-size:22px">ما لقينا هاي البطاقة</h1><p dir="ltr">We couldn’t find this card.</p><p><a href="${SITE}">rennlli.com</a></p></div></body></html>`;
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
  const slug = String((req.query && req.query.slug) || '').toLowerCase();
  const format = String((req.query && req.query.format) || 'html');
  const card = await cardBySlug(slug);
  if (!card) {
    res.setHeader('Cache-Control', 'no-store');
    if (format === 'html') { res.setHeader('Content-Type', 'text/html; charset=utf-8'); return res.status(404).send(notFound()); }
    return res.status(404).end();
  }
  const p = publicView(card);
  // never cached at the edge: an edit (e.g. making a field private) or a delete must take effect immediately
  res.setHeader('Cache-Control', 'no-store');

  if (format === 'photo') {
    if (!p.photo) return res.status(404).end();
    const buf = await readBin(`photos/${card.id}/profile.jpg`);
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    return res.status(200).send(buf);
  }
  if (format === 'vcf') {
    // the contact carries the owner's photo: the web JPEG if it is small enough, else the square Wallet thumbnail
    let b64 = '', type = 'JPEG';
    if (p.photo) {
      const jpg = await readBin(`photos/${card.id}/profile.jpg`);
      if (jpg && jpg.length < 160 * 1024) b64 = jpg.toString('base64');
      else {
        const png = (await readBin(`photos/${card.id}/thumb@3x.png`)) || (await readBin(`photos/${card.id}/thumb@2x.png`));
        if (png) { b64 = png.toString('base64'); type = 'PNG'; }
      }
    }
    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    // inline: iPhone Safari opens it straight in the contact sheet (with the photo) instead of a download prompt
    res.setHeader('Content-Disposition', `inline; filename="${slug}.vcf"`);
    return res.status(200).send(vcard(p, b64, type));
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  return res.status(200).send(page(p, slug));
}

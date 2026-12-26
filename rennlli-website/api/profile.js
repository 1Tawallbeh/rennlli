// Public Rennlli profile: rennlli.com/<slug> (page), /<slug>.vcf (contact), /api/profile?slug=&format=photo,
// /api/profile?slug=&format=manifest (so the card can be added to a phone's home screen like an app).
// Under the card: the QR (the contact itself, works offline), share, and add to home screen.
// This is what the QR on the card and the Wallet pass opens. Only fields the owner marked public appear here.
import { cardBySlug, slugIdHint, publicView, readBin, SITE } from './_store.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const ve = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
const urlOf = (v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);
const liUrl = (v) => urlOf(/linkedin\.com/i.test(v) ? v : `linkedin.com/${String(v).replace(/^\/+/, '')}`);
const AR = /[\u0600-\u06FF]/;
// "share your details back" form under the card: off for now (the endpoint stays; set true to show it again)
const SHOW_EXCHANGE = false;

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
  const cardDir = AR.test(p.name) ? 'rtl' : 'ltr';
  // the full Rennlli logo, centred at the bottom: Arabic logo on an Arabic card, light on the dark panel
  const logo = `/assets/logo-h-${cardDir === 'rtl' ? 'ar' : 'en'}-${p.color === 'ink' ? 'reversed' : 'color'}.svg`;
  const first = esc(String(p.name || '').trim().split(/\s+/)[0]);
  const photo = p.photo ? `${SITE}/api/profile?slug=${slug}&format=photo&v=${encodeURIComponent(p.updatedAt)}` : '';
  // the card shows phone and email like the digital card in the Rennlli app
  const ct = rows.filter((r) => r[0] === 'phone' || r[0] === 'email')
    .map(([k, , v]) => `<div><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg><span>${esc(v)}</span></div>`).join('');
  const field = (name, label, type, extra = '') => `<label class="f"><span>${label}</span><input name="${name}" type="${type}" ${extra}></label>`;
  return `<!doctype html>
<html lang="${p.lang}" dir="${dir}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(p.name)} · Rennlli</title>
<meta name="description" content="${esc([p.title, p.company].filter(Boolean).join(' · ') || 'Rennlli')}">
<meta name="robots" content="noindex"><meta name="theme-color" content="#141112">
<meta property="og:title" content="${esc(p.name)} · Rennlli"><meta property="og:url" content="${p.url}">
${photo ? `<meta property="og:image" content="${photo}">` : `<meta property="og:image" content="${SITE}/assets/og.png">`}
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml"><link rel="apple-touch-icon" href="/assets/app-180.png">
<link rel="manifest" href="/api/profile?slug=${slug}&amp;format=manifest">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="${first || 'Rennlli'}">
<link rel="preload" href="/assets/fonts/baloo-bhaijaan-2.woff2" as="font" type="font/woff2" crossorigin>
${photo ? `<link rel="preload" href="${photo}" as="image" fetchpriority="high">` : ''}
<style>
@font-face{font-family:'Baloo Bhaijaan 2';src:url(/assets/fonts/baloo-bhaijaan-2.woff2) format('woff2');font-weight:400 800;font-style:normal;font-display:swap}
:root{--page:#141112;--page-2:#1C1819;--line:#2C2527;--fg:#F7F2EB;--fg-2:#CFC6BC;--mute:#8D8079;--ink:#2F2629;--paper:#F7F2EB;--card:#E4D3C1;--sand:#CAB39E;--spark:#EE7828;--font:'Baloo Bhaijaan 2','Segoe UI',Tahoma,sans-serif}
*{box-sizing:border-box}html{color-scheme:dark}[hidden]{display:none!important}
body{margin:0;background:var(--page);color:var(--fg);font-family:var(--font);line-height:1.6;min-height:100vh;display:grid;justify-items:center;padding:max(24px,env(safe-area-inset-top)) 16px 36px}
main{width:100%;max-width:400px;display:grid;gap:14px}
/* the digital card: same build as the photo card on rennlli.com */
.pc{--pnl:${pnl};--txt:${txt};--sub:${sub};width:min(340px,100%);justify-self:center;aspect-ratio:54/86;border-radius:22px;position:relative;overflow:hidden;background:var(--card);
  box-shadow:0 1px 0 rgba(47,38,41,.08),0 34px 50px -26px rgba(0,0,0,.75);color:var(--txt);direction:rtl;container-type:inline-size;text-align:start;line-height:1.45;margin-bottom:6px}
.pc .photo{position:absolute;inset:0 0 34% 0;background:#E6D5C2 center/cover no-repeat;display:grid;place-items:center}
.pc .photo img{width:44%;height:auto;opacity:.9;margin-bottom:12%}
.pc .lip{position:absolute;right:0;bottom:0;width:66%;height:44%;background:var(--pnl);border-top-left-radius:22px;z-index:3}
.pc .lip::before{content:"";position:absolute;left:-22px;bottom:77.27%;width:22px;height:22px;background:radial-gradient(circle at 0 0,transparent 21.5px,var(--pnl) 22px)}
.pc .pnl{position:absolute;inset:auto 0 0 0;height:34%;background:var(--pnl);z-index:3}
.pc .body{position:absolute;inset:auto 0 0 0;height:44%;z-index:5;padding:6% 7% 5%;display:flex;flex-direction:column;gap:1.5%}
.pc .nm{font-weight:800;font-size:clamp(15px,9.2cqi,30px);line-height:1.02;width:62%;flex:none;overflow-wrap:anywhere;margin:0}
.pc .rl{font-size:clamp(9px,4.4cqi,14px);color:var(--sub);font-weight:500;margin-top:2%;flex:none;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc .rl b{color:var(--txt);font-weight:700}
.pc .ct{margin-top:auto;display:grid;gap:3px;line-height:1.3;flex:none;font-size:clamp(8px,3.9cqi,12.5px)}
.pc .ct div{display:flex;align-items:center;gap:6px;min-width:0}
.pc .ct svg{width:1.15em;height:1.15em;fill:none;stroke:var(--sub);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.pc .ct span{direction:ltr;unicode-bidi:isolate;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pc .ft{display:grid;grid-template-columns:1fr auto 1fr;gap:4%;align-items:center;border-top:1px solid color-mix(in srgb,var(--sub) 35%,transparent);padding-top:2.5%;margin-top:2.5%;flex:none;font-size:clamp(7px,3.4cqi,11px);color:var(--sub)}
.pc .ft b{color:var(--txt);font-weight:700;font-size:1.12em;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;unicode-bidi:plaintext;text-align:start}
.pc .ft .lg{height:2.5em;width:auto;display:block}
.pc .ft .no{direction:ltr;unicode-bidi:isolate;justify-self:end}
/* each piece of text keeps its own direction (an English title on an Arabic card, and the reverse) */
.pc .nm,.pc .rl bdi{unicode-bidi:isolate}
.pc[dir="ltr"]{direction:ltr}
.pc[dir="ltr"] .lip{right:auto;left:0;border-top-left-radius:0;border-top-right-radius:22px}
.pc[dir="ltr"] .lip::before{left:auto;right:-22px;background:radial-gradient(circle at 100% 0,transparent 21.5px,var(--pnl) 22px)}
.n2{text-align:center;color:var(--mute);font-size:14px;margin-top:-6px}
.save,.btn{display:flex;justify-content:center;align-items:center;gap:8px;background:var(--fg);color:var(--ink);border:0;border-radius:12px;padding:14px;font:inherit;font-weight:700;font-size:16px;text-decoration:none;cursor:pointer;width:100%}
.btn.ghost{background:none;color:var(--fg);border:1px solid var(--line)}
.rows{display:grid;gap:8px}
.row{display:flex;align-items:center;gap:12px;border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--fg);text-decoration:none;background:var(--page-2)}
.row svg{width:20px;height:20px;fill:none;stroke:var(--card);stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.row span{flex:1}.row em{font-style:normal;color:var(--mute);font-size:13px;direction:ltr;unicode-bidi:isolate;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}
/* exchange: the visitor sends their details back */
.xc{margin-top:10px;border:1px solid var(--line);border-radius:16px;background:var(--page-2);padding:18px 16px;display:grid;gap:12px}
.xc h2{margin:0;font-size:19px;line-height:1.3}
.xc p{margin:0;color:var(--fg-2);font-size:14px}
.xc form{display:grid;gap:10px}
.f{display:grid;gap:4px;font-size:13px;color:var(--fg-2)}
.f input,.f textarea{font:inherit;font-size:16px;color:var(--fg);background:var(--page);border:1px solid var(--line);border-radius:10px;padding:10px 12px;width:100%}
.f input:focus,.f textarea:focus{outline:2px solid var(--sand);outline-offset:0;border-color:transparent}
.f input[type=tel],.f input[type=email]{direction:ltr;text-align:start}
html[dir=rtl] .f input[type=tel],html[dir=rtl] .f input[type=email]{text-align:right}
.two{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.hp{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);opacity:0;pointer-events:none}
.err{color:#F2A68A;font-size:13px;min-height:1em;margin:0}
.done{display:grid;gap:6px;text-align:center;padding:8px 0}
.done b{font-size:18px}
.done i{width:10px;height:10px;border-radius:50%;background:var(--spark);justify-self:center;box-shadow:0 0 0 4px rgba(238,120,40,.2)}
.btn[disabled]{opacity:.6;cursor:default}
/* the QR (the contact itself, no internet needed), share, home screen */
.qr{display:grid;gap:12px;justify-items:center;border:1px solid var(--line);border-radius:16px;background:var(--page-2);padding:18px 16px;text-align:center}
.qbox{background:#fff;border-radius:14px;padding:12px;width:min(220px,70vw);aspect-ratio:1;cursor:zoom-in;border:0;display:block}
.qbox svg{width:100%;height:100%;display:block}
.qbox.big{position:fixed;inset:0;z-index:50;width:auto;height:auto;aspect-ratio:auto;border-radius:0;padding:max(8vmin,24px);cursor:zoom-out;display:grid;place-items:center}
.qbox.big svg{width:min(76vmin,520px);height:auto}
.qr p{margin:0;color:var(--fg-2);font-size:14px}
.qr .two{width:100%}
.qr .two:has(#homeB[hidden]){grid-template-columns:1fr}
.qr .btn{font-size:15px;padding:12px 8px;white-space:nowrap}
.qr .btn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
.help{width:100%;text-align:start;background:var(--page);border:1px solid var(--line);border-radius:12px;padding:12px 14px;font-size:14px;color:var(--fg-2)}
.help b{color:var(--fg)}
.own{display:grid;gap:8px;margin-top:6px}
.own .btn{font-size:15px;padding:12px}
.own .btn svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex:none}
footer{margin-top:22px;text-align:center;color:var(--mute);font-size:13px}
footer a{color:var(--card)}
@media (max-width:360px){.two{grid-template-columns:1fr}}
</style></head>
<body><main>
  <article class="pc" dir="${cardDir}" aria-label="${esc(p.name)}">
    <div class="photo"${photo ? ` style="background-image:url('${photo}')"` : ''}>${photo ? '' : '<img src="/assets/rennlli-mark-color.svg" alt="" width="140">'}</div>
    <div class="pnl"></div><div class="lip"></div>
    <div class="body">
      <h1 class="nm" dir="auto">${esc(p.name)}</h1>
      ${p.title || p.company ? `<div class="rl">${p.title ? `<bdi>${esc(p.title)}</bdi>` : ''}${p.title && p.company ? ' · ' : ''}${p.company ? `<b><bdi>${esc(p.company)}</bdi></b>` : ''}</div>` : ''}
      <div class="ct">${ct}</div>
      <div class="ft"><b dir="auto">${esc(p.company)}</b><img class="lg" src="${logo}" alt="Rennlli"><span class="no">${esc(p.number)}</span></div>
    </div>
  </article>
  ${p.name2 ? `<div class="n2" dir="auto">${esc(p.name2)}</div>` : ''}
  <a class="save" href="/${slug}.vcf">${T('احفظ جهة الاتصال', 'Save contact')}</a>
  <section class="qr" aria-label="${T('رمز الـ QR', 'QR code')}">
    <button class="qbox" id="qr" type="button" aria-label="${T('كبّر الكود', 'Enlarge the code')}"></button>
    <p>${T('صوّر الكود وبيحفظ رقمي، حتى بدون إنترنت', 'Scan the code to save my number, even offline')}</p>
    <div class="two">
      <button class="btn ghost" id="shareB" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg><span>${T('شارك البطاقة', 'Share card')}</span></button>
      <button class="btn ghost" id="homeB" type="button" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 2h10a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM12 8v6M9 11h6"/></svg><span>${T('ضيفها على الشاشة', 'Add to home screen')}</span></button>
    </div>
    <div class="help" id="homeHelp" hidden role="status"></div>
  </section>
  ${rows.length ? `<div class="rows">${rows.map(([k, l, v, h]) => `<a class="row" href="${esc(h)}"${k === 'website' || k === 'linkedin' ? ' target="_blank" rel="noopener"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICON[k]}"/></svg><span>${l}</span><em>${esc(v)}</em></a>`).join('')}</div>` : ''}

  ${SHOW_EXCHANGE ? `  <section class="xc" id="exchange" aria-labelledby="xh">
    <div id="xIntro">
      <h2 id="xh">${T(`بادل ${first} معلوماتك`, `Share your details with ${first}`)}</h2>
      <p>${T('اكتب معلوماتك وبتوصله فوراً، عشان يحفظ رقمك ويتابع معك.', 'Add your details and they reach them right away, so they can save your number and follow up.')}</p>
    </div>
    <form id="xForm" novalidate>
      ${field('name', T('اسمك', 'Your name'), 'text', 'required autocomplete="name" maxlength="60"')}
      <div class="two">
        ${field('phone', T('رقمك', 'Phone'), 'tel', 'autocomplete="tel" maxlength="24" inputmode="tel"')}
        ${field('email', T('إيميلك', 'Email'), 'email', 'autocomplete="email" maxlength="254"')}
      </div>
      <div class="two">
        ${field('title', T('المسمى', 'Job title'), 'text', 'autocomplete="organization-title" maxlength="60"')}
        ${field('company', T('الشركة', 'Company'), 'text', 'autocomplete="organization" maxlength="60"')}
      </div>
      <label class="f"><span>${T('ملاحظة (اختياري)', 'Note (optional)')}</span><textarea name="note" rows="2" maxlength="280" placeholder="${T('تعرّفنا بمعرض التقنية…', 'We met at the tech expo…')}"></textarea></label>
      <div class="hp" aria-hidden="true"><input name="company_site" tabindex="-1" autocomplete="off"></div>
      <p class="err" id="xErr" role="alert"></p>
      <button class="btn" type="submit" id="xBtn">${T('ابعت معلوماتي', 'Send my details')}</button>
    </form>
    <div class="done" id="xDone" hidden role="status"><i></i><b>${T(`وصلت معلوماتك لـ ${first}`, `${first} has your details`)}</b><p>${T('لا تنسى تحفظ جهة اتصاله فوق.', 'Don’t forget to save their contact above.')}</p></div>
  </section>` : ''}

  <section class="own" id="own" hidden aria-label="${T('لصاحب البطاقة', 'For the card owner')}">
    <button class="btn ghost" id="editB" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4"/></svg><span>${T('عدّل بطاقتك', 'Edit your card')}</span></button>
    <div class="help" id="editMsg" hidden role="status"></div>
  </section>

  <footer>${T('بطاقة أعمال على', 'A business card on')} <a href="${SITE}">rennlli.com</a> · <a href="${SITE}/#try">${T('اعمل بطاقتك', 'Make yours')}</a></footer>
</main>
<script src="/assets/qrcode.js"></script>
<script>
(function(){
  var VC=${JSON.stringify(vcard(p, '')).replace(/</g, '\u003c')}, URL0=${JSON.stringify(p.url)}, NAME=${JSON.stringify(p.name || 'Rennlli').replace(/</g, '\u003c')};
  var M=${JSON.stringify({
    copied: T('انسخ الرابط ✓', 'Link copied ✓'),
    ios: T('من <b>Safari</b>: اكبس زر المشاركة <b>⬆︎</b> تحت، وبعدين <b>«إضافة إلى الشاشة الرئيسية»</b>.', 'In <b>Safari</b>: tap the <b>Share ⬆︎</b> button, then <b>“Add to Home Screen”</b>.'),
    android: T('من قائمة المتصفح <b>⋮</b> فوق، اختار <b>«إضافة إلى الشاشة الرئيسية»</b>.', 'Open the browser menu <b>⋮</b> and choose <b>“Add to Home screen”</b>.'),
    desktop: T('افتح الرابط من موبايلك وضيفها من هناك على الشاشة الرئيسية.', 'Open this link on your phone and add it to the home screen from there.'),
  })};
  var box=document.getElementById('qr');
  try{ qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8']; var q=qrcode(0,'L'); q.addData(VC,'Byte'); q.make(); box.innerHTML=q.createSvgTag({cellSize:4,margin:0,scalable:true}); }
  catch(e){ box.closest('.qr').querySelector('p').hidden=true; box.hidden=true; }
  box.addEventListener('click',function(){ box.classList.toggle('big'); });
  document.addEventListener('keydown',function(e){ if(e.key==='Escape') box.classList.remove('big'); });
  var sb=document.getElementById('shareB');
  sb.addEventListener('click',function(){
    if(navigator.share){ navigator.share({title:NAME+' · Rennlli',url:URL0}).catch(function(){}); return; }
    (navigator.clipboard?navigator.clipboard.writeText(URL0):Promise.reject()).then(function(){ sb.querySelector('span').textContent=M.copied; }).catch(function(){ prompt('',URL0); });
  });
  var hb=document.getElementById('homeB'), help=document.getElementById('homeHelp'), ask=null;
  addEventListener('beforeinstallprompt',function(e){ e.preventDefault(); ask=e; });
  if(location.hash==='#home') setTimeout(function(){ hb.hidden=false; hb.scrollIntoView({block:'center'}); hb.click(); },300);
  hb.addEventListener('click',function(){
    if(ask){ ask.prompt(); ask=null; return; }
    var ua=navigator.userAgent, ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1);
    help.innerHTML=ios?M.ios:/Android/.test(ua)?M.android:M.desktop; help.hidden=!help.hidden;
  });
})();
// edit and add to home screen: visitors never see them. They show on a phone that owns this card, where edit opens straight away;
// on another phone the owner adds #edit to the card link, and the edit link goes to the card's email
(function(){
  var SLUG=${JSON.stringify(slug)}, own=document.getElementById('own'), b=document.getElementById('editB'), msg=document.getElementById('editMsg');
  var E=${JSON.stringify({
    busy: T('لحظة…', 'One moment…'),
    sent: T('بعتنا رابط التعديل على إيميل البطاقة: ', 'We sent the edit link to the card’s email: '),
    again: T('الرابط انبعت قبل شوي على: ', 'The link was sent a moment ago to: '),
    after: T(' افتحه من هاد الموبايل، وشغّال لمدة ساعة.', ' Open it on this phone; it works for one hour.'),
    noemail: T('ما في إيميل على هاي البطاقة. افتح رابط التعديل اللي نسخته لما نشرتها.', 'This card has no email. Use the edit link you copied when you published it.'),
    fail: T('ما زبط هلأ. جرّب كمان شوي.', 'That didn’t work. Please try again shortly.'),
  })};
  function say(t){ msg.textContent=t; msg.hidden=false; }
  function ask(){
    fetch('/api/cards?action=edit-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug:SLUG})})
      .then(function(r){ return r.json().catch(function(){ return {}; }); })
      .then(function(j){ if(j.ok) say((j.again?E.again:E.sent)+j.masked+'.'+E.after); else say(j.error==='noemail'?E.noemail:E.fail); })
      .catch(function(){ say(E.fail); }).then(function(){ b.disabled=false; });
  }
  function ownerKey(){ // this phone's edit key, only when it is for this card
    var key=null; try{ key=localStorage.getItem('rn-owner'); }catch(e){}
    if(!key) return Promise.resolve(null);
    return fetch('/api/cards',{headers:{Authorization:'Bearer '+key}}).then(function(r){ return r.json(); })
      .then(function(j){ return j.ok&&j.card&&j.card.slug===SLUG?key:null; }).catch(function(){ return null; });
  }
  function showOwner(){
    own.hidden=false;
    if(!matchMedia('(display-mode: standalone)').matches&&!navigator.standalone) document.getElementById('homeB').hidden=false;
  }
  function fromHash(){
    if(location.hash!=='#edit') return;
    try{ history.replaceState(null,'',location.pathname+location.search); }catch(e){} // so it is not shared with the link
    showOwner(); b.scrollIntoView({block:'center'});
  }
  fromHash(); addEventListener('hashchange',fromHash);
  ownerKey().then(function(key){ if(key) showOwner(); });
  b.addEventListener('click',function(){
    b.disabled=true; say(E.busy);
    ownerKey().then(function(key){ if(key) location.href='/#edit='+key; else ask(); });
  });
})();
(function(){
  var f=document.getElementById('xForm'); if(!f) return;
  var btn=document.getElementById('xBtn'), err=document.getElementById('xErr');
  var MSG=${JSON.stringify({
    name: T('اكتب اسمك.', 'Please add your name.'), contact: T('اكتب رقمك أو إيميلك عشان يقدر يتواصل معك.', 'Add your phone or email so they can reach you.'),
    phone: T('الرقم مش واضح، جرّب كمان مرة.', 'That phone number doesn’t look right.'), email: T('الإيميل مش واضح، جرّب كمان مرة.', 'That email doesn’t look right.'),
    other: T('ما زبط الإرسال. جرّب كمان شوي.', 'That didn’t send. Please try again shortly.'), sending: T('عم نبعت…', 'Sending…'),
  })}, label=btn.textContent;
  f.addEventListener('submit',function(e){
    e.preventDefault(); err.textContent='';
    var d={slug:${JSON.stringify(slug)}}; new FormData(f).forEach(function(v,k){ d[k]=String(v).trim(); });
    if(d.name.length<2){ err.textContent=MSG.name; f.elements.name.focus(); return; }
    if(!d.phone&&!d.email){ err.textContent=MSG.contact; f.elements.phone.focus(); return; }
    btn.disabled=true; btn.textContent=MSG.sending;
    fetch('/api/cards?action=exchange',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d)})
      .then(function(r){ return r.json().catch(function(){ return {}; }); })
      .then(function(j){
        if(j.ok){ f.hidden=true; document.getElementById('xIntro').hidden=true; document.getElementById('xDone').hidden=false; return; }
        err.textContent=MSG[j.error]||MSG.other;
      })
      .catch(function(){ err.textContent=MSG.other; })
      .then(function(){ btn.disabled=false; btn.textContent=label; });
  });
})();
</script>
</body></html>`;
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
  // the photo request: when this instance already knows the card id, read the card and the photo at the same time
  const hint = format === 'photo' ? slugIdHint(slug) : null;
  const [card, early] = await Promise.all([cardBySlug(slug), hint ? readBin(`photos/${hint}/profile.jpg`) : null]);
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
    const buf = (hint === card.id && early) || (await readBin(`photos/${card.id}/profile.jpg`));
    if (!buf) return res.status(404).end();
    res.setHeader('Content-Type', 'image/jpeg');
    // the page links the photo with ?v=<updatedAt>, so a matching URL never changes: the visitor's browser may keep it
    // (private: never stored at the edge, so hiding or deleting the photo still applies at once for everyone else)
    if (String(req.query.v || '') === String(p.updatedAt || '')) res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
    return res.status(200).send(buf);
  }
  if (format === 'manifest') {
    const first = String(p.name || '').trim().split(/\s+/)[0] || 'Rennlli';
    res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
    return res.status(200).send(JSON.stringify({
      name: `${p.name} · Rennlli`, short_name: first, id: `/${slug}`, start_url: `/${slug}`, scope: `/${slug}`,
      display: 'standalone', background_color: '#141112', theme_color: '#141112', lang: p.lang, dir: p.lang === 'en' ? 'ltr' : 'rtl',
      icons: [{ src: '/assets/app-192.png', sizes: '192x192', type: 'image/png' }, { src: '/assets/app-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }],
    }));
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

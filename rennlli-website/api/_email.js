// Rennlli emails, sent through Resend (https://resend.com), in Arabic and English together; the subject and the first
// part in the person's phone language (Accept-Language when they signed up; else the language they used on rennlli.com).
//   welcomeEmail     right after someone registers interest (api/interest.js)
//   giftEmail        the launch gift (3 months free, 3 more for sharing), scheduled 30 minutes after signing up
//   activationEmail  right after someone publishes (activates) their digital card (api/cards.js)
//   composeEmail     any of these, or a new one, edited and sent from the admin page (api/velvet-turnip.js)
// Each one is a Rennlli-themed HTML email (logo, doodle, icons, orange button) with real text: the person's first
// name, a note from the founder, one link. A picture can be added from the admin page.
// Needs RESEND_API_KEY and MAIL_FROM (e.g. "Rennlli <hello@rennlli.com>"); optional REPLY_TO.
// Files in /api that start with "_" are not deployed as endpoints.
import { OFFER } from './_gift-template.js';

import { FUN } from './_fun.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const { months, bonusMonths, shareTarget } = OFFER;
const L = (lang) => (lang === 'en' ? 'en' : 'ar');
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';

// ---------- the texts ({name} = first name, {link} = the link; edit them here or per send in the admin page) ----------
const SIGN = { ar: 'تحياتي،\nمحمد طوالبه\nمؤسس رنلّي', en: 'Best,\nMohammad Tawallbeh\nFounder, Rennlli' };
export const TEMPLATES = {
  welcome: {
    link: '/#try',
    subject: { ar: 'أهلاً فيك برنلّي', en: 'Welcome to Rennlli' },
    body: {
      ar: `مرحبا {name}،\n\nشكراً إنك سجّلت اهتمامك برنلّي. صرت من أوائل الناس على قائمتنا، وأول ما ينزل التطبيق رح تكون أول من يعرف.\n\nلحد ذلك الوقت، فيك تجرّب البطاقة الرقمية وتصمّم بطاقتك من هون:\n{link}\n\nإذا عندك أي سؤال أو فكرة، رد على هالإيميل.\n\n${SIGN.ar}`,
      en: `Hi {name},\n\nThank you for registering your interest in Rennlli. You are one of the first on our list, and you will be the first to know when the app launches.\n\nMeanwhile, you can try the digital card and design yours here:\n{link}\n\nAny question or idea, just reply to this email.\n\n${SIGN.en}`,
    },
  },
  gift: {
    link: '/#try',
    subject: { ar: 'هديتك من رنلّي', en: 'Your gift from Rennlli' },
    body: {
      ar: `مرحبا {name}،\n\nزي ما وعدناك، إلك هدية: ${months} أشهر مجاناً أول ما ينزل تطبيق رنلّي، محفوظة على إيميلك هاد.\n\nصمّم بطاقتك من هون:\n{link}\n\n${SIGN.ar}`,
      en: `Hi {name},\n\nAs promised, here is your gift: ${months} months free when the Rennlli app launches, saved to this email address.\n\nDesign your card here:\n{link}\n\n${SIGN.en}`,
    },
  },
  activated: {
    link: '/',
    subject: { ar: 'بطاقتك على رنلّي جاهزة', en: 'Your Rennlli card is ready' },
    body: {
      ar: `مرحبا {name}،\n\nشكراً إنك فعّلت بطاقتك. هاد رابطها، شاركه بأي محادثة أو حطّه بالبايو:\n{link}\n\nعلى صفحة بطاقتك في كود QR: أي حدا بيصوّره بيحفظ رقمك فوراً، حتى بدون إنترنت. وفيك تضيفها على شاشة موبايلك.\n\nأي تعديل بتعمله بيوصل فوراً لكل اللي معهم بطاقتك.\n\n${SIGN.ar}`,
      en: `Hi {name},\n\nThank you for activating your card. Here is its link; share it in any chat or put it in your bio:\n{link}\n\nYour card page has a QR code: anyone who scans it saves your number straight away, even offline. You can also add it to your phone's home screen.\n\nAny change you make reaches everyone who has your card, straight away.\n\n${SIGN.en}`,
    },
  },
  custom: { link: '/', subject: { ar: '', en: '' }, body: { ar: `مرحبا {name}،\n\n\n\n${SIGN.ar}`, en: `Hi {name},\n\n\n\n${SIGN.en}` } },
};
// names shown in the admin page's template picker
TEMPLATES.welcome.title = 'الترحيب (تلقائي)'; TEMPLATES.gift.title = 'الهدية'; TEMPLATES.activated.title = 'تفعيل البطاقة (تلقائي)'; TEMPLATES.custom.title = 'إيميل جديد بنصّك';
// the playful Arabic picture emails (rennlli-email/_build/render-fun-emails.py); "hello" goes 30 minutes after the welcome
for (const [k, f] of Object.entries(FUN)) TEMPLATES[k] = { link: f.link, title: f.title, arOnly: true, subject: { ar: f.subject, en: '' }, body: { ar: f.body, en: '' } };
// the plain-letter version has no button, so its link goes in as a last line
TEMPLATES.hello.after = 'ملاحظة: احجز رابط بطاقتك قبل ما حدا ياخده 👇\n{link}';
const abs = (site, link) => (/^https?:/i.test(link) ? link : site + link);

// ---------- the look: the Rennlli theme (same colours, logo and doodle as the picture emails) ----------
// Real HTML text with small pictures (logo, icons, doodle), so the name and the text can change per person and per send.
// Both languages, one under the other: the phone's language first (its subject is what the notification shows).
const C = { ink: '#2F2629', paper: '#F7F2EB', sand: '#E4D3C1', card: '#CAB39E', umber: '#5E4E43', spark: '#EE7828', muted: '#8F7661' };
const FONT = "Tahoma,'Segoe UI',Arial,sans-serif";
const IMG = (process.env.EMAIL_IMG_BASE || 'https://rennlli.com') + '/assets/email';
const IMG_V = 4;
const CTA = {
  welcome: { ar: 'جرّب البطاقة', en: 'Try the card' }, gift: { ar: 'صمّم بطاقتك', en: 'Design your card' },
  activated: { ar: 'افتح بطاقتك', en: 'Open your card' }, custom: { ar: 'افتح', en: 'Open' },
};
const STEPS = {
  welcome: {
    ar: [['card', 'بطاقة وحدة لكل شي', 'كل معلوماتك برابط واحد، بالعربي والإنجليزي.'], ['qr', 'الـ QR بيحفظ رقمك', 'الناس بتمسح الكود وبتحفظ رقمك فوراً، حتى بدون إنترنت.'], ['wallet', 'دايماً بجيبتك', 'على Apple Wallet، جاهزة بأي وقت.']],
    en: [['card', 'One card for everything', 'All your details in one link, in Arabic and English.'], ['qr', 'A QR that saves your number', 'People scan it and save your number straight away, even offline.'], ['wallet', 'Always in your pocket', 'In Apple Wallet, ready whenever you need it.']],
  },
  activated: {
    ar: [['card', 'شارك رابطك', 'ابعته بأي محادثة، أو حطّه بالبايو وبالتوقيع.'], ['qr', 'خلّيهم يمسحوا الكود', 'الـ QR على صفحة بطاقتك، والناس بتحفظ رقمك بثانية.'], ['wallet', 'حطّها بالمحفظة', 'ضيفها على Apple Wallet أو على شاشة موبايلك.']],
    en: [['card', 'Share your link', 'Send it in any chat, or put it in your bio and signature.'], ['qr', 'Let them scan', 'The QR is on your card page; people save your number in a second.'], ['wallet', 'Add it to Wallet', 'Put it in Apple Wallet or on your phone’s home screen.']],
  },
};
const GIFT = {
  ar: { tag: 'هديتك', big: `${months}`, label: 'أشهر مجاناً', sub: 'أول ما ينزل التطبيق', more: `و+${bonusMonths} أشهر لما تشارك بطاقتك مع ${shareTarget} شخص` },
  en: { tag: 'Your gift', big: `${months}`, label: 'months free', sub: 'when the app launches', more: `and +${bonusMonths} more when you share your card with ${shareTarget} people` },
};

function stepsPanel(mode, l, dir) {
  const st = STEPS[mode] && STEPS[mode][l]; if (!st) return '';
  const side = dir === 'rtl' ? 'right' : 'left';
  const rows = st.map(([icon, head, sub], i) => `<tr><td style="padding:${i ? 16 : 0}px 0 0;"><table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td width="52" valign="top"><div style="width:44px;height:44px;border-radius:14px;background:${C.sand};text-align:center;"><img src="${IMG}/icon-${icon}.png?v=${IMG_V}" width="26" height="26" alt="" style="display:inline-block;margin-top:9px;border:0;"></div></td>
<td valign="top" style="padding-${side}:14px;text-align:${side};font-family:${FONT};"><div style="font-size:16px;line-height:24px;font-weight:bold;color:${C.paper};">${esc(head)}</div><div style="font-size:14px;line-height:22px;color:${C.card};">${esc(sub)}</div></td>
</tr></table></td></tr>`).join('');
  return `<div style="margin:6px 0 20px;background:${C.ink} url('${IMG}/doodle-ink.png?v=${IMG_V}') repeat;border-radius:18px;padding:24px 22px;"><table role="presentation" dir="${dir}" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></div>`;
}
function giftPanel(l, dir) {
  const g = GIFT[l];
  return `<div style="margin:6px 0 20px;background:${C.sand};border-radius:18px;padding:22px 22px;text-align:center;font-family:${FONT};color:${C.ink};">
<span style="display:inline-block;background:${C.ink};color:${C.paper};font-size:12px;line-height:22px;font-weight:bold;padding:0 12px;border-radius:11px;">${esc(g.tag)}</span>
<div dir="${dir}" style="padding-top:6px;"><span dir="ltr" style="font-size:48px;line-height:58px;font-weight:bold;">${esc(g.big)}</span> <span style="font-size:22px;line-height:30px;font-weight:bold;">${esc(g.label)}</span></div>
<div style="font-size:14px;line-height:22px;color:${C.umber};">${esc(g.sub)}</div>
<div style="padding-top:8px;font-size:14px;line-height:22px;font-weight:bold;color:${C.ink};">${esc(g.more)}</div></div>`;
}
const button = (href, label, dir) => `<table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0" style="margin:4px auto 20px;"><tr><td bgcolor="${C.spark}" style="border-radius:14px;"><a href="${esc(href)}" target="_blank" dir="${dir}" style="display:inline-block;padding:0 30px;line-height:50px;font-family:${FONT};font-size:17px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:14px;">${esc(label)} ${dir === 'rtl' ? '&#8598;' : '&#8599;'}</a></td></tr></table>`;

function section(mode, l, body, link, img) {
  const dir = l === 'en' ? 'ltr' : 'rtl', align = dir === 'rtl' ? 'right' : 'left';
  const t = body.includes('{link}') ? body : `${body}\n\n{link}`;
  const paras = t.split(/\n{2,}/);
  const sign = SIGN[l];
  const out = [];
  paras.forEach((p, i) => {
    if (i === 0) { out.push(`<div style="font-family:${FONT};font-size:22px;line-height:32px;font-weight:bold;color:${C.ink};margin:0 0 14px;">${esc(p).replace(/\n/g, '<br>')}</div>`); if (img) out.push(`<a href="${esc(link)}" target="_blank"><img src="${esc(img.url)}" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:16px;margin:0 0 18px;"></a>`); return; }
    if (p.trim() === sign) { const [bye, ...who] = p.split('\n'); out.push(`<div style="font-family:${FONT};padding-top:6px;"><div style="font-size:15px;line-height:24px;color:${C.umber};">${esc(bye)}</div><div style="font-size:17px;line-height:26px;font-weight:bold;color:${C.ink};">${who.map(esc).join('<br>')}</div></div>`); return; }
    const lines = p.split('\n'), txt = lines.filter((x) => x.trim() !== '{link}').join('\n');
    if (txt.trim()) out.push(`<p style="margin:0 0 14px;font-family:${FONT};font-size:16px;line-height:27px;color:${C.umber};">${esc(txt).replace(/\n/g, '<br>').replace('{link}', `<a href="${esc(link)}" style="color:${C.spark};">${esc(link.replace(/^https?:\/\//, ''))}</a>`)}</p>`);
    if (lines.some((x) => x.trim() === '{link}')) out.push(button(link, CTA[mode][l], dir));
    // the theme panel goes after the first paragraph of text
    if (i === 1) out.push(mode === 'gift' ? giftPanel(l, dir) : stepsPanel(mode, l, dir));
  });
  return {
    html: `<div dir="${dir}" lang="${l}" style="text-align:${align};">\n${out.join('\n')}\n</div>`,
    text: t.replace('{link}', link),
  };
}
// The welcome, gift and activation emails are the designed pictures (rennlli-email/_build), one per language:
// the phone's language first, then the other. Above each, the greeting line written in the admin page ("مرحبا محمد،").
const PICS = { welcome: { ar: [600, 1089], en: [600, 1085] }, gift: { ar: [600, 1235], en: [600, 1249] }, activated: { ar: [600, 1247], en: [600, 1338] } };
for (const [k, f] of Object.entries(FUN)) PICS[k] = { ar: f.size };
const PIC_V = 8;
function pictureLetter({ mode, lang, subject, bodies, link, unsubscribeUrl }) {
  const order = [lang, lang === 'en' ? 'ar' : 'en'].filter((l) => PICS[mode][l] && bodies[l]);
  const blocks = order.map((l) => {
    const dir = l === 'en' ? 'ltr' : 'rtl', [w, h] = PICS[mode][l];
    const hi = String(bodies[l] || '').split(/\n{2,}/)[0].trim();
    return `${hi ? `<table role="presentation" class="pic" width="600" align="center" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:100%;margin:0 auto;"><tr><td dir="${dir}" style="padding:0 6px 12px;text-align:${dir === 'rtl' ? 'right' : 'left'};font-family:${FONT};font-size:18px;line-height:28px;font-weight:bold;color:${C.ink};">${esc(hi).replace(/\n/g, '<br>')}</td></tr></table>` : ''}
<a href="${esc(link)}" target="_blank" style="text-decoration:none;"><img class="pic" src="${IMG}/${mode}-${l}.png?v=${PIC_V}" width="${w}" height="${h}" alt="${esc(String(bodies[l] || '').replace(/\{link\}/g, '').replace(/\s+/g, ' ').trim().slice(0, 400))}" style="display:block;width:600px;max-width:100%;height:auto;border:0;border-radius:20px;margin:0 auto;color:${C.ink};font-family:${FONT};font-size:16px;"></a>`;
  });
  const html = `<!doctype html>
<html lang="${lang}" dir="${lang === 'en' ? 'ltr' : 'rtl'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{border:0;outline:none;text-decoration:none}@media (max-width:620px){.pic{width:100%!important}}</style></head>
<body style="margin:0;padding:0;background:${C.sand};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.sand}" style="background:${C.sand};"><tr><td align="center" style="padding:24px 12px 28px;">
${blocks.join(`
<div style="height:36px;line-height:36px;font-size:1px;">&nbsp;</div>
`)}
${unsubscribeUrl ? `<p style="margin:18px 0 0;font-family:${FONT};font-size:11px;line-height:16px;"><a href="${esc(unsubscribeUrl)}" style="color:${C.muted};text-decoration:underline;">إلغاء الاشتراك · Unsubscribe</a></p>` : ''}
</td></tr></table>
</body></html>`;
  const text = order.map((l) => String(bodies[l] || '').replace('{link}', link)).join('\n\n———\n\n') + (unsubscribeUrl ? `\n\nإلغاء الاشتراك · Unsubscribe: ${unsubscribeUrl}` : '');
  return { subject, html, text };
}

// ---------- the automatic emails: a plain personal letter (no pictures, no buttons, one link) ----------
// Gmail puts designed picture emails under "Promotions"; a short text letter is what reaches "Primary".
function plainLetter({ lang, subject, bodies, link, unsubscribeUrl }) {
  const order = [lang, lang === 'en' ? 'ar' : 'en'].filter((l) => bodies[l]);
  const linkify = (s) => esc(s).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" style="color:#1a5fb4;">${u}</a>`).replace(/\n/g, '<br>');
  const part = (l) => `<div dir="${l === 'en' ? 'ltr' : 'rtl'}" style="text-align:${l === 'en' ? 'left' : 'right'};">${
    String(bodies[l]).replace(/\{link\}/g, link).split(/\n{2,}/).map((p) => `<p style="margin:0 0 14px;">${linkify(p)}</p>`).join('')}</div>`;
  const unsub = unsubscribeUrl ? `<p style="margin:22px 0 0;font-size:12px;color:#888;" dir="rtl">ما بدك إيميلات منّا؟ <a href="${esc(unsubscribeUrl)}" style="color:#888;">إلغاء الاشتراك</a> · <a href="${esc(unsubscribeUrl)}" style="color:#888;">Unsubscribe</a></p>` : '';
  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.7;color:#222;">
${order.map(part).join('<p style="margin:8px 0 22px;color:#bbb;text-align:center;">———</p>')}
${unsub}
</body></html>`;
  const text = order.map((l) => String(bodies[l]).replace(/\{link\}/g, link)).join('\n\n———\n\n') + (unsubscribeUrl ? `\n\nإلغاء الاشتراك · Unsubscribe: ${unsubscribeUrl}` : '');
  return { subject, html, text };
}

function letter({ mode, lang, subject, bodies, link, img, unsubscribeUrl }) {
  if (PICS[mode] && !img) return pictureLetter({ mode, lang, subject, bodies, link, unsubscribeUrl });
  const order = [lang, lang === 'en' ? 'ar' : 'en'].filter((l) => bodies[l]);
  const parts = order.map((l, i) => section(mode, l, bodies[l], link, i === 0 ? img : null));
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  const unsub = unsubscribeUrl ? `<div style="padding-top:12px;font-size:11px;line-height:18px;"><a href="${esc(unsubscribeUrl)}" style="color:#A8998C;text-decoration:underline;">إلغاء الاشتراك · Unsubscribe</a></div>` : '';
  const lg = lang === 'en' ? ['en', 112, 122] : ['ar', 92, 136];
  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>${esc(subject)}</title>
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{border:0;outline:none;text-decoration:none}@media (max-width:620px){.wrap{width:100%!important}.pad{padding:30px 22px 26px!important}}</style></head>
<body style="margin:0;padding:0;background:${C.sand};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${C.sand}" style="background:${C.sand};"><tr><td align="center" style="padding:24px 12px 28px;">
<table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;">
<tr><td align="center" bgcolor="${C.ink}" style="background:${C.ink} url('${IMG}/doodle-ink.png?v=${IMG_V}') repeat;border-radius:20px 20px 0 0;padding:30px 24px 26px;">
<img src="${IMG}/header-logo-${lg[0]}.png?v=${IMG_V}" width="${lg[1]}" height="${lg[2]}" alt="Rennlli · رنلّي" style="display:block;margin:0 auto;width:${lg[1]}px;height:${lg[2]}px;color:${C.paper};font-family:${FONT};font-size:20px;">
</td></tr>
<tr><td class="pad" bgcolor="${C.paper}" style="background:${C.paper};padding:36px 40px 30px;">
${parts.map((p) => p.html).join(`\n<div style="height:1px;background:${C.sand};margin:30px 0 30px;line-height:1px;font-size:1px;">&nbsp;</div>\n`)}
</td></tr>
<tr><td align="center" bgcolor="${C.ink}" style="background:${C.ink};border-radius:0 0 20px 20px;padding:24px 24px 26px;font-family:${FONT};">
<img src="${IMG}/footer-logo.png?v=${IMG_V}" width="68" alt="Rennlli" style="display:block;margin:0 auto;width:68px;height:auto;">
<div style="padding-top:12px;font-size:12px;line-height:20px;"><a href="https://rennlli.com" style="color:#A8998C;text-decoration:none;">rennlli.com</a></div>
${unsub}
</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = parts.map((p) => p.text).join('\n\n———\n\n') + (unsubscribeUrl ? `\n\nإلغاء الاشتراك · Unsubscribe: ${unsubscribeUrl}` : '');
  return { subject, html, text };
}

// c = { mode: a TEMPLATES key, subject: { ar, en }, body: { ar, en }, link, image: { url, w, h } }
// The subject (what the notification shows) is always Arabic; lang = the person's phone language: its text comes first. Empty fields take the template's
// text; in a new (custom) email a language left as the bare template is skipped. {name} = first name (or nothing).
export function composeEmail(c, { name, lang, unsubscribeUrl, link, site = 'https://rennlli.com', plain = false }) {
  const l = L(lang), mode = TEMPLATES[c.mode] ? c.mode : 'custom', t = TEMPLATES[mode], f = firstName(name);
  const fill = (s) => s.replace(/[  ]?\{name\}/g, (m) => (f ? m.replace('{name}', f) : '')).trim();
  // in the text the name is isolated, so an Arabic name in English text (or the reverse) keeps the comma in place
  const fillB = (s) => s.replace(/[ \u00a0]?\{name\}/g, (m) => (f ? m.replace('{name}', '\u2068' + f + '\u2069') : '')).trim();
  const pick = (o, x) => String((o && o[x]) || '').trim();
  const subject = fill(pick(c.subject, 'ar') || pick(t.subject, 'ar') || pick(c.subject, 'en') || pick(t.subject, 'en') || 'رنلّي');
  const bodies = {};
  for (const x of ['ar', 'en']) {
    const own = pick(c.body, x);
    if (mode === 'custom' && (!own || own === t.body[x].trim())) continue;
    bodies[x] = fillB(own || t.body[x]);
    if (plain && bodies[x] && !bodies[x].includes('{link}') && t.after && x === 'ar') bodies[x] += '\n\n' + t.after;
  }
  const href = String(link || c.link || '').trim() || abs(site, t.link);
  if (plain) return { lang: l, ...plainLetter({ lang: l, subject, bodies, link: href, unsubscribeUrl }) };
  return { lang: l, ...letter({ mode, lang: l, subject, bodies, link: href, img: c.image && c.image.url ? c.image : null, unsubscribeUrl }) };
}

// the automatic ones are plain letters; the admin page sends the picture versions
export const welcomeEmail = ({ name, lang, unsubscribeUrl, site }) => composeEmail({ mode: 'welcome' }, { name, lang, unsubscribeUrl, site, plain: true });
export const giftEmail = ({ name, lang, unsubscribeUrl, site }) => composeEmail({ mode: 'gift' }, { name, lang, unsubscribeUrl, site });
export const helloEmail = ({ name, lang, unsubscribeUrl, site }) => composeEmail({ mode: 'hello' }, { name, lang, unsubscribeUrl, site, plain: true });
export const activationEmail = ({ name, lang, cardUrl }) => composeEmail({ mode: 'activated' }, { name, lang, link: cardUrl, plain: true });


// ---------- sending ----------
export const mailReady = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

// one email through Resend; idempotencyKey stops a retry from sending it twice. true when Resend accepted it.
// scheduledAt: an ISO time to send later (Resend keeps it until then). Returns the Resend email id (truthy) or false.
// lang: the language of the subject; the sender name matches it, so the phone's notification reads in one language
// the sender name is always Arabic, like the subject (the notification); quoted because it has "!" in it
const FROM_NAME = 'يا مرحبا من رنلّي !';
export function fromFor() {
  const raw = String(process.env.MAIL_FROM || '');
  const m = raw.match(/<([^>]+)>/), addr = m ? m[1] : raw.trim();
  return `"${FROM_NAME}" <${addr}>`;
}
export async function sendMail({ to, subject, html, text, headers, tag, idempotencyKey, replyTo, attachments, scheduledAt, lang }) {
  if (!mailReady()) return false;
  const payload = { from: fromFor(lang), to: [to], subject, html, text };
  if (headers) payload.headers = headers;
  if (tag) payload.tags = [{ name: 'type', value: tag }];
  if (attachments) payload.attachments = attachments;
  const reply = replyTo || process.env.REPLY_TO;
  if (reply) payload.reply_to = reply;
  if (scheduledAt) payload.scheduled_at = scheduledAt;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) { console.error(`email (${tag || 'mail'}) rejected`, r.status, (await r.text().catch(() => '')).slice(0, 300)); return false; }
  const j = await r.json().catch(() => ({}));
  return j.id || true;
}
// a scheduled email that should not go out any more (e.g. the person unsubscribed first)
export async function cancelMail(id) {
  if (!mailReady() || !id || id === true) return false;
  const r = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}/cancel`, {
    method: 'POST', headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` }, signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  return !!(r && r.ok);
}

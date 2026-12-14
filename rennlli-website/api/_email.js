// Rennlli emails, sent through Resend (https://resend.com). Picture-only: each email is one image
// (Arabic or English, by the language the person used on rennlli.com) that links to the site.
//   welcomeEmail     right after someone registers interest (api/interest.js)
//   activationEmail  right after someone publishes (activates) their digital card (api/cards.js)
// The pictures live in /assets/email and are drawn by rennlli-email/_build:
//   render-gift-image.py       -> welcome-ar.png / welcome-en.png
//   render-activated-image.py  -> activated-ar.png / activated-en.png (and copies all four into /assets/email)
// After changing a picture, bump IMG_VERSION so mail apps don't show a cached copy.
// Needs RESEND_API_KEY and MAIL_FROM (e.g. "Rennlli <hello@rennlli.com>"); optional REPLY_TO.
// Files in /api that start with "_" are not deployed as endpoints.
import { OFFER } from './_gift-template.js';

const IMG_VERSION = 2;
// pictures must load from the public site even when testing locally
const IMG_BASE = (process.env.EMAIL_IMG_BASE || 'https://rennlli.com') + '/assets/email';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const { months, bonusMonths, shareTarget } = OFFER;
const L = (lang) => (lang === 'en' ? 'en' : 'ar');

// one picture, centred on sand, linked; the alt text says the same thing for people with images off
function imageEmail({ lang, title, preheader, img, width, height, alt, href, footer }) {
  const dir = lang === 'en' ? 'ltr' : 'rtl';
  return `<!doctype html>
<html lang="${lang}" dir="${dir}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(title)}</title>
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%}img{border:0;outline:none;text-decoration:none;display:block}@media (max-width:620px){.pic{width:100%!important}}</style>
</head>
<body style="margin:0;padding:0;background:#E4D3C1;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all;">${esc(preheader)}&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#E4D3C1" style="background:#E4D3C1;">
<tr><td align="center" style="padding:24px 12px 28px;">
<a href="${esc(href)}" target="_blank" style="text-decoration:none;"><img class="pic" src="${esc(img)}" width="${width}" height="${height}" alt="${esc(alt)}" style="display:block;width:600px;max-width:100%;height:auto;border:0;border-radius:20px;color:#2F2629;font-family:Tahoma,Arial,sans-serif;font-size:16px;"></a>
${footer || ''}
</td></tr>
</table>
</body>
</html>`;
}

// ---------- 1. welcome: after registering interest ----------
export const SUBJECTS = {
  ar: `شكراً لاهتمامك برنلّي، هديتك ${months} أشهر مجاناً`,
  en: `Thanks for your interest in Rennlli: ${months} months free, on us`,
};
const WELCOME_ALT = {
  ar: `شكراً لأنك سجّلت اهتمامك برنلّي. هديتك: ${months} أشهر مجاناً أول ما ينزل التطبيق، و${bonusMonths} أشهر ثانيين لما تشارك بطاقتك مع ${shareTarget} شخص.`,
  en: `Thank you for registering your interest in Rennlli. Your gift: ${months} months free at launch, and ${bonusMonths} more when you share your card with ${shareTarget} people.`,
};
const WELCOME_SIZE = { ar: [600, 1103], en: [600, 1117] };

export function welcomeEmail({ lang, unsubscribeUrl, site = 'https://rennlli.com' }) {
  const l = L(lang);
  const [w, h] = WELCOME_SIZE[l];
  // the one bit of text: the unsubscribe link (mail providers expect it on signup emails)
  const footer = `<p style="margin:16px 0 0;font-family:Tahoma,Arial,sans-serif;font-size:11px;line-height:16px;"><a href="${esc(unsubscribeUrl)}" style="color:#8F7661;text-decoration:underline;">${l === 'en' ? 'Unsubscribe' : 'إلغاء الاشتراك'}</a></p>`;
  const html = imageEmail({
    lang: l, title: SUBJECTS[l], preheader: WELCOME_ALT[l], img: `${IMG_BASE}/welcome-${l}.png?v=${IMG_VERSION}`,
    width: w, height: h, alt: WELCOME_ALT[l], href: `${site}/#try`, footer,
  });
  // plain-text part: unseen in normal mail apps, but it helps the email land in the inbox
  const text = `${WELCOME_ALT[l]}\n\n${site}\n\n${l === 'en' ? 'Unsubscribe' : 'إلغاء الاشتراك'}: ${unsubscribeUrl}`;
  return { subject: SUBJECTS[l], html, text };
}

// ---------- 2. activation: after publishing a digital card ----------
export const ACTIVATION_SUBJECTS = {
  ar: 'بطاقتك على رنلّي صارت جاهزة، شكراً لأنك فعّلتها',
  en: 'Your Rennlli card is live. Thank you for activating it',
};
const ACTIVATION_ALT = {
  ar: `شكراً لأنك فعّلت بطاقتك على رنلّي. شارك رابطك، خلّي الناس يمسحوا الكود، وحطّها بالمحفظة. وشارك بطاقتك مع ${shareTarget} شخص وبنضيفلك ${bonusMonths} أشهر مجاناً.`,
  en: `Thank you for activating your Rennlli card. Share your link, let people scan your QR, and add it to Wallet. Share it with ${shareTarget} people and we add ${bonusMonths} months free.`,
};
const ACTIVATION_SIZE = { ar: [600, 1227], en: [600, 1318] };

export function activationEmail({ lang, cardUrl }) {
  const l = L(lang);
  const [w, h] = ACTIVATION_SIZE[l];
  const html = imageEmail({
    lang: l, title: ACTIVATION_SUBJECTS[l], preheader: ACTIVATION_ALT[l], img: `${IMG_BASE}/activated-${l}.png?v=${IMG_VERSION}`,
    width: w, height: h, alt: ACTIVATION_ALT[l], href: cardUrl,
  });
  const text = `${ACTIVATION_ALT[l]}\n\n${cardUrl}`;
  return { subject: ACTIVATION_SUBJECTS[l], html, text };
}

// ---------- sending ----------
export const mailReady = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

// one email through Resend; idempotencyKey stops a retry from sending it twice. true when Resend accepted it.
export async function sendMail({ to, subject, html, text, headers, tag, idempotencyKey, replyTo, attachments }) {
  if (!mailReady()) return false;
  const payload = { from: process.env.MAIL_FROM, to: [to], subject, html, text };
  if (headers) payload.headers = headers;
  if (tag) payload.tags = [{ name: 'type', value: tag }];
  if (attachments) payload.attachments = attachments;
  const reply = replyTo || process.env.REPLY_TO;
  if (reply) payload.reply_to = reply;
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(10000),
  });
  if (!r.ok) console.error(`email (${tag || 'mail'}) rejected`, r.status, (await r.text().catch(() => '')).slice(0, 300));
  return r.ok;
}

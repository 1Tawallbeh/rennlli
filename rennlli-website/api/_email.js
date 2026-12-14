// Rennlli emails, sent through Resend (https://resend.com), in the person's language (the one they used on rennlli.com).
//   welcomeEmail     right after someone registers interest (api/interest.js)
//   giftEmail        the launch gift (3 months free, 3 more for sharing), scheduled 30 minutes after signing up
//   activationEmail  right after someone publishes (activates) their digital card (api/cards.js)
//   composeEmail     any of these, or a new one, edited and sent from the admin page (api/velvet-turnip.js)
// They are written like a personal letter from the founder: plain text, the person's first name, one link,
// no big picture. Gmail puts picture-heavy, designed emails in the Promotions tab (no notification);
// a short personal note lands in Primary far more often. A picture can still be added from the admin page.
// Needs RESEND_API_KEY and MAIL_FROM (e.g. "Rennlli <hello@rennlli.com>"); optional REPLY_TO.
// Files in /api that start with "_" are not deployed as endpoints.
import { OFFER } from './_gift-template.js';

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
      ar: `مرحبا {name}،\n\nزي ما وعدناك، إلك هدية: ${months} أشهر مجاناً أول ما ينزل تطبيق رنلّي، محفوظة على إيميلك هاد.\n\nوإذا شاركت بطاقتك مع ${shareTarget} شخص، بنضيفلك ${bonusMonths} أشهر كمان.\n\nصمّم بطاقتك من هون:\n{link}\n\n${SIGN.ar}`,
      en: `Hi {name},\n\nAs promised, here is your gift: ${months} months free when the Rennlli app launches, saved to this email address.\n\nShare your card with ${shareTarget} people and we add ${bonusMonths} more months.\n\nDesign your card here:\n{link}\n\n${SIGN.en}`,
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

// a plain letter: white page, normal text, one link written out, the unsubscribe line small at the end
function letter({ lang, subject, body, link, img, unsubscribeUrl }) {
  const dir = lang === 'en' ? 'ltr' : 'rtl', align = dir === 'rtl' ? 'right' : 'left';
  const linkHtml = `<a href="${esc(link)}" style="color:#1a5fb4;">${esc(link.replace(/^https?:\/\//, ''))}</a>`;
  let text = body.includes('{link}') ? body : `${body}\n\n{link}`;
  const paras = text.split(/\n{2,}/).map((p) => `<p style="margin:0 0 16px;">${esc(p).replace(/\n/g, '<br>').replace('{link}', linkHtml)}</p>`);
  const pic = img ? `<p style="margin:0 0 16px;"><a href="${esc(link)}"><img src="${esc(img.url)}" width="${Math.min(560, img.w || 560)}" alt="" style="display:block;width:100%;max-width:560px;height:auto;border:0;"></a></p>` : '';
  // the picture goes after the first paragraph (the greeting)
  if (pic) paras.splice(Math.min(1, paras.length), 0, pic);
  const unsub = unsubscribeUrl ? `<p style="margin:28px 0 0;font-size:12px;color:#888;">${lang === 'en' ? 'Don’t want these emails?' : 'ما بدك هالإيميلات؟'} <a href="${esc(unsubscribeUrl)}" style="color:#888;">${lang === 'en' ? 'Unsubscribe' : 'إلغاء الاشتراك'}</a></p>` : '';
  const html = `<!doctype html>
<html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(subject)}</title></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div dir="${dir}" style="max-width:560px;margin:0 auto;padding:20px 16px;font-family:Tahoma,Arial,sans-serif;font-size:15px;line-height:1.7;color:#222222;text-align:${align};">
${paras.join('\n')}
${unsub}
</div>
</body></html>`;
  text = text.replace('{link}', link) + (unsubscribeUrl ? `\n\n${lang === 'en' ? 'Unsubscribe' : 'إلغاء الاشتراك'}: ${unsubscribeUrl}` : '');
  return { subject, html, text };
}

// c = { mode: 'welcome' | 'gift' | 'activated' | 'custom', subject: { ar, en }, body: { ar, en }, link, image: { url, w, h } }
// Anything left empty takes the template's text. {name} becomes the person's first name (or nothing).
export function composeEmail(c, { name, lang, unsubscribeUrl, link, site = 'https://rennlli.com' }) {
  const l = L(lang), mode = TEMPLATES[c.mode] ? c.mode : 'custom', t = TEMPLATES[mode], f = firstName(name);
  const fill = (s) => s.replace(/[ \u00a0]?\{name\}/g, (m) => (f ? m.replace('{name}', f) : '')).trim();
  const pick = (o) => String((o && (o[l] || o[l === 'en' ? 'ar' : 'en'])) || '').trim();
  const subject = fill(pick(c.subject) || pick(t.subject) || 'Rennlli');
  const body = fill(pick(c.body) || pick(t.body));
  const href = String(link || c.link || '').trim() || site + t.link;
  return letter({ lang: l, subject, body, link: href, img: c.image && c.image.url ? c.image : null, unsubscribeUrl });
}

export const welcomeEmail = ({ name, lang, unsubscribeUrl, site }) => composeEmail({ mode: 'welcome' }, { name, lang, unsubscribeUrl, site });
export const giftEmail = ({ name, lang, unsubscribeUrl, site }) => composeEmail({ mode: 'gift' }, { name, lang, unsubscribeUrl, site });
export const activationEmail = ({ name, lang, cardUrl }) => composeEmail({ mode: 'activated' }, { name, lang, link: cardUrl });


// ---------- sending ----------
export const mailReady = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);

// one email through Resend; idempotencyKey stops a retry from sending it twice. true when Resend accepted it.
// scheduledAt: an ISO time to send later (Resend keeps it until then). Returns the Resend email id (truthy) or false.
export async function sendMail({ to, subject, html, text, headers, tag, idempotencyKey, replyTo, attachments, scheduledAt }) {
  if (!mailReady()) return false;
  const payload = { from: process.env.MAIL_FROM, to: [to], subject, html, text };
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

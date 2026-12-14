// A 6-digit code emailed to confirm an address before a card uses it (publishing, or changing the card's email).
// otp/<email key>.json = { hash, exp, tries, sent: [times] }. Only a hash of the code is stored.
// Codes last 10 minutes and allow 5 wrong tries; at most one email a minute and 5 an hour per address.
import { randomInt, createHash, timingSafeEqual } from 'node:crypto';
import { readJSON, writeJSON, removePrefix, emailKey, SITE } from './_store.js';
import { composeEmail, sendMail, mailReady } from './_email.js';

const TTL = 10 * 60 * 1000, MAX_TRIES = 5, GAP = 60 * 1000, PER_HOUR = 5;
const hashOf = (key, code) => createHash('sha256').update(`${key}.${code}`).digest('hex');
const pathOf = (email) => `otp/${emailKey(email)}.json`;

// -> { ok: true } | { error: 'mail' | 'otp-wait' }
export async function sendOtp(email, { lang, name } = {}) {
  if (!mailReady()) return { error: 'mail' };
  const e = String(email).trim().toLowerCase(), key = emailKey(e), now = Date.now();
  const prev = await readJSON(pathOf(e));
  const sent = ((prev && prev.sent) || []).filter((t) => now - t < 3600 * 1000);
  if ((sent.length && now - sent[sent.length - 1] < GAP) || sent.length >= PER_HOUR) {
    return { error: 'otp-wait', wait: sent.length >= PER_HOUR ? Math.ceil((sent[0] + 3600 * 1000 - now) / 60000) * 60 : Math.ceil((GAP - (now - sent[sent.length - 1])) / 1000) };
  }
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  const T = {
    subject: { ar: `رمز تأكيد رنلّي: ${code}`, en: `Your Rennlli code: ${code}` },
    body: {
      ar: `مرحبا {name}،\n\nرمز تأكيد إيميلك على رنلّي:\n${code}\n\nاكتبه بصفحة بطاقتك عشان تكمّل. الرمز شغّال لمدة 10 دقايق.\n\nإذا ما طلبته إنت، تجاهل هالإيميل.\n\nتحياتي،\nمحمد طوالبه\nمؤسس رنلّي`,
      en: `Hi {name},\n\nYour Rennlli email code:\n${code}\n\nType it on your card page to carry on. It works for 10 minutes.\n\nIf you didn't ask for it, ignore this email.\n\nBest,\nMohammad Tawallbeh\nFounder, Rennlli`,
    },
  };
  const m = composeEmail({ mode: 'custom', ...T, link: SITE }, { name, lang, link: SITE, site: SITE, plain: true });
  const ok = await sendMail({ to: e, subject: m.subject, html: m.html, text: m.text, lang: m.lang, tag: 'card_otp', idempotencyKey: `otp-${key}-${now}` }).catch(() => false);
  if (!ok) return { error: 'mail' };
  await writeJSON(pathOf(e), { hash: hashOf(key, code), exp: now + TTL, tries: 0, sent: [...sent, now] });
  return { ok: true };
}

// -> null when the code is right (and used up), else 'otp' | 'otp-expired' | 'otp-tries'
export async function checkOtp(email, code) {
  const e = String(email).trim().toLowerCase(), key = emailKey(e);
  const rec = await readJSON(pathOf(e));
  if (!rec || !rec.hash || Date.now() > rec.exp) return 'otp-expired';
  if (rec.tries >= MAX_TRIES) return 'otp-tries';
  const c = String(code || '').replace(/\D/g, '');
  const a = Buffer.from(hashOf(key, c)), b = Buffer.from(rec.hash);
  if (c.length !== 6 || a.length !== b.length || !timingSafeEqual(a, b)) {
    rec.tries = (rec.tries || 0) + 1; await writeJSON(pathOf(e), rec);
    return rec.tries >= MAX_TRIES ? 'otp-tries' : 'otp';
  }
  // used: keep the send times (for the hourly limit) but not the code
  await writeJSON(pathOf(e), { sent: rec.sent || [] });
  return null;
}
export const forgetOtp = (email) => removePrefix(pathOf(String(email).trim().toLowerCase()));

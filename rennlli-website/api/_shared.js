// Shared helpers for the signup endpoints. Files in /api that start with "_" are not deployed as endpoints.
import { get, put } from '@vercel/blob';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

export const SITE = process.env.SITE_URL || 'https://rennlli.com';

export function idFor(email) {
  return createHash('sha256').update(String(email).toLowerCase()).digest('hex').slice(0, 32);
}

// unsubscribe links are signed so nobody can unsubscribe someone else by guessing
export function unsubToken(id) {
  const secret = process.env.UNSUB_SECRET;
  if (!secret) return '';
  return createHmac('sha256', secret).update(id).digest('hex').slice(0, 32);
}
export function validToken(id, token) {
  const want = unsubToken(id);
  if (!want || typeof token !== 'string' || token.length !== want.length) return false;
  return timingSafeEqual(Buffer.from(want), Buffer.from(token));
}
export function unsubUrl(id) {
  return `${SITE}/api/unsubscribe?e=${id}&t=${unsubToken(id)}`;
}

export async function readRecord(id) {
  try {
    const r = await get(`interest/${id}.json`, { access: 'private', useCache: false });
    if (!r || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch {
    return null;
  }
}
export async function writeRecord(id, record) {
  await put(`interest/${id}.json`, JSON.stringify(record, null, 2), {
    access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
  });
}

export async function toSheet(record) {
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

// The phone's (browser's) language, from the Accept-Language header: 'ar', 'en' or null.
// Emails carry both languages; the subject (what the phone's notification shows) and the first part are in this one.
export function phoneLang(req) {
  const first = String((req && req.headers && req.headers['accept-language']) || '').split(',')[0].trim().toLowerCase();
  return first.startsWith('ar') ? 'ar' : first.startsWith('en') ? 'en' : null;
}
export const mailLang = (r) => (r && (r.deviceLang || r.lang)) || 'ar';

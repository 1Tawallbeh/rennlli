// GET /api/mail-image?id=<hex>.<png|jpg>: a picture uploaded in the admin page for an email.
// Public on purpose: mail apps load it when the email is opened. Names are random, so they can't be guessed.
import { readBin } from './_store.js';

export default async function handler(req, res) {
  const id = String((req.query && req.query.id) || '');
  const m = id.match(/^([a-f0-9]{24})\.(png|jpg)$/);
  if (!m || (req.method !== 'GET' && req.method !== 'HEAD')) return res.status(404).end();
  const buf = await readBin(`mailimg/${id}`);
  if (!buf) return res.status(404).end();
  res.setHeader('Content-Type', m[2] === 'png' ? 'image/png' : 'image/jpeg');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  return res.status(200).send(buf);
}

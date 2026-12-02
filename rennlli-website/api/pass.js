// /api/pass?id=&exp=&sig= — the signed .pkpass for a card. Only reachable through a short-lived link that the
// card's owner gets from /api/cards?action=pass-link. Safari on iPhone/Mac opens Apple's "Add to Wallet" sheet.
import { getCard, checkLink } from './_store.js';
import { buildPkpass, isConfigured } from './_pass.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') return res.status(405).end();
  const { id, exp, sig } = req.query || {};
  if (!isConfigured()) return res.status(503).json({ status: 'setup_pending' });
  if (!/^[a-f0-9]{32}$/.test(String(id || '')) || !checkLink(String(id), exp, String(sig || ''))) return res.status(403).json({ error: 'link' });
  const card = await getCard(String(id));
  if (!card) return res.status(404).json({ error: 'card' });
  try {
    const buf = await buildPkpass(card);
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader('Content-Disposition', `attachment; filename="rennlli-${card.slug}.pkpass"`);
    res.setHeader('Last-Modified', new Date(card.updatedAt).toUTCString());
    return res.status(200).send(buf);
  } catch (e) {
    console.error('pass: build failed', e && e.message);
    return res.status(500).json({ error: 'build' });
  }
}

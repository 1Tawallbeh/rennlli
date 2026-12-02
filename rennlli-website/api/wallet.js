// Apple Wallet pass web service (https://rennlli.com/wallet/v1/...), rewritten here by vercel.json.
//   POST   /v1/devices/{device}/registrations/{passTypeId}/{serial}   register for updates   (Authorization: ApplePass <token>)
//   DELETE /v1/devices/{device}/registrations/{passTypeId}/{serial}   unregister             (Authorization: ApplePass <token>)
//   GET    /v1/devices/{device}/registrations/{passTypeId}?passesUpdatedSince=<tag>   which passes changed
//   GET    /v1/passes/{passTypeId}/{serial}                          latest signed pass     (Authorization: ApplePass <token>)
//   POST   /v1/log                                                    device error log
import { timingSafeEqual } from 'node:crypto';
import { getCard } from './_store.js';
import { walletConfig, buildPkpass } from './_pass.js';
import { register, unregister, serialsForDevice } from './_wallet-sync.js';

const DEVICE = /^[A-Za-z0-9._-]{1,128}$/;
const SERIAL = /^[a-f0-9]{32}$/;

function authorised(req, card) {
  const m = String(req.headers.authorization || '').match(/^ApplePass (\S{16,128})$/);
  if (!m || !card || !card.passAuthToken) return false;
  const a = Buffer.from(m[1]), b = Buffer.from(card.passAuthToken);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const cfg = walletConfig();
  const parts = String((req.query && req.query.p) || '').split('/').filter(Boolean);

  if (parts[0] === 'log' && req.method === 'POST') {
    const b = await readBody(req);
    if (Array.isArray(b.logs)) b.logs.slice(0, 20).forEach((l) => console.log('wallet device log:', String(l).slice(0, 300)));
    return res.status(200).end();
  }
  if (!cfg) return res.status(503).json({ status: 'setup_pending' });

  // /devices/{device}/registrations/{passTypeId}[/{serial}]
  if (parts[0] === 'devices' && parts[2] === 'registrations') {
    const device = parts[1], ptid = parts[3], serial = parts[4];
    if (!DEVICE.test(device || '') || ptid !== cfg.passTypeId) return res.status(404).end();

    if (!serial && req.method === 'GET') {
      const since = Number(req.query.passesUpdatedSince || 0) || 0;
      const changed = []; let newest = since;
      for (const s of await serialsForDevice(device)) {
        const card = await getCard(s);
        if (!card) continue;
        const t = Date.parse(card.updatedAt) || 0;
        if (t > since) { changed.push(s); newest = Math.max(newest, t); }
      }
      if (!changed.length) return res.status(204).end();
      return res.status(200).json({ serialNumbers: changed, lastUpdated: String(newest) });
    }

    if (!SERIAL.test(serial || '')) return res.status(404).end();
    const card = await getCard(serial);
    if (!authorised(req, card)) return res.status(401).end();

    if (req.method === 'POST') {
      const b = await readBody(req);
      const token = String(b.pushToken || '');
      if (!/^[A-Fa-f0-9]{32,200}$/.test(token)) return res.status(400).end();
      const existed = await register(device, serial, token);
      return res.status(existed ? 200 : 201).end();
    }
    if (req.method === 'DELETE') { await unregister(device, serial); return res.status(200).end(); }
    return res.status(405).end();
  }

  // /passes/{passTypeId}/{serial}
  if (parts[0] === 'passes' && req.method === 'GET') {
    const ptid = parts[1], serial = parts[2];
    if (ptid !== cfg.passTypeId || !SERIAL.test(serial || '')) return res.status(404).end();
    const card = await getCard(serial);
    if (!card) return res.status(401).end(); // card deleted: the pass stops updating
    if (!authorised(req, card)) return res.status(401).end();
    const modified = new Date(card.updatedAt);
    const since = Date.parse(req.headers['if-modified-since'] || '');
    if (since && Math.floor(modified.getTime() / 1000) <= Math.floor(since / 1000)) return res.status(304).end();
    const buf = await buildPkpass(card);
    res.setHeader('Content-Type', 'application/vnd.apple.pkpass');
    res.setHeader('Last-Modified', modified.toUTCString());
    return res.status(200).send(buf);
  }
  return res.status(404).end();
}

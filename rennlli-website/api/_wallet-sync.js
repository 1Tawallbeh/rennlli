// Keeps installed Wallet passes in sync: device registrations + APNs "pass changed" pushes.
// Apple's flow: device registers (web service) -> card changes -> we push an empty notification to each
// registered device (topic = Pass Type ID, certificate auth) -> device asks which passes changed -> downloads them.
import http2 from 'node:http2';
import { readJSON, writeJSON, listPaths, removePrefix } from './_store.js';
import { walletConfig } from './_pass.js';

const regPath = (serial, device) => `wallet/reg/${serial}/${device}.json`;
const devPath = (device, serial) => `wallet/dev/${device}/${serial}.json`;

export async function register(device, serial, pushToken) {
  const existed = !!(await readJSON(regPath(serial, device)));
  await writeJSON(regPath(serial, device), { pushToken, at: new Date().toISOString() });
  await writeJSON(devPath(device, serial), { at: new Date().toISOString() });
  return existed;
}
export async function unregister(device, serial) {
  await removePrefix(regPath(serial, device));
  await removePrefix(devPath(device, serial));
}
export async function serialsForDevice(device) {
  return (await listPaths(`wallet/dev/${device}/`)).map((p) => p.split('/').pop().replace(/\.json$/, ''));
}
export async function forgetSerial(serial) {
  const regs = await listPaths(`wallet/reg/${serial}/`);
  for (const p of regs) await removePrefix(`wallet/dev/${p.split('/').pop().replace(/\.json$/, '')}/${serial}.json`);
  await removePrefix(`wallet/reg/${serial}/`);
}

// Tell every device holding this pass that it changed. Returns how many pushes Apple accepted.
export async function pushPassUpdate(serial) {
  const cfg = walletConfig();
  if (!cfg) return 0;
  const regs = await listPaths(`wallet/reg/${serial}/`);
  if (!regs.length) return 0;
  const targets = [];
  for (const p of regs) { const r = await readJSON(p); if (r && r.pushToken) targets.push({ device: p.split('/').pop().replace(/\.json$/, ''), token: r.pushToken }); }
  if (!targets.length) return 0;
  const client = http2.connect('https://api.push.apple.com', { key: cfg.keyPem, cert: cfg.certPem });
  client.on('error', (e) => console.error('apns: connection', e && e.message));
  let ok = 0;
  try {
    await Promise.all(targets.map((t) => new Promise((resolve) => {
      const req = client.request({ ':method': 'POST', ':path': `/3/device/${t.token}`, 'apns-topic': cfg.passTypeId, 'content-type': 'application/json' });
      let status = 0;
      req.on('response', (h) => { status = h[':status']; });
      req.on('data', () => {});
      req.on('end', async () => {
        if (status === 200) ok++;
        else if (status === 410) await unregister(t.device, serial).catch(() => {}); // device no longer has the pass
        else console.error('apns: push status', status);
        resolve();
      });
      req.on('error', () => resolve());
      req.setTimeout(8000, () => { req.close(); resolve(); });
      req.end('{}');
    })));
  } finally { client.close(); }
  return ok;
}

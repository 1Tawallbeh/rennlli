// Local end-to-end test of the card + Wallet backend with a throwaway self-signed certificate.
// Usage: node wallet-test.mjs <site dir> <mode: pending|signed>
import forge from 'node-forge';
import { unzipSync } from 'fflate';
import { createHash } from 'node:crypto';
import { writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SITE_DIR = process.argv[2], MODE = process.argv[3];
const OUT = join(process.env.SCRATCH, 'wallet-out'); mkdirSync(OUT, { recursive: true });
process.env.LINK_SECRET = 'x'.repeat(40);

if (MODE === 'signed') {
  const ca = forge.pki.rsa.generateKeyPair(2048), leaf = forge.pki.rsa.generateKeyPair(2048);
  const caCert = forge.pki.createCertificate(); caCert.publicKey = ca.publicKey; caCert.serialNumber = '01';
  caCert.validity.notBefore = new Date(Date.now() - 864e5); caCert.validity.notAfter = new Date(Date.now() + 365 * 864e5);
  const caAttrs = [{ name: 'commonName', value: 'TEST ONLY Fake WWDR' }]; caCert.setSubject(caAttrs); caCert.setIssuer(caAttrs);
  caCert.setExtensions([{ name: 'basicConstraints', cA: true }]); caCert.sign(ca.privateKey, forge.md.sha256.create());
  const c = forge.pki.createCertificate(); c.publicKey = leaf.publicKey; c.serialNumber = '02';
  c.validity.notBefore = caCert.validity.notBefore; c.validity.notAfter = caCert.validity.notAfter;
  c.setSubject([{ type: '0.9.2342.19200300.100.1.1', value: 'pass.test.rennlli' }, { name: 'commonName', value: 'Pass Type ID: pass.test.rennlli' }, { name: 'organizationalUnitName', value: 'TESTTEAM01' }]);
  c.setIssuer(caAttrs); c.sign(ca.privateKey, forge.md.sha256.create());
  const p12 = forge.pkcs12.toPkcs12Asn1(leaf.privateKey, [c], 'pw', { algorithm: '3des' });
  process.env.APPLE_PASS_P12_BASE64 = forge.util.encode64(forge.asn1.toDer(p12).getBytes());
  process.env.APPLE_PASS_P12_PASSWORD = 'pw';
  process.env.APPLE_WWDR_CERT_BASE64 = Buffer.from(forge.pki.certificateToPem(caCert)).toString('base64');
  writeFileSync(join(OUT, 'test-ca.pem'), forge.pki.certificateToPem(caCert));
}

const load = (f) => import(pathToFileURL(join(SITE_DIR, 'api', f)).href).then((m) => m.default);
const cards = await load('cards.js'), pass = await load('pass.js'), wallet = await load('wallet.js'), profile = await load('profile.js');
function call(h, { method = 'GET', query = {}, body, headers = {} } = {}) {
  return new Promise((resolve) => {
    const res = { statusCode: 200, headers: {}, setHeader(k, v) { this.headers[k.toLowerCase()] = v; },
      status(s) { this.statusCode = s; return this; }, json(o) { resolve({ status: this.statusCode, json: o, headers: this.headers }); },
      send(b) { resolve({ status: this.statusCode, body: b, headers: this.headers }); }, end() { resolve({ status: this.statusCode, headers: this.headers }); } };
    h({ method, query, body, headers: Object.fromEntries(Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v])) }, res);
  });
}
const ok = (cond, msg) => { console.log((cond ? 'PASS ' : 'FAIL ') + msg); if (!cond) process.exitCode = 1; };

// tiny PNG/JPEG for the photo
const png = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000' + '1f15c4890000000d49444154789c6360f80f0000010100003c3f4d0e0000000049454e44ae426082', 'hex').toString('base64');
const jpg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1, 0xff, 0xd9]).toString('base64');

const pub = await call(cards, { method: 'POST', body: {
  name: 'اختبار المحفظة', name2: 'Wallet Test', title: 'Tester', company: 'Rennlli QA', color: 'ink', lang: 'ar', slug: 'wallet-test-qa',
  contacts: { phone: { value: '+962 79 111 2222', public: false }, email: { value: 'qa@example.com', public: true }, website: { value: 'rennlli.com', public: true }, linkedin: { value: 'in/rennlli-qa', public: false } },
  photo: { profile: jpg, thumb2: png, thumb3: png } } });
ok(pub.status === 201 && pub.json.ownerKey, `publish -> ${pub.status} slug=${pub.json.card && pub.json.card.slug}`);
const key = pub.json.ownerKey, id = pub.json.card.id, slug = pub.json.card.slug, auth = { Authorization: `Bearer ${key}` };
ok(!JSON.stringify(pub.json.card).includes('ownerKeyHash') && !JSON.stringify(pub.json.card).includes('passAuthToken'), 'owner view hides secrets');

ok((await call(cards, { headers: { Authorization: `Bearer ${id}.${'0'.repeat(48)}` } })).status === 401, 'wrong owner key -> 401');
ok((await call(cards, { headers: auth })).status === 200, 'owner can read own card');

const prof = await call(profile, { query: { slug } });
ok(prof.status === 200 && !prof.body.includes('111 2222') && !prof.body.includes('rennlli-qa') && prof.body.includes('qa@example.com'), 'profile page shows public fields only (phone + LinkedIn private)');
const v = await call(profile, { query: { slug, format: 'vcf' } });
ok(v.status === 200 && !v.body.includes('2222') && v.body.includes('EMAIL') && v.body.includes(`/${slug}`), 'vCard public fields only + profile URL');

const link = await call(cards, { method: 'POST', query: { action: 'pass-link' }, headers: auth });
if (MODE === 'pending') {
  ok(link.status === 503 && link.json.status === 'setup_pending' && link.json.preview, 'no credentials -> setup_pending + preview (no pass file)');
  ok(!JSON.stringify(link.json.preview).includes('2222'), 'preview excludes private phone');
  ok((await call(pass, { query: { id, exp: '9999999999', sig: 'x' } })).status === 503, '/api/pass refuses while setup pending');
  ok((await call(wallet, { method: 'GET', query: { p: `passes/pass.x/${id}` } })).status === 503, 'web service says setup_pending');
} else {
  ok(link.status === 200 && link.json.url, 'pass-link issued');
  const q = Object.fromEntries(new URL('http://x' + link.json.url).searchParams);
  ok((await call(pass, { query: { ...q, sig: q.sig.replace(/.$/, (c) => (c === '0' ? '1' : '0')) } })).status === 403, 'tampered pass link -> 403');
  const pk = await call(pass, { query: q });
  ok(pk.status === 200 && pk.headers['content-type'] === 'application/vnd.apple.pkpass', 'signed .pkpass served');
  const files = unzipSync(new Uint8Array(pk.body));
  writeFileSync(join(OUT, 'test.pkpass'), pk.body);
  const pj = JSON.parse(Buffer.from(files['pass.json']).toString());
  writeFileSync(join(OUT, 'pass.json'), JSON.stringify(pj, null, 2));
  ok(pj.generic && !pj.eventTicket && !pj.storeCard, 'pass style is generic');
  ok(pj.passTypeIdentifier === 'pass.test.rennlli' && pj.teamIdentifier === 'TESTTEAM01', 'Pass Type ID + Team ID read from certificate');
  ok(pj.serialNumber === id && pj.authenticationToken && pj.webServiceURL === 'https://rennlli.com/wallet', 'serial, auth token, web service URL');
  ok(pj.barcodes[0].message === `https://rennlli.com/${slug}`, 'QR opens the public profile');
  ok(!JSON.stringify(pj).includes('2222') && !JSON.stringify(pj).includes('rennlli-qa'), 'private phone/LinkedIn not in pass');
  ok(pj.generic.primaryFields[0].value === 'اختبار المحفظة' && pj.generic.secondaryFields.length === 2, 'name, title, company mapped');
  ok(['icon.png', 'icon@2x.png', 'icon@3x.png', 'logo.png', 'logo@2x.png', 'thumbnail@2x.png', 'thumbnail@3x.png', 'manifest.json', 'signature'].every((f) => files[f]), 'images + manifest + signature present');
  const man = JSON.parse(Buffer.from(files['manifest.json']).toString());
  ok(Object.entries(man).every(([f, h]) => createHash('sha1').update(files[f]).digest('hex') === h), 'manifest SHA-1 hashes match');
  writeFileSync(join(OUT, 'manifest.json'), files['manifest.json']); writeFileSync(join(OUT, 'signature'), files['signature']);
  try {
    execFileSync('openssl', ['smime', '-verify', '-binary', '-inform', 'DER', '-in', join(OUT, 'signature'), '-content', join(OUT, 'manifest.json'), '-CAfile', join(OUT, 'test-ca.pem'), '-out', join(OUT, 'verified.txt')], { stdio: 'pipe' });
    ok(true, 'PKCS#7 signature verifies with openssl');
  } catch (e) { ok(false, 'openssl verify: ' + String(e.stderr || e.message).slice(0, 200)); }

  // Apple web service
  const A = { Authorization: `ApplePass ${pj.authenticationToken}` }, dev = 'testdevice123', ptid = pj.passTypeIdentifier;
  ok((await call(wallet, { method: 'POST', query: { p: `devices/${dev}/registrations/${ptid}/${id}` }, headers: { Authorization: 'ApplePass wrongwrongwrongwrong' }, body: { pushToken: 'ab'.repeat(32) } })).status === 401, 'register with wrong token -> 401');
  ok((await call(wallet, { method: 'POST', query: { p: `devices/${dev}/registrations/${ptid}/${id}` }, headers: A, body: { pushToken: 'ab'.repeat(32) } })).status === 201, 'register -> 201');
  ok((await call(wallet, { method: 'POST', query: { p: `devices/${dev}/registrations/${ptid}/${id}` }, headers: A, body: { pushToken: 'ab'.repeat(32) } })).status === 200, 'register again -> 200');
  const s1 = await call(wallet, { query: { p: `devices/${dev}/registrations/${ptid}` } });
  ok(s1.status === 200 && s1.json.serialNumbers.includes(id), 'device lists its pass');
  const tag = s1.json.lastUpdated;
  ok((await call(wallet, { query: { p: `devices/${dev}/registrations/${ptid}`, passesUpdatedSince: tag } })).status === 204, 'nothing changed since tag -> 204');
  const lm = (await call(wallet, { query: { p: `passes/${ptid}/${id}` }, headers: A }));
  ok(lm.status === 200 && lm.headers['last-modified'], 'latest pass via web service');
  ok((await call(wallet, { query: { p: `passes/${ptid}/${id}` }, headers: { ...A, 'If-Modified-Since': lm.headers['last-modified'] } })).status === 304, 'If-Modified-Since -> 304');
  await new Promise((r) => setTimeout(r, 1100));
  const up = await call(cards, { method: 'PUT', headers: auth, body: { ...pub.json.card, title: 'Senior Tester', contacts: pub.json.card.contacts } });
  ok(up.status === 200 && up.json.card.title === 'Senior Tester', `owner update -> 200 (APNs notified: ${up.json.walletDevicesNotified}, test token is fake)`);
  const s2 = await call(wallet, { query: { p: `devices/${dev}/registrations/${ptid}`, passesUpdatedSince: tag } });
  ok(s2.status === 200 && s2.json.serialNumbers.includes(id), 'after edit, device sees the pass as updated');
  const pk2 = await call(wallet, { query: { p: `passes/${ptid}/${id}` }, headers: A });
  const pj2 = JSON.parse(Buffer.from(unzipSync(new Uint8Array(pk2.body))['pass.json']).toString());
  ok(pj2.generic.secondaryFields.some((f) => f.value === 'Senior Tester'), 'updated pass carries the new title');
  ok((await call(wallet, { method: 'DELETE', query: { p: `devices/${dev}/registrations/${ptid}/${id}` }, headers: A })).status === 200, 'unregister -> 200');
}

const d = await call(cards, { method: 'DELETE', headers: auth });
ok(d.status === 200, 'owner delete');
ok((await call(profile, { query: { slug } })).status === 404, 'deleted card -> profile 404');

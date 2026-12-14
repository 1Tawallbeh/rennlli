// Apple Wallet pass for a Rennlli card: pass.json + images + manifest, signed with the Pass Type ID certificate.
// Style: "generic". We evaluated storeCard first: it only allows a wide strip image behind the name, not a portrait
// photo, while generic adds a thumbnail (the person's photo) beside the name with the same fields, back and QR.
// eventTicket is not used.
//
// Credentials (Vercel environment variables, never in the repo):
//   APPLE_PASS_P12_BASE64    the Pass Type ID certificate + private key exported from Keychain as .p12, base64
//   APPLE_PASS_P12_PASSWORD  its export password (may be empty)
//   APPLE_WWDR_CERT_BASE64   Apple WWDR intermediate certificate (G4), .cer (DER) or .pem, base64
//   optional: APPLE_PASS_TYPE_ID / APPLE_TEAM_ID (otherwise read from the certificate)
// Without them, isConfigured() is false and no pass file is ever produced.
import forge from 'node-forge';
import { zipSync } from 'fflate';
import { createHash } from 'node:crypto';
import IMAGES from './_passimages.js';
import { SITE, publicView, readBin } from './_store.js';

let cached;
export function walletConfig() {
  if (cached !== undefined) return cached;
  cached = null;
  const p12b64 = process.env.APPLE_PASS_P12_BASE64, wwdrB64 = process.env.APPLE_WWDR_CERT_BASE64;
  if (!p12b64 || !wwdrB64) return null;
  try {
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.util.decode64(p12b64)), process.env.APPLE_PASS_P12_PASSWORD || '');
    const certBag = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] || [])[0];
    const keyBag = (p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] || [])[0]
      || (p12.getBags({ bagType: forge.pki.oids.keyBag })[forge.pki.oids.keyBag] || [])[0];
    if (!certBag || !keyBag) throw new Error('p12 is missing the certificate or the private key');
    const raw = Buffer.from(wwdrB64, 'base64').toString('binary');
    const wwdr = raw.startsWith('-----BEGIN') ? forge.pki.certificateFromPem(raw) : forge.pki.certificateFromAsn1(forge.asn1.fromDer(raw));
    const cert = certBag.cert;
    // Apple puts the Pass Type ID in the subject's UID (OID 0.9.2342.19200300.100.1.1) and the Team ID in OU
    const field = (oid) => { const f = cert.subject.attributes.find((x) => x.type === oid); return f && String(f.value); };
    const passTypeId = process.env.APPLE_PASS_TYPE_ID || field('0.9.2342.19200300.100.1.1') || '';
    const teamId = process.env.APPLE_TEAM_ID || field('2.5.4.11') || '';
    if (!/^pass\./.test(passTypeId) || !/^[A-Z0-9]{10}$/.test(teamId)) throw new Error('could not read Pass Type ID / Team ID from the certificate');
    if (cert.validity.notAfter < new Date()) throw new Error('the Pass Type ID certificate has expired');
    cached = {
      cert, key: keyBag.key, wwdr, passTypeId, teamId, expires: cert.validity.notAfter.toISOString(),
      certPem: forge.pki.certificateToPem(cert), keyPem: forge.pki.privateKeyToPem(keyBag.key),
    };
  } catch (e) {
    console.error('wallet: credentials not usable:', e && e.message);
    cached = null;
  }
  return cached;
}
export const isConfigured = () => !!walletConfig();

const COLOR = {
  '': { bg: 'rgb(247,242,235)', fg: 'rgb(47,38,41)', label: 'rgb(115,94,78)', logo: 'dark' },
  sand: { bg: 'rgb(228,211,193)', fg: 'rgb(47,38,41)', label: 'rgb(94,78,67)', logo: 'dark' },
  ink: { bg: 'rgb(47,38,41)', fg: 'rgb(247,242,235)', label: 'rgb(202,179,158)', logo: 'light' },
};
const L = (lang, ar, en) => (lang === 'en' ? en : ar);
const urlOf = (v) => (/^https?:\/\//i.test(v) ? v : `https://${v}`);
const liUrl = (v) => urlOf(/linkedin\.com/i.test(v) ? v : `linkedin.com/${String(v).replace(/^\/+/, '')}`);

const qe = (v) => String(v || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
function qrVcard(p) {
  const c = p.contacts, L2 = ['BEGIN:VCARD', 'VERSION:3.0', `N:${qe(p.name)};;;;`, `FN:${qe(p.name)}`];
  if (p.company) L2.push(`ORG:${qe(p.company)}`);
  if (p.title) L2.push(`TITLE:${qe(p.title)}`);
  if (c.phone) L2.push(`TEL;TYPE=CELL:${c.phone.replace(/[^\d+]/g, '')}`);
  if (c.email) L2.push(`EMAIL;TYPE=INTERNET:${c.email}`);
  if (c.website) L2.push(`URL:${urlOf(c.website)}`);
  if (c.linkedin) L2.push(`URL;TYPE=LinkedIn:${liUrl(c.linkedin)}`);
  L2.push('END:VCARD');
  return L2.join('\r\n');
}

// pass.json for a card; used for the signed pass and for the setup-pending preview
export function passJson(card, cfg) {
  const p = publicView(card), lang = card.lang, col = COLOR[card.color || ''] || COLOR[''], c = p.contacts;
  const aux = [];
  if (c.phone) aux.push({ key: 'phone', label: L(lang, 'الهاتف', 'PHONE'), value: c.phone });
  if (c.email) aux.push({ key: 'email', label: L(lang, 'الإيميل', 'EMAIL'), value: c.email });
  const back = [
    { key: 'profile', label: L(lang, 'صفحتي على رنلّي', 'My Rennlli page'), value: p.url, attributedValue: `<a href="${p.url}">${p.url.replace(/^https:\/\//, '')}</a>` },
  ];
  if (c.phone) back.push({ key: 'b-phone', label: L(lang, 'الهاتف', 'Phone'), value: c.phone, dataDetectorTypes: ['PKDataDetectorTypePhoneNumber'] });
  if (c.email) back.push({ key: 'b-email', label: L(lang, 'الإيميل', 'Email'), value: c.email, dataDetectorTypes: ['PKDataDetectorTypeLink'] });
  if (c.website) back.push({ key: 'b-web', label: L(lang, 'الموقع', 'Website'), value: urlOf(c.website), attributedValue: `<a href="${urlOf(c.website)}">${c.website}</a>` });
  if (c.linkedin) back.push({ key: 'b-li', label: 'LinkedIn', value: liUrl(c.linkedin), attributedValue: `<a href="${liUrl(c.linkedin)}">${c.linkedin.replace(/^https?:\/\/(www\.)?/, '')}</a>` });
  back.push({ key: 'about', label: 'Rennlli · رنلّي', value: L(lang, 'بطاقة أعمال رقمية بالعربي والإنجليزي. صوّر الرمز لتحفظ رقمي.', 'A digital business card in Arabic and English. Scan the code to save my number.') });

  const pass = {
    formatVersion: 1,
    passTypeIdentifier: cfg ? cfg.passTypeId : 'pass.setup.pending',
    teamIdentifier: cfg ? cfg.teamId : 'SETUPPENDING',
    serialNumber: card.id,
    authenticationToken: card.passAuthToken,
    webServiceURL: `${SITE}/wallet`,
    organizationName: 'Rennlli',
    description: L(lang, `بطاقة أعمال ${p.name} · رنلّي`, `${p.name} · Rennlli business card`),
    logoText: 'Rennlli',
    backgroundColor: col.bg, foregroundColor: col.fg, labelColor: col.label,
    generic: {
      headerFields: [{ key: 'number', label: 'ID', value: p.number }],
      primaryFields: [{ key: 'name', label: p.name2 || '', value: p.name }],
      secondaryFields: [
        ...(p.title ? [{ key: 'title', label: L(lang, 'المسمى', 'TITLE'), value: p.title }] : []),
        ...(p.company ? [{ key: 'company', label: L(lang, 'الشركة', 'COMPANY'), value: p.company }] : []),
      ],
      auxiliaryFields: aux,
      backFields: back,
    },
    // the QR holds the contact itself (public details only): scanning saves it with no internet or website in between
    barcodes: [{ format: 'PKBarcodeFormatQR', message: qrVcard(p), messageEncoding: 'utf-8', altText: L(lang, 'صوّر لحفظ رقمي', 'Scan to save my number') }],
  };
  if (!pass.authenticationToken || !cfg) { delete pass.authenticationToken; delete pass.webServiceURL; }
  return pass;
}

function signManifest(manifestStr, cfg) {
  const p7 = forge.pkcs7.createSignedData();
  p7.content = forge.util.createBuffer(manifestStr, 'utf8');
  p7.addCertificate(cfg.cert);
  p7.addCertificate(cfg.wwdr);
  p7.addSigner({
    key: cfg.key, certificate: cfg.cert, digestAlgorithm: forge.pki.oids.sha256,
    authenticatedAttributes: [
      { type: forge.pki.oids.contentType, value: forge.pki.oids.data },
      { type: forge.pki.oids.messageDigest },
      { type: forge.pki.oids.signingTime, value: new Date() },
    ],
  });
  p7.sign({ detached: true });
  return Buffer.from(forge.asn1.toDer(p7.toAsn1()).getBytes(), 'binary');
}

// Builds the signed .pkpass. Throws if Wallet isn't configured: there is no unsigned fallback.
export async function buildPkpass(card) {
  const cfg = walletConfig();
  if (!cfg) { const e = new Error('setup_pending'); e.code = 'setup_pending'; throw e; }
  const col = COLOR[card.color || ''] || COLOR[''];
  const files = { 'pass.json': Buffer.from(JSON.stringify(passJson(card, cfg))) };
  for (const s of ['', '@2x', '@3x']) {
    files[`icon${s}.png`] = Buffer.from(IMAGES[`icon${s}.png`], 'base64');
    files[`logo${s}.png`] = Buffer.from(IMAGES[`logo-${col.logo}${s}.png`], 'base64');
  }
  if (card.hasPhoto && card.showPhoto) {
    const t2 = await readBin(`photos/${card.id}/thumb@2x.png`), t3 = await readBin(`photos/${card.id}/thumb@3x.png`);
    if (t2) files['thumbnail@2x.png'] = t2;
    if (t3) files['thumbnail@3x.png'] = t3;
  }
  const manifest = {};
  for (const [name, buf] of Object.entries(files)) manifest[name] = createHash('sha1').update(buf).digest('hex');
  const manifestStr = JSON.stringify(manifest);
  files['manifest.json'] = Buffer.from(manifestStr);
  files['signature'] = signManifest(manifestStr, cfg);
  const zip = {};
  for (const [name, buf] of Object.entries(files)) zip[name] = new Uint8Array(buf);
  return Buffer.from(zipSync(zip, { level: 6 }));
}


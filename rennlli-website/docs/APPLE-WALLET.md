# Apple Wallet for Rennlli cards

Every published Rennlli card can be added to Apple Wallet as a native pass. The pass is built from the same
card as the public page (`rennlli.com/<name>`), the vCard and the QR: one identity, no second card to make.

**Status:** everything is built and deployed. Passes are **not installable yet** because Rennlli's Apple
signing certificate isn't set up. Until then the site says "Apple Wallet is being set up" and shows a preview;
it never hands out an unsigned or fake pass.

## How it works

| Piece | Where |
|---|---|
| Publish / edit / delete a card (owner key, no accounts) | `api/cards.js`, `api/_store.js` |
| Public page, `.vcf`, photo (only fields marked public) | `api/profile.js` → `rennlli.com/<name>`, `rennlli.com/<name>.vcf` |
| Pass contents, images, manifest, signing | `api/_pass.js`, images in `assets/pass/` (embedded via `api/_passimages.js`) |
| Short-lived signed download link → `.pkpass` | `api/cards.js?action=pass-link` → `api/pass.js` |
| Apple pass web service (register, changes, latest pass, unregister, log) | `api/wallet.js` → `rennlli.com/wallet/v1/...` |
| "Pass changed" pushes via APNs | `api/_wallet-sync.js` (called when the owner publishes changes) |
| Frontend: Publish, Add to Apple Wallet, pass preview | `index.html` (Try → Digital card → step 3, and the Wallet section), `assets/site.js` |

**Pass style:** `generic`. `storeCard` was evaluated first, but it only allows a wide strip image behind the name;
`generic` adds the person's photo as a thumbnail beside the name, with the same fields, back side and QR.
`eventTicket` is not used.

**What's on the pass:** logo + "Rennlli", card number (ID), name (other-language name as its label), photo,
title, company, phone and email (only if public), QR → the public page, and on the back: the page link, phone,
email, website, LinkedIn (public ones only) and a short line about Rennlli. Colours follow the card colour
(Paper, Sand, Ink).

**Privacy and security**
- Ownership: publishing returns a private owner key (`<id>.<secret>`), kept on the device and as an edit link
  (`rennlli.com/#edit=...`, in the URL fragment so it never reaches server logs). Only its SHA-256 is stored.
  Every owner action needs it; nobody else can update, delete or download a card's pass.
- The pass download link is signed (HMAC, `LINK_SECRET`) and expires after 5 minutes.
- Each pass has its own random authentication token; the web service checks it on every call.
- Private fields never leave `api/_store.js` `publicView()`: the page, vCard, QR and pass all use it.
- Certificates live only in Vercel environment variables; passes are built and signed on the server.

## What you need to do (once)

You need an **Apple Developer Program** membership (USD 99/year) in your or the company's name.

1. **Create a Pass Type ID**
   developer.apple.com → Certificates, IDs & Profiles → Identifiers → **+** → **Pass Type IDs**.
   Description: `Rennlli card`, Identifier: `pass.com.rennlli.card` (any `pass.` ID is fine).
2. **Create its certificate**
   Open that Pass Type ID → **Create Certificate**. Apple asks for a CSR:
   on a Mac, Keychain Access → Certificate Assistant → *Request a Certificate From a Certificate Authority*
   (your email, "Saved to disk"). Upload it, download `pass.cer`, double-click to add it to Keychain.
3. **Export it as .p12**
   Keychain Access → My Certificates → right-click *Pass Type ID: pass.com.rennlli.card* → **Export** →
   `.p12`, choose a password.
4. **Download Apple's WWDR intermediate certificate (G4)** from
   https://www.apple.com/certificateauthority/ (*Worldwide Developer Relations - G4*), file `AppleWWDRCAG4.cer`.
5. **Put them in Vercel** (Project → Settings → Environment Variables → Production, Sensitive):

   | Name | Value |
   |---|---|
   | `APPLE_PASS_P12_BASE64` | the .p12 file as base64 (PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("pass.p12"))`; Mac: `base64 -i pass.p12`) |
   | `APPLE_PASS_P12_PASSWORD` | the export password |
   | `APPLE_WWDR_CERT_BASE64` | `AppleWWDRCAG4.cer` as base64 (same commands) |

   The Pass Type ID and Team ID are read from the certificate. (Optional overrides: `APPLE_PASS_TYPE_ID`,
   `APPLE_TEAM_ID`.) Already set: `LINK_SECRET`, `BLOB_READ_WRITE_TOKEN`.
6. **Redeploy** (Vercel → Deployments → ⋯ → Redeploy). `GET /api/cards?action=status` then returns
   `{"wallet": true}` and the Add to Apple Wallet buttons produce real passes.

The same certificate signs passes and authenticates APNs pushes (topic = Pass Type ID), so no extra push key is needed.
The certificate expires after a year: renew it, export again, replace `APPLE_PASS_P12_BASE64`, redeploy.
Passes don't need Apple Pay, so they work in Jordan.

## Test after setup (on an iPhone, in Safari)

1. rennlli.com → Try → Digital card → fill in → step 3 → **Publish my card**.
2. **Add to Apple Wallet** → Apple's sheet shows the pass → Add.
3. Scan the pass QR with another phone → it opens `rennlli.com/<name>` → *Save contact* works.
4. Change the job title → **Publish changes** → within a minute the pass in Wallet updates
   (pull down on the pass's back to force a refresh).
5. Untick *Phone* → Publish changes → the phone disappears from the page, the vCard and the pass.
6. Delete the card → the page returns 404 and the pass stops updating.

## Local checks

- `node scripts/wallet-selftest.mjs . pending` and `... signed` (needs `BLOB_READ_WRITE_TOKEN` and `SCRATCH`):
  31 checks covering publishing, privacy, pass contents, manifest + PKCS#7 signature (self-signed test
  certificate, verified with OpenSSL), and the full web-service update cycle. Test data is removed afterwards.
- `node scripts/dev-server.mjs 3010` runs the site + API locally (use when `vercel dev` isn't available).

## Not included yet

- Google Wallet: unchanged (still the visual mock with an explanatory note).
- Accounts / login: owner keys stand in for accounts. When the real app gets accounts, attach cards to users
  and keep `api/_store.js` as the card model.
- Rate limiting on publishing (only a honeypot and origin check today), and the official "Add to Apple Wallet"
  badge artwork from Apple's Wallet identity guidelines (the button currently uses Rennlli's own styling).

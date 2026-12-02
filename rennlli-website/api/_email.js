// Rennlli "you're on the list" email, Arabic + English.
// Adapted from rennlli-email/welcome.html (same sections, colours, type and graphics) for people who
// registered interest before launch. Files in /api that start with "_" are not deployed as endpoints.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const AR = "'Baloo Bhaijaan 2', Tahoma, Arial, sans-serif";
const EN = "'Baloo Bhaijaan 2', 'Segoe UI', Arial, sans-serif";

function button(href, label, bg, fg, width) {
  return `<!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="${href}" style="height:52px; v-text-anchor:middle; width:${width}px;" arcsize="20%" stroke="f" fillcolor="${bg}">
            <center style="color:${fg}; font-family:Tahoma, Arial, sans-serif; font-size:17px; font-weight:bold;">${label}</center>
          </v:roundrect>
          <![endif]-->
          <!--[if !mso]><!-->
          <a href="${href}" dir="rtl" style="display:inline-block; background:${bg}; color:${fg}; font-family:${AR}; font-size:17px; font-weight:700; line-height:52px; padding:0 28px; border-radius:10px; text-decoration:none;">${label} &nbsp;&#8598;</a>
          <!--<![endif]-->`;
}

function step(icon, ar, en, last, img) {
  const line = last ? '' : ' border-bottom:1px solid #CAB39E;';
  return `<tr>
              <td width="64" valign="middle" style="padding:16px 0;${line}"><img src="${img}/icon-${icon}.png" width="64" height="64" alt="" style="width:64px; height:64px;"></td>
              <td dir="rtl" align="right" valign="middle" style="padding:16px 18px 16px 0;${line}">
                <div style="font-family:${AR}; font-size:22px; line-height:32px; font-weight:700; color:#2F2629;">${ar}</div>
                <div dir="ltr" style="font-family:${EN}; font-size:14px; line-height:20px; font-weight:500; color:#5E4E43; text-align:right;">${en}</div>
              </td>
            </tr>`;
}

export const SUBJECT = 'سجّلنا اهتمامك برنلّي · You’re on the Rennlli list';

export function welcomeEmail({ name, unsubscribeUrl, site = 'https://rennlli.com' }) {
  const img = `${site}/assets/email`;
  const first = esc(String(name || '').trim().split(/\s+/)[0] || '');
  const firstRaw = String(name || '').trim().split(/\s+/)[0] || '';
  const hiAr = first ? `مرحبا ${first}،` : 'مرحبا،';
  const hiEn = first ? `Hi ${first},` : 'Hi,';
  const tryUrl = `${site}/#try`, classicUrl = `${site}/#classic`, unsub = esc(unsubscribeUrl);

  const html = `<!doctype html>
<html lang="ar" dir="rtl" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(SUBJECT)}</title>
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  body { margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }
  table { border-collapse: collapse; }
  img { border: 0; line-height: 100%; outline: none; text-decoration: none; display: block; }
  @media (max-width: 620px) {
    .wrap { width: 100% !important; }
    .px { padding-left: 24px !important; padding-right: 24px !important; }
    .fluid { width: 100% !important; height: auto !important; }
  }
</style>
</head>
<body dir="rtl" style="margin:0; padding:0; background:#1E1A1B;">
<div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:#1E1A1B;">سجّلناك، وأول ما ينزل التطبيق رح نبعتلك · You’re on the list, we’ll write when the app launches&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>

<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#1E1A1B" style="background:#1E1A1B;">
<tr><td align="center" style="padding:0 0 32px;">
  <table role="presentation" class="wrap" dir="rtl" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px; max-width:600px;">

    <!-- 1 · Ink with doodles: the logo loop and the tagline -->
    <tr><td bgcolor="#2F2629" background="${img}/doodle-ink.png" style="background:#2F2629 url('${img}/doodle-ink.png') repeat;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="padding:56px 24px 0;">
          <img src="${img}/logo-loop.gif" width="160" height="229" alt="رنلّي · Rennlli" style="width:160px; height:auto;">
        </td></tr>
        <tr><td align="center" dir="rtl" style="padding:28px 24px 0; font-family:${AR}; font-size:28px; line-height:40px; font-weight:700; color:#F7F2EB;">بطاقات أعمال. تجمع الناس.</td></tr>
        <tr><td align="center" dir="ltr" style="padding:2px 24px 56px; font-family:${EN}; font-size:16px; line-height:24px; font-weight:500; color:#A8998C;">Business cards. Connect people.</td></tr>
      </table>
    </td></tr>

    <!-- 2 · Sand: hello, you're on the list -->
    <tr><td bgcolor="#E4D3C1" style="background:#E4D3C1;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="px" dir="rtl" align="right" style="padding:40px 52px 0; font-family:${AR}; font-size:20px; line-height:32px; font-weight:700; color:#5E4E43;">${hiAr} <span dir="ltr" style="font-family:${EN}; font-size:16px; font-weight:500;">${hiEn}</span></td></tr>
        <tr><td style="padding:0;"><img class="fluid" src="${img}/panel-hello.png" width="600" height="560" alt="أهلاً فيك، بطاقتك رح تعيش بمحفظتك · Welcome. Your business card is about to live in your wallet" style="width:600px; height:auto;"></td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:8px 52px 0; font-family:${AR}; font-size:19px; line-height:33px; font-weight:700; color:#2F2629;">سجّلنا اهتمامك. التطبيق قريباً، وأول ما ينزل رح نبعتلك دعوة تعمل فيها بطاقتك الحقيقية وتضيفها لمحفظتك.</td></tr>
        <tr><td class="px" dir="ltr" align="left" style="padding:10px 52px 44px; font-family:${EN}; font-size:15px; line-height:22px; font-weight:500; color:#5E4E43;">You’re on the list. The app is coming soon, and as soon as it launches we’ll send you an invite to make your real card and add it to your wallet.</td></tr>
      </table>
    </td></tr>

    <!-- 3 · Paper: what Rennlli is, and the demo -->
    <tr><td bgcolor="#F7F2EB" style="background:#F7F2EB;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="px" dir="rtl" align="right" style="padding:48px 52px 0; font-family:${AR}; font-size:19px; line-height:33px; font-weight:500; color:#2F2629;">رنلّي بطاقة أعمال رقمية بالعربي والإنجليزي. بتعملها بدقيقة، بتضيفها لـ <span dir="ltr" style="white-space:nowrap;">Apple Wallet</span> أو <span dir="ltr" style="white-space:nowrap;">Google Wallet</span>، وأي حد بيصوّر الرمز بيحفظ رقمك بجواله فوراً.</td></tr>
        <tr><td class="px" dir="ltr" align="left" style="padding:14px 52px 0; font-family:${EN}; font-size:15px; line-height:22px; font-weight:500; color:#735E4E;">Rennlli is your digital business card in Arabic and English. Make it in a minute, add it to Apple Wallet or Google Wallet, and anyone who scans your code saves your number straight away.</td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:28px 52px 0;">
          ${button(tryUrl, 'جرّب النسخة التجريبية', '#2F2629', '#F7F2EB', 250)}
        </td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:14px 52px 0; font-family:${AR}; font-size:14px; line-height:22px; font-weight:500; color:#735E4E;">آيفون وأندرويد &nbsp;<span style="color:#CAB39E;">&#9679;</span>&nbsp; بدون تطبيق &nbsp;<span style="color:#CAB39E;">&#9679;</span>&nbsp; عربي وإنجليزي <span dir="ltr" style="color:#A8998C;">&nbsp;·&nbsp; Try the demo at rennlli.com</span></td></tr>
        <tr><td class="px" align="center" style="padding:36px 40px 40px;"><img class="fluid" src="${img}/illustration.jpg" width="520" height="264" alt="إيدين بيتبادلوا بطاقات أعمال · Two hands exchanging business cards" style="width:520px; height:auto;"></td></tr>
      </table>
    </td></tr>

    <!-- 4 · Sand: how it works -->
    <tr><td bgcolor="#E4D3C1" style="background:#E4D3C1;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td class="px" dir="rtl" align="right" style="padding:52px 52px 0; font-family:${AR}; font-size:36px; line-height:49px; font-weight:800; color:#2F2629;">بطاقة أعمالك،<br>على جوالك.</td></tr>
        <tr><td class="px" dir="ltr" align="left" style="padding:6px 52px 8px; font-family:${EN}; font-size:17px; line-height:26px; font-weight:500; color:#5E4E43;">Your business card, on your phone.</td></tr>
        <tr><td class="px" style="padding:12px 52px 0;">
          <table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0">
            ${step('card', 'اعملها بدقيقة', 'Make it in a minute', false, img)}
            ${step('wallet', 'ضيفها لمحفظتك', 'Add it to Apple or Google Wallet', false, img)}
            ${step('qr', 'صوّر الرمز، واحفظ الرقم', 'Scan the code, save the contact', true, img)}
          </table>
        </td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:24px 52px 0; font-family:${AR}; font-size:22px; line-height:35px; font-weight:700; color:#2F2629;">وبتنطبع كمان، كبطاقة كلاسيكية.</td></tr>
        <tr><td class="px" dir="ltr" align="left" style="padding:0 52px 52px; font-family:${EN}; font-size:14px; line-height:21px; font-weight:500; color:#5E4E43;">And it prints, too, as a classic card.</td></tr>
      </table>
    </td></tr>

    <!-- 5 · Ink: the campaign line, the follow-up promise, footer -->
    <tr><td bgcolor="#2F2629" style="background:#2F2629;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="padding:0;"><img class="fluid" src="${img}/panel-met.png" width="600" height="600" alt="مش عارف وين ممكن يوصلك شخص قابلته اليوم · You never know where someone you met today could take you" style="width:600px; height:auto;"></td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:8px 52px 0; font-family:${AR}; font-size:19px; line-height:33px; font-weight:500; color:#F7F2EB;">وبعد كل تعارف، رنلّي بيذكّرك تتابع مع الشخص قبل ما يضيع.</td></tr>
        <tr><td class="px" dir="ltr" align="left" style="padding:10px 52px 0; font-family:${EN}; font-size:15px; line-height:22px; font-weight:500; color:#A8998C;">After every introduction, Rennlli reminds you to follow up before the connection fades.</td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:28px 52px 0;">
          ${button(classicUrl, 'جرّب البطاقة الكلاسيكية', '#F7F2EB', '#2F2629', 250)}
        </td></tr>
        <tr><td style="padding:52px 52px 0;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="#4A4245" style="font-size:0; line-height:0; background:#4A4245;">&nbsp;</td></tr></table></td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:28px 52px 0;">
          <img src="${img}/footer-logo.png" width="68" height="32" alt="رنلّي" style="width:68px; height:auto;">
        </td></tr>
        <tr><td class="px" dir="rtl" align="right" style="padding:16px 52px 48px; font-family:${AR}; font-size:12px; line-height:20px; color:#A8998C;">
          وصلك هاد الإيميل لأنك سجّلت اهتمامك على <a href="${site}" style="color:#E4D3C1; text-decoration:none;" dir="ltr">rennlli.com</a>.<br><span dir="ltr">You’re getting this because you registered interest at rennlli.com.</span><br>
          <a href="${unsub}" style="color:#E4D3C1; text-decoration:underline;">إلغاء الاشتراك · Unsubscribe</a>
        </td></tr>
      </table>
    </td></tr>

  </table>
</td></tr>
</table>
</body>
</html>`;

  const text = [
    firstRaw ? `مرحبا ${firstRaw}، · Hi ${firstRaw},` : 'مرحبا، · Hi,',
    '',
    'سجّلنا اهتمامك برنلّي. التطبيق قريباً، وأول ما ينزل رح نبعتلك دعوة تعمل فيها بطاقتك الحقيقية.',
    'You’re on the Rennlli list. The app is coming soon, and we’ll send you an invite as soon as it launches.',
    '',
    `جرّب النسخة التجريبية · Try the demo: ${tryUrl}`,
    '',
    'رنلّي · Rennlli — بطاقات أعمال. تجمع الناس. · Business cards. Connect people.',
    '',
    `إلغاء الاشتراك · Unsubscribe: ${unsubscribeUrl}`,
  ].join('\n');

  return { subject: SUBJECT, html, text };
}

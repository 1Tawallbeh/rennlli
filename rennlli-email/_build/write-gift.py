"""Rennlli "thank you for your interest, here's a gift" email: ONE template, Arabic + English.

python _build/write-gift.py
  -> gift.html                       the template (send this one to everybody)
  -> preview-gift.html / -en.html    sample name and months, for checking in a browser
  (then _build/render-gift-image.py draws it as one image per language + copy-gift.html, for copy and paste)

Language:
  The email shows the recipient's language from {{lang}} ("ar" or "en"). Email apps cannot read the
  phone's language, so {{lang}} is filled from the language the person used on rennlli.com
  (the interest form stores it as lang). Left empty, both languages show, Arabic first.
  Apple Mail / iPhone Mail / Samsung Mail also get two buttons at the top to switch in place
  (CSS radio buttons, no script). Gmail and Outlook show only the {{lang}} language.

Fill in your email tool: {{lang}}, {{first_name}}, {{months}}, {{cta_url}}, {{unsubscribe_url}}.
Images are served from https://rennlli.com/assets/email (already live).
"""
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = 'https://rennlli.com'
IMG = f'{SITE}/assets/email'

AR = "'Baloo Bhaijaan 2', Tahoma, Arial, sans-serif"
EN = "'Baloo Bhaijaan 2', 'Segoe UI', Arial, sans-serif"
INK, PAPER, SAND, CARD, UMBER, SPARK, MUTED = '#2F2629', '#F7F2EB', '#E4D3C1', '#CAB39E', '#5E4E43', '#EE7828', '#8F7661'

# the offer: free months at launch, and more for sharing the card
MONTHS, BONUS_MONTHS, SHARE_TARGET = 3, 3, 30

COPY = {
    'ar': dict(
        dir='rtl', align='right', font=AR,
        hi='مرحبا {first_name}،', hi_plain='مرحبا،',
        title='شكراً لأنك سجّلت اهتمامك برنلّي',
        body='إنك تكون من أوائل الناس اللي وثقوا بفكرتنا، إشي بنقدّره كثير. وعشان هيك، حبّينا نبعتلك هدية منّا:',
        tag='هدية الإطلاق',
        months_label='أشهر مجاناً',
        months_sub='بتتفعّل على حسابك أول ما ينزل التطبيق',
        bonus_tag='وكمان',
        bonus_label='أشهر ثانيين',
        bonus_sub=f'لما تشارك بطاقتك مع {SHARE_TARGET} شخص، بنضيفلك {BONUS_MONTHS} أشهر ثانيين مجاناً.',
        after='هديتك محفوظة باسمك. أول ما ينزل التطبيق رح نبعتلك رابط تعمل فيه بطاقتك وتبلّش أشهرك المجانية.',
        cta='جرّب النسخة التجريبية',
        arrow='&#8598;',
        bye='تحياتي،',
        sign='محمد طوالبه - المؤسس',
    ),
    'en': dict(
        dir='ltr', align='left', font=EN,
        hi='Hi {first_name},', hi_plain='Hi,',
        title='Thank you for registering your interest in Rennlli',
        body='You are one of the first people to believe in what we are building, and that means a lot to us. So here is a gift from us:',
        tag='Launch gift',
        months_label='months free',
        months_sub='Added to your account as soon as the app launches',
        bonus_tag='And more',
        bonus_label='more months',
        bonus_sub=f'Share your card with {SHARE_TARGET} people and we will add {BONUS_MONTHS} more months, free.',
        after='Your gift is saved under your name. When the app launches, we will send you a link to make your card and start your free months.',
        cta='Try the demo',
        arrow='&#8599;',
        bye='Best regards,',
        sign='Mohammad Tawallbeh - Founder',
    ),
}


def button(c, href):
    return f'''<!--[if mso]>
            <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" href="{href}" style="height:52px; v-text-anchor:middle; width:240px;" arcsize="22%" stroke="f" fillcolor="{INK}">
              <center style="color:{PAPER}; font-family:Tahoma, Arial, sans-serif; font-size:17px; font-weight:bold;">{c['cta']}</center>
            </v:roundrect>
            <![endif]-->
            <!--[if !mso]><!-->
            <a href="{href}" dir="{c['dir']}" style="display:inline-block; background:{INK}; color:{PAPER}; font-family:{c['font']}; font-size:17px; font-weight:700; line-height:52px; padding:0 28px; border-radius:12px; text-decoration:none;">{c['cta']} &nbsp;{c['arrow']}</a>
            <!--<![endif]-->'''


def greeting(lang, v):
    if 'hi' in v:                       # the website fills the whole greeting ({{hi_ar}} / {{hi_en}})
        return v['hi'][lang]
    # isolate the name: an Arabic name in the English line (or the reverse) keeps its place
    return COPY[lang]['hi'].format(first_name='&#8296;' + v['first_name'] + '&#8297;')


def section(lang, v, image=False):
    """One language block. v = the template values (placeholders or sample).
    image=True (the copy-and-paste picture): no greeting, no demo button, everything centred."""
    c = COPY[lang]
    d, a, f = c['dir'], c['align'], c['font']
    if image:
        a = 'center'
    hi_row = '' if image else f'''<tr><td class="px" dir="{d}" align="{a}" style="padding:40px 44px 0; font-family:{f}; font-size:18px; line-height:28px; font-weight:700; color:{UMBER};">{greeting(lang, v)}</td></tr>'''
    cta_row = '' if image else f'''<tr><td class="px" dir="{d}" align="{a}" style="padding:24px 44px 0;">
            {button(c, v['cta_url'])}
          </td></tr>'''
    tag = lambda text, bg, fg: (f'<span style="display:inline-block; background:{bg}; color:{fg}; font-family:{f}; font-size:13px; '
                                f'line-height:24px; font-weight:700; padding:0 12px; border-radius:12px;">{text}</span>')
    return f'''
        <!-- ===== {'العربية' if lang == 'ar' else 'English'} ===== -->
        <div class="only-{lang}" id="{lang}" lang="{lang}" dir="{d}">
        <table role="presentation" dir="{d}" width="100%" cellpadding="0" cellspacing="0" border="0">
          {hi_row}
          <tr><td class="px h1" dir="{d}" align="{a}" style="padding:{44 if image else 6}px 44px 0; font-family:{f}; font-size:30px; line-height:42px; font-weight:800; color:{INK};">{c['title']}</td></tr>
          <tr><td class="px" dir="{d}" align="{a}" style="padding:14px 44px 0; font-family:{f}; font-size:17px; line-height:29px; font-weight:500; color:{UMBER};">{c['body']}</td></tr>

          <!-- the gift: free months at launch -->
          <tr><td class="px" style="padding:26px 44px 0;">
            <table role="presentation" dir="{d}" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{INK}" style="background:{INK} url('{IMG}/doodle-ink.png') repeat; border-radius:18px;">
              <tr><td dir="{d}" align="{a}" style="padding:24px 28px 0;">{tag(c['tag'], SPARK, '#FFFFFF')}</td></tr>
              <tr><td dir="{d}" align="{a}" style="padding:6px 28px 0; font-family:{f}; color:{PAPER};">
                <span class="big" style="font-size:76px; line-height:84px; font-weight:800; color:{PAPER};">{MONTHS}</span>
                <span style="font-size:26px; line-height:34px; font-weight:700; color:{PAPER};">&nbsp;{c['months_label']}</span>
              </td></tr>
              <tr><td dir="{d}" align="{a}" style="padding:2px 28px 26px; font-family:{f}; font-size:15px; line-height:24px; font-weight:500; color:{CARD};">{c['months_sub']}</td></tr>
            </table>
          </td></tr>

          <!-- the bonus: more months for sharing the card -->
          <tr><td class="px" style="padding:14px 44px 0;">
            <table role="presentation" dir="{d}" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{SAND}" style="background:{SAND}; border-radius:18px;">
              <tr><td dir="{d}" align="{a}" style="padding:22px 28px 0;">{tag(c['bonus_tag'], INK, PAPER)}</td></tr>
              <tr><td dir="{d}" align="{a}" style="padding:4px 28px 0; font-family:{f}; color:{INK};">
                <span class="big2" style="font-size:52px; line-height:62px; font-weight:800; color:{INK};"><span dir="ltr">+{BONUS_MONTHS}</span></span>
                <span style="font-size:22px; line-height:30px; font-weight:700; color:{INK};">&nbsp;{c['bonus_label']}</span>
              </td></tr>
              <tr><td dir="{d}" align="{a}" style="padding:2px 28px 24px; font-family:{f}; font-size:15px; line-height:25px; font-weight:500; color:{UMBER};">{c['bonus_sub']}</td></tr>
            </table>
          </td></tr>

          <tr><td class="px" dir="{d}" align="{a}" style="padding:24px 44px 0; font-family:{f}; font-size:17px; line-height:29px; font-weight:500; color:{UMBER};">{c['after']}</td></tr>
          {cta_row}

          <!-- sign-off -->
          <tr><td class="px" dir="{d}" align="{a}" style="padding:34px 44px 0; font-family:{f}; font-size:17px; line-height:26px; font-weight:500; color:{UMBER};">{c['bye']}</td></tr>
          <tr><td class="px" dir="{d}" align="{a}" style="padding:2px 44px 40px; font-family:{f}; font-size:19px; line-height:28px; font-weight:800; color:{INK};">{c['sign']}</td></tr>
        </table>
        </div>'''


def email(v):
    lang = v['lang']
    pre = v.get('pre', 'هديتك من رنلّي: 3 أشهر مجاناً · Your Rennlli gift: 3 months free')
    title = 'شكراً لتسجيل اهتمامك برنلّي · Thank you from Rennlli'
    pill = lambda l, label, f: (
        f'<label for="l-{l}" class="pill pill-{l}" style="display:inline-block; cursor:pointer; '
        f'font-family:{f}; font-size:14px; line-height:34px; font-weight:700; padding:0 18px; border-radius:17px; '
        f'color:{PAPER}; border:1px solid #6A5A4F;">{label}</label>')
    on = f'background: {PAPER} !important; color: {INK} !important; border-color: {PAPER} !important;'
    off = f'background: transparent !important; color: {PAPER} !important; border-color: #6A5A4F !important;'
    return f"""<!doctype html>
<html lang="{lang}" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>{title}</title>
<!--
  Rennlli gift email, one template for Arabic and English. Generated by _build/write-gift.py: edit that, not this file.
  Fill {{{{lang}}}} (ar | en), {{{{first_name}}}}, {{{{cta_url}}}}, {{{{unsubscribe_url}}}} in your email tool.
-->
<!--[if mso]><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml><![endif]-->
<link href="https://fonts.googleapis.com/css2?family=Baloo+Bhaijaan+2:wght@500;700;800&display=swap" rel="stylesheet">
<style>
  body {{ margin: 0; padding: 0; -webkit-text-size-adjust: 100%; }}
  table {{ border-collapse: collapse; }}
  img {{ border: 0; line-height: 100%; outline: none; text-decoration: none; display: block; }}
  /* the recipient's language ({{{{lang}}}} on the wrapper); with no lang both show */
  .lang-ar .only-en, .lang-en .only-ar, .lang-ar .both-only, .lang-en .both-only {{ display: none !important; }}
  .lang-ar .pill-ar, .lang-en .pill-en {{ {on} }}
  @media (max-width: 620px) {{
    .wrap {{ width: 100% !important; }}
    .px {{ padding-left: 24px !important; padding-right: 24px !important; }}
    .h1 {{ font-size: 27px !important; line-height: 38px !important; }}
    .big {{ font-size: 68px !important; }}
    .big2 {{ font-size: 46px !important; }}
  }}
</style>
<style>
  /* Language switch, only in email apps that keep radio buttons (Apple Mail, iPhone, Samsung).
     Elsewhere these rules never match: no buttons, just the {{{{lang}}}} language. */
  .lang-in {{ display: none; }}
  #l-ar ~ .mail .langbar {{ display: block !important; max-height: none !important; overflow: visible !important; }}
  #l-ar:checked ~ .mail .only-ar, #l-en:checked ~ .mail .only-en {{ display: block !important; }}
  #l-ar:checked ~ .mail .only-en, #l-en:checked ~ .mail .only-ar,
  #l-ar:checked ~ .mail .both-only, #l-en:checked ~ .mail .both-only {{ display: none !important; }}
  #l-ar:checked ~ .mail .pill-ar, #l-en:checked ~ .mail .pill-en {{ {on} }}
  #l-ar:checked ~ .mail .pill-en, #l-en:checked ~ .mail .pill-ar {{ {off} }}
</style>
</head>
<body style="margin:0; padding:0; background:{SAND};">
<div style="display:none; max-height:0; overflow:hidden; mso-hide:all; font-size:1px; line-height:1px; color:{SAND};">{pre}&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;&#8199;&#847;</div>
<!--[if !mso]><!-->
<input type="radio" name="lang" id="l-ar" class="lang-in" style="display:none;">
<input type="radio" name="lang" id="l-en" class="lang-in" style="display:none;">
<!--<![endif]-->
<div class="mail lang-{lang}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{SAND}" style="background:{SAND};">
<tr><td align="center" style="padding:24px 12px 32px;">
  <table role="presentation" class="wrap" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px; max-width:600px;">

    <!-- header: ink with doodles, the logo, the language switch -->
    <tr><td bgcolor="{INK}" background="{IMG}/doodle-ink.png" style="background:{INK} url('{IMG}/doodle-ink.png') repeat; border-radius:20px 20px 0 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="padding:36px 24px 30px;">
          <img src="{IMG}/logo-loop.gif" width="96" height="137" alt="رنلّي · Rennlli" style="width:96px; height:auto;">
          <div class="langbar" style="display:none; max-height:0; overflow:hidden; mso-hide:all; padding-top:22px;">
            {pill('ar', 'العربية', AR)}&nbsp;&nbsp;{pill('en', 'English', EN)}
          </div>
        </td></tr>
      </table>
    </td></tr>

    <!-- body: paper card -->
    <tr><td bgcolor="{PAPER}" style="background:{PAPER};">
{section('ar', v)}
        <div class="both-only"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td class="px" style="padding:0 44px;"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="1" bgcolor="{SAND}" style="font-size:0; line-height:0; background:{SAND};">&nbsp;</td></tr></table></td></tr></table></div>
{section('en', v)}
    </td></tr>

    <!-- footer -->
    <tr><td bgcolor="{INK}" style="background:{INK}; border-radius:0 0 20px 20px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td align="center" style="padding:28px 24px 0;"><img src="{IMG}/footer-logo.png" width="68" height="32" alt="رنلّي" style="width:68px; height:auto;"></td></tr>
        <tr><td align="center" style="padding:14px 28px 30px; font-family:{AR}; font-size:12px; line-height:20px; color:#A8998C;">
          <span class="only-ar">وصلك هاد الإيميل لأنك سجّلت اهتمامك برنلّي.<br></span><span class="only-en" dir="ltr">You're getting this because you registered your interest in Rennlli.<br></span>
          <a href="{v['unsubscribe_url']}" style="color:{SAND}; text-decoration:underline;">إلغاء الاشتراك · Unsubscribe</a>
        </td></tr>
      </table>
    </td></tr>

  </table>
</td></tr>
</table>
</div>
</body>
</html>
"""


def copy_fragment(lang):
    """One language of the email as a plain card (no switch, no unsubscribe): render-gift-image.py draws it."""
    v = dict(hi={'ar': '{{hi_ar}}', 'en': '{{hi_en}}'}, cta_url=f'{SITE}/#try', unsubscribe_url='')
    body = section(lang, v, image=True)
    foot_ar = 'وصلك هاد الإيميل لأنك سجّلت اهتمامك برنلّي.'
    foot_en = "You're getting this because you registered your interest in Rennlli."
    foot = {'ar': foot_ar, 'en': f'<span dir="ltr">{foot_en}</span>'}[lang]
    html = f'''<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="{SAND}" style="background:{SAND};">
<tr><td align="center" style="padding:24px 12px 32px;">
  <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%; max-width:600px;">
    <tr><td align="center" bgcolor="{INK}" style="background:{INK} url('{IMG}/doodle-ink.png') repeat; border-radius:20px 20px 0 0; padding:36px 24px 30px;">
      <img src="{IMG}/logo-loop.gif" width="96" height="137" alt="رنلّي · Rennlli" style="display:block; width:96px; height:auto; border:0;">
    </td></tr>
    <tr><td bgcolor="{PAPER}" style="background:{PAPER};">{body}</td></tr>
    <tr><td align="center" bgcolor="{INK}" style="background:{INK}; border-radius:0 0 20px 20px; padding:28px 28px 30px;">
      <img src="{IMG}/footer-logo.png" width="68" height="32" alt="رنلّي" style="display:block; width:68px; height:auto; border:0; margin:0 auto;">
      <div style="padding-top:14px; font-family:{AR}; font-size:12px; line-height:20px; color:#A8998C;">{foot}</div>
    </td></tr>
  </table>
</td></tr>
</table>'''
    import re
    html = re.sub(r'<!--\[if mso\]>.*?<!\[endif\]-->\s*', '', html, flags=re.S)   # the Outlook button
    html = html.replace('<!--[if !mso]><!-->', '').replace('<!--<![endif]-->', '')
    html = re.sub(r'<!--.*?-->', '', html, flags=re.S)
    return html.replace(f'class="only-{lang}" ', '')


TEMPLATE = dict(lang='{{lang}}', first_name='{{first_name}}', cta_url='{{cta_url}}', unsubscribe_url='{{unsubscribe_url}}')
# the website's signup email (rennlli-website/api/_email.js) fills these itself
WEBSITE = dict(lang='{{lang}}', hi={'ar': '{{hi_ar}}', 'en': '{{hi_en}}'}, cta_url='{{cta_url}}',
               unsubscribe_url='{{unsubscribe_url}}', pre='{{preheader}}')
SAMPLE = dict(lang='ar', first_name='سارة', cta_url=SITE, unsubscribe_url='#')

if __name__ == '__main__':
    import json
    (ROOT / 'gift.html').write_text(email(TEMPLATE), encoding='utf-8')
    (ROOT / 'preview-gift.html').write_text(email(SAMPLE), encoding='utf-8')
    (ROOT / 'preview-gift-en.html').write_text(email(dict(SAMPLE, lang='en', first_name='Sara')), encoding='utf-8')
    (ROOT / 'preview-gift-both.html').write_text(email(dict(SAMPLE, lang='')), encoding='utf-8')
    import re
    # the website copy drops the note for email tools (it lists placeholders the site never uses)
    site_html = re.sub(r'<!--\n  Rennlli gift email.*?-->\n', '', email(WEBSITE), flags=re.S)
    js = ROOT.parent / 'rennlli-website' / 'api' / '_gift-template.js'
    js.write_text('// Generated by rennlli-email/_build/write-gift.py: edit that and run it, not this file.\n'
                  '// Placeholders: {{lang}} {{hi_ar}} {{hi_en}} {{cta_url}} {{unsubscribe_url}} {{preheader}} (filled in _email.js).\n'
                  f'export const OFFER = {json.dumps(dict(months=MONTHS, bonusMonths=BONUS_MONTHS, shareTarget=SHARE_TARGET))};\n'
                  f'export const GIFT_HTML = {json.dumps(site_html, ensure_ascii=False)};\n', encoding='utf-8')
    print('ok')

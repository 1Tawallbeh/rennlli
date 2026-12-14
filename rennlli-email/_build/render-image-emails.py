"""Rennlli picture emails, drawn as one image per language (1200 px wide, shown at 600 px).

python _build/render-image-emails.py        (run render-gift-image.py first if the gift copy changed)
  -> welcome-image-ar/en.png     sent automatically when someone registers interest
  -> activated-image-ar/en.png   sent automatically when someone publishes (activates) their card
  and copies them, plus gift-image-ar/en.png (the gift email, sent 30 minutes after signing up),
  to rennlli-website/assets/email/ as welcome-*, activated-*, gift-* (what the site's emails show).
After changing a picture, bump IMG_VERSION in rennlli-website/api/_email.js.

Same look as the gift email (render-gift-image.py): Chrome draws it with the real Rennlli font and vector logo.
Needs Google Chrome and Pillow.
"""
import importlib.util, os, shutil, subprocess, tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = ROOT.parent
CHROME = os.environ.get('CHROME', 'C:/Program Files/Google/Chrome/Application/chrome.exe')

spec = importlib.util.spec_from_file_location('write_gift', HERE / 'write-gift.py')
G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)
INK, PAPER, SAND, CARD, UMBER, SPARK = G.INK, G.PAPER, G.SAND, G.CARD, G.UMBER, G.SPARK

FONTS = REPO / 'rennlli-logo-vector' / 'fonts'
LOGO = {'ar': REPO / 'rennlli-logo-vector/svg/rennlli-logo-vertical-ar-600-reversed.svg',
        'en': REPO / 'rennlli-logo-vector/svg/rennlli-logo-vertical-600-reversed.svg'}
ASSETS = REPO / 'rennlli-website' / 'assets' / 'email'
F = "'Baloo Bhaijaan 2', Tahoma, Arial, sans-serif"
FOOT_LOGO = {'ar': REPO / 'rennlli-logo-vector/svg/rennlli-logo-horizontal-ar-600-reversed.svg',
             'en': REPO / 'rennlli-logo-vector/svg/rennlli-logo-horizontal-600-reversed.svg'}
# the reserve-your-link button: the link people make their card at
RESERVE = {'ar': dict(cta='يلا احجز رابطك', arrow='&#8598;', path='اسمك'), 'en': dict(cta='Reserve your link', arrow='&#8599;', path='yourname')}


def reserve_html(lang, F, SPARK, UMBER, INK):
    r = RESERVE[lang]; d = 'rtl' if lang == 'ar' else 'ltr'
    return (f'<span dir="{d}" style="display:inline-block; background:{SPARK}; color:#fff; font-family:{F}; font-size:18px; font-weight:800; '
            f'line-height:54px; padding:0 34px; border-radius:14px;">{r["cta"]} &nbsp;{r["arrow"]}</span>'
            f'<div dir="ltr" style="padding-top:10px; font-family:{F}; font-size:15px; line-height:22px; font-weight:500; color:{UMBER};">'
            f'rennlli.com/<b style="color:{INK}; font-weight:800;">{r["path"]}</b></div>')


def footer_logo(lang):
    # the full logo in the picture's language, centred and a little bigger than before
    return f'<img src="{FOOT_LOGO[lang].resolve().as_uri()}" alt="Rennlli" style="display:block; height:52px; width:auto; margin:0 auto;">'



ACTIVATED = {
    'ar': dict(
        dir='rtl',
        title='شكراً لأنك فعّلت بطاقتك على رنلّي',
        body='بطاقتك الرقمية صارت جاهزة، وصار عندك رابط واحد فيه كل معلوماتك. هيك بتستخدمها:',
        steps=[('icon-card', 'شارك رابطك', 'ابعته بأي محادثة، أو حطّه بالبايو وبالتوقيع.'),
               ('icon-qr', 'خلّيهم يمسحوا الكود', 'الـ QR على شاشتك، والناس بتحفظ رقمك بثانية.'),
               ('icon-wallet', 'حطّها بالمحفظة', 'ضيفها على Apple Wallet وخلّيها دايماً معك.')],
        tag='هديتك لسّا محفوظة',
        bonus_label='أشهر مجاناً',
        bonus_sub=f'شارك بطاقتك مع {G.SHARE_TARGET} شخص، وبنضيفلك {G.BONUS_MONTHS} أشهر مجاناً فوق هدية الإطلاق.',
        after='أي تعديل بتعمله على بطاقتك بيوصل فوراً لكل اللي معهم إياها.',
        cta='افتح بطاقتك', arrow='&#8598;',
        bye='تحياتي،', sign='محمد طوالبه - المؤسس',
    ),
    'en': dict(
        dir='ltr',
        title='Thank you for activating your Rennlli card',
        body='Your digital card is ready: one link with all your details. Here is how to use it:',
        steps=[('icon-card', 'Share your link', 'Send it in any chat, or put it in your bio and signature.'),
               ('icon-qr', 'Let them scan', 'Show the QR on your screen; they save your number in a second.'),
               ('icon-wallet', 'Add it to Wallet', 'Put it in Apple Wallet so it is always with you.')],
        tag='Your gift is still saved',
        bonus_label='months free',
        bonus_sub=f'Share your card with {G.SHARE_TARGET} people and we add {G.BONUS_MONTHS} more months, free, on top of your launch gift.',
        after='Any change you make to your card reaches everyone who has it, straight away.',
        cta='Open your card', arrow='&#8599;',
        bye='Best regards,', sign='Mohammad Tawallbeh - Founder',
    ),
}


WELCOME = {
    'ar': dict(
        dir='rtl',
        title='أهلاً فيك برنلّي',
        body='شكراً لأنك سجّلت اهتمامك. صرت من أوائل الناس على قائمتنا، وأول ما ينزل التطبيق رح تكون أول من يعرف.',
        steps=[('icon-card', 'بطاقة وحدة لكل شي', 'كل معلوماتك برابط واحد، بالعربي والإنجليزي.'),
               ('icon-qr', 'الـ QR بيحفظ رقمك', 'الناس بتمسح الكود وبتحفظ رقمك فوراً، حتى بدون إنترنت.'),
               ('icon-wallet', 'دايماً بجيبتك', 'على Apple Wallet، جاهزة بأي وقت.')],
        after='وبهالوقت، احجز رابط بطاقتك قبل ما حدا ياخده.',
        cta='جرّب البطاقة', arrow='&#8598;',
        bye='تحياتي،', sign='محمد طوالبه - المؤسس',
    ),
    'en': dict(
        dir='ltr',
        title='Welcome to Rennlli',
        body='Thank you for registering your interest. You are now one of the first on our list, and you will be the first to know when the app launches.',
        steps=[('icon-card', 'One card for everything', 'All your details in one link, in Arabic and English.'),
               ('icon-qr', 'A QR that saves your number', 'People scan it and save your number straight away, even offline.'),
               ('icon-wallet', 'Always in your pocket', 'In Apple Wallet, ready whenever you need it.')],
        after='Meanwhile, reserve your card link before someone else takes it.',
        cta='Try the card', arrow='&#8599;',
        bye='Best regards,', sign='Mohammad Tawallbeh - Founder',
    ),
}
EMAILS = {'welcome': WELCOME, 'activated': ACTIVATED}


def url(p):
    return Path(p).resolve().as_uri()


def card_html(kind, lang):
    c = EMAILS[kind][lang]
    d = c['dir']
    doodle = url(ASSETS / 'doodle-ink.png')
    steps = ''.join(f'''
      <tr><td style="padding:{0 if i == 0 else 18}px 0 0;">
        <table role="presentation" dir="{d}" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
          <td width="60" valign="top"><div style="width:52px; height:52px; border-radius:16px; background:{SAND}; text-align:center;">
            <img src="{url(ASSETS / (icon + '.png'))}" width="30" height="30" style="display:inline-block; margin-top:11px;"></div></td>
          <td valign="top" dir="{d}" style="padding-{'right' if d == 'rtl' else 'left'}:16px; text-align:{'right' if d == 'rtl' else 'left'};">
            <div style="font-family:{F}; font-size:19px; line-height:28px; font-weight:800; color:{PAPER};">{head}</div>
            <div style="font-family:{F}; font-size:15px; line-height:24px; font-weight:500; color:{CARD};">{sub}</div>
          </td></tr></table>
      </td></tr>''' for i, (icon, head, sub) in enumerate(c['steps']))
    faces = ''.join(f"@font-face {{ font-family: 'Baloo Bhaijaan 2'; font-weight: {w}; src: url('{url(FONTS / f)}'); }}\n"
                    for w, f in ((500, 'BalooBhaijaan2-Medium.ttf'), (700, 'BalooBhaijaan2-Bold.ttf'), (800, 'BalooBhaijaan2-ExtraBold.ttf')))
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
{faces}html, body {{ margin: 0; padding: 0; background: transparent; }}
table {{ border-collapse: collapse; }} img {{ border: 0; }} div {{ text-wrap: balance; }}
</style></head><body><div style="width:600px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center" style="background:{INK} url('{doodle}') repeat; border-radius:20px 20px 0 0; padding:36px 24px 30px;">
    <img src="{url(LOGO[lang])}" style="display:block; height:{150 if lang == 'ar' else 122}px; width:auto; margin:0 auto;">
  </td></tr>
  <tr><td dir="{d}" style="background:{PAPER}; padding:44px 44px 40px; text-align:center;">
    <div style="font-family:{F}; font-size:30px; line-height:42px; font-weight:800; color:{INK};">{c['title']}</div>
    <div style="padding-top:14px; font-family:{F}; font-size:17px; line-height:29px; font-weight:500; color:{UMBER};">{c['body']}</div>

    <!-- how to use it -->
    <div style="margin-top:28px; background:{INK} url('{doodle}') repeat; border-radius:20px; padding:30px 30px;">
      <table role="presentation" dir="{d}" width="100%" cellpadding="0" cellspacing="0" border="0">{steps}</table>
    </div>

    <!-- the sharing bonus, from the signup gift (activation email only) -->
    {'' if 'tag' not in c else f"""<div style="margin-top:14px; background:{SAND}; border-radius:20px; padding:26px 30px 26px;">
      <span style="display:inline-block; background:{INK}; color:{PAPER}; font-family:{F}; font-size:13px; line-height:24px; font-weight:700; padding:0 12px; border-radius:12px;">{c['tag']}</span>
      <div dir="{d}" style="padding-top:8px; font-family:{F}; color:{INK};">
        <span dir="ltr" style="font-size:52px; line-height:64px; font-weight:800;">+{G.BONUS_MONTHS}</span>
        <span style="font-size:24px; line-height:34px; font-weight:800; padding:0 8px;">{c['bonus_label']}</span>
      </div>
      <div style="padding-top:4px; font-family:{F}; font-size:15px; line-height:24px; font-weight:500; color:{UMBER};">{c['bonus_sub']}</div>
    </div>"""}

    <div style="padding-top:24px; font-family:{F}; font-size:17px; line-height:29px; font-weight:500; color:{UMBER};">{c['after']}</div>

    <!-- looks like a button: the whole picture links to the person's card page -->
    <div style="padding-top:22px;">{reserve_html(lang, F, SPARK, UMBER, INK) if kind == 'welcome' else f'''<span dir="{d}" style="display:inline-block; background:{SPARK}; color:#fff; font-family:{F}; font-size:18px; font-weight:800; line-height:54px; padding:0 34px; border-radius:14px;">{c['cta']} &nbsp;{c['arrow']}</span>'''}</div>

    <div style="padding-top:34px; font-family:{F}; font-size:17px; line-height:26px; font-weight:500; color:{UMBER};">{c['bye']}</div>
    <div style="padding-top:2px; font-family:{F}; font-size:19px; line-height:28px; font-weight:800; color:{INK};">{c['sign']}</div>
  </td></tr>
  <tr><td align="center" style="background:{INK}; border-radius:0 0 20px 20px; padding:28px 28px 30px;">
    {footer_logo(lang)}
    <div style="padding-top:14px; font-family:{F}; font-size:12px; line-height:20px; color:#A8998C;">rennlli.com</div>
  </td></tr>
</table></div></body></html>'''


def render(kind, lang, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / f'{kind}-{lang}.html'
        page.write_text(card_html(kind, lang), encoding='utf-8')
        shot = Path(tmp) / 'shot.png'
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
                        '--force-device-scale-factor=2', '--window-size=600,2600', '--default-background-color=00000000',
                        '--virtual-time-budget=3000', f'--screenshot={shot}', page.as_uri()],
                       check=True, capture_output=True, timeout=120)
        im = Image.open(shot).convert('RGBA')
        im = im.crop(im.getchannel('A').getbbox())
        im.save(out, optimize=True, dpi=(144, 144))
        return im.size


if __name__ == '__main__':
    for kind in EMAILS:
        for lang in ('ar', 'en'):
            out = ROOT / f'{kind}-image-{lang}.png'
            print(out.name, render(kind, lang, out), f'{out.stat().st_size // 1024} KB')
            shutil.copyfile(out, ASSETS / f'{kind}-{lang}.png')
    # the gift pictures from render-gift-image.py go live next to them
    for lang in ('ar', 'en'):
        src = ROOT / f'gift-image-{lang}.png'
        if src.exists():
            shutil.copyfile(src, ASSETS / f'gift-{lang}.png')
    print('copied to', ASSETS)

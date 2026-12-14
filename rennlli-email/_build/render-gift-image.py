"""The gift email as one image per language, for sending by copy and paste (e.g. Spacemail).

python _build/render-gift-image.py        (run write-gift.py first if the copy changed)
  -> gift-image-ar.png, gift-image-en.png   1200 px wide (2x), show at 600 px
  -> copy-gift.html                          pick the language, copy the image and the subject, paste

Same layout and copy as the HTML email (built from write-gift.py), but drawn by Chrome with the
real Rennlli font (Baloo Bhaijaan 2) and the vector logo, so it looks the same in every mail app.
Needs Google Chrome and Pillow.
"""
import re, base64, importlib.util, io, json, os, subprocess, tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
REPO = ROOT.parent
CHROME = os.environ.get('CHROME', 'C:/Program Files/Google/Chrome/Application/chrome.exe')

spec = importlib.util.spec_from_file_location('write_gift', HERE / 'write-gift.py')
G = importlib.util.module_from_spec(spec); spec.loader.exec_module(G)

FONTS = REPO / 'rennlli-logo-vector' / 'fonts'
LOGO = {'ar': REPO / 'rennlli-logo-vector/svg/rennlli-logo-vertical-ar-600-reversed.svg',
        'en': REPO / 'rennlli-logo-vector/svg/rennlli-logo-vertical-600-reversed.svg'}
ASSETS = REPO / 'rennlli-website' / 'assets' / 'email'
SUBJECTS = {'ar': f'شكراً لاهتمامك برنلّي، هديتك {G.MONTHS} أشهر مجاناً',
            'en': f'Thanks for your interest in Rennlli: {G.MONTHS} months free, on us'}
LINK = f'{G.SITE}/#try'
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


def url(p):
    return Path(p).resolve().as_uri()


def card_html(lang):
    h = G.copy_fragment(lang)
    # just the 600 px card, on a transparent page
    h = h.replace(f'bgcolor="{G.SAND}" style="background:{G.SAND};">\n<tr><td align="center" style="padding:24px 12px 32px;">',
                  'style="background:transparent;">\n<tr><td align="center" style="padding:0;">', 1)
    h = h.replace(f'{G.IMG}/doodle-ink.png', url(ASSETS / 'doodle-ink.png'))
    h, n1 = re.subn(r'<img[^>]*footer-logo\.png[^>]*>', footer_logo(lang), h, count=1)
    # "reserve your link" under the last paragraph, before the sign-off row
    btn = f'<tr><td align="center" style="padding:26px 44px 0;">{reserve_html(lang, G.AR if lang == "ar" else G.EN, G.SPARK, G.UMBER, G.INK)}</td></tr>\n'
    h, n2 = re.subn(r'(<tr><td class="px"[^>]*padding:34px 44px 0;)', lambda m: btn + m.group(1), h, count=1)
    assert n1 == 1 and n2 == 1, 'gift picture: footer logo or sign-off row not found'
    h = h.replace(f'<img src="{G.IMG}/logo-loop.gif" width="96" height="137" alt="رنلّي · Rennlli" style="display:block; width:96px; height:auto; border:0;">',
                  f'<img src="{url(LOGO[lang])}" alt="رنلّي · Rennlli" style="display:block; height:{150 if lang == "ar" else 122}px; width:auto; border:0; margin:0 auto;">')
    h = h.replace('{{hi_ar}}', 'مرحبا،').replace('{{hi_en}}', 'Hi,')
    # the line under the footer logo: the address to type, instead of the "why you got this" note
    foot = 'rennlli.com'
    h = h.replace('وصلك هاد الإيميل لأنك سجّلت اهتمامك برنلّي.', foot)
    h = h.replace("<span dir=\"ltr\">You're getting this because you registered your interest in Rennlli.</span>", foot)
    faces = ''.join(f"@font-face {{ font-family: 'Baloo Bhaijaan 2'; font-weight: {w}; src: url('{url(FONTS / f)}'); }}\n"
                    for w, f in ((500, 'BalooBhaijaan2-Medium.ttf'), (700, 'BalooBhaijaan2-Bold.ttf'), (800, 'BalooBhaijaan2-ExtraBold.ttf')))
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
{faces}html, body {{ margin: 0; padding: 0; background: transparent; }}
table {{ border-collapse: collapse; }}
</style></head><body><div style="width:600px">{h}</div></body></html>'''


def render(lang, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / f'card-{lang}.html'
        page.write_text(card_html(lang), encoding='utf-8')
        shot = Path(tmp) / 'shot.png'
        subprocess.run([CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
                        '--force-device-scale-factor=2', '--window-size=600,2400', '--default-background-color=00000000',
                        '--virtual-time-budget=3000', f'--screenshot={shot}', page.as_uri()],
                       check=True, capture_output=True, timeout=120)
        im = Image.open(shot).convert('RGBA')
        im = im.crop(im.getchannel('A').getbbox())
        im.save(out, optimize=True, dpi=(144, 144))
        return im.size


def copy_page(images):
    data = json.dumps({k: base64.b64encode(v).decode() for k, v in images.items()})
    subj = json.dumps(SUBJECTS, ensure_ascii=False)
    INK, PAPER, SAND, CARD, UMBER, SPARK, AR = G.INK, G.PAPER, G.SAND, G.CARD, G.UMBER, G.SPARK, G.AR
    return f'''<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>انسخ إيميل الهدية · Copy the gift email</title>
<!-- Generated by _build/render-gift-image.py: edit that, not this file. -->
<style>
  @font-face {{ font-family: 'Baloo Bhaijaan 2'; font-weight: 700; src: url('../rennlli-logo-vector/fonts/BalooBhaijaan2-Bold.ttf'); }}
  * {{ box-sizing: border-box; }}
  body {{ margin: 0; background: {SAND}; font-family: {AR}; color: {INK}; }}
  .bar {{ position: sticky; top: 0; z-index: 2; background: {INK}; color: {PAPER}; padding: 14px 16px; display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center; }}
  .seg {{ display: inline-flex; border: 1px solid #6A5A4F; border-radius: 20px; overflow: hidden; }}
  .seg button {{ font: 700 14px/34px {AR}; padding: 0 16px; border: 0; background: transparent; color: {PAPER}; cursor: pointer; }}
  .seg button[aria-pressed="true"] {{ background: {PAPER}; color: {INK}; }}
  .go {{ font: 700 15px/38px {AR}; padding: 0 20px; border: 0; border-radius: 20px; cursor: pointer; }}
  .go.main {{ background: {SPARK}; color: #fff; }}
  .go.sub {{ background: {PAPER}; color: {INK}; }}
  .msg {{ width: 100%; text-align: center; font-size: 13px; color: {CARD}; min-height: 18px; }}
  .how {{ max-width: 600px; margin: 18px auto 0; padding: 0 16px; font-size: 14px; line-height: 24px; color: {UMBER}; }}
  .pic {{ display: block; width: 100%; max-width: 600px; height: auto; margin: 16px auto 40px; }}
</style>
</head>
<body>
<div class="bar">
  <div class="seg" role="group" aria-label="اللغة">
    <button type="button" data-l="ar" aria-pressed="true">العربية</button>
    <button type="button" data-l="en" aria-pressed="false">English</button>
  </div>
  <button type="button" class="go main" id="cp">انسخ الصورة</button>
  <button type="button" class="go sub" id="cs">انسخ العنوان</button>
  <button type="button" class="go sub" id="cl">انسخ الرابط</button>
  <div class="msg" id="msg" aria-live="polite"></div>
</div>
<p class="how">١. اختار اللغة. ٢. «انسخ العنوان» والصقه بخانة الموضوع. ٣. «انسخ الصورة» والصقها (Ctrl+V) بنص الإيميل.
٤. إذا بدك الصورة تفتح الموقع: حدّدها بالإيميل واعمل لها رابط، والصق «انسخ الرابط».</p>
<img class="pic" id="pic" alt="">
<script>
const IMG = {data}, SUBJ = {subj}, LINK = {json.dumps(LINK)};
const ALT = {{ ar: 'شكراً لأنك سجّلت اهتمامك برنلّي: 3 أشهر مجاناً أول ما ينزل التطبيق، و3 كمان لما تشارك بطاقتك مع 30 شخص', en: 'Thank you for registering your interest in Rennlli: 3 months free at launch, and 3 more when you share your card with 30 people' }};
let lang = 'ar';
const pic = document.getElementById('pic'), msg = document.getElementById('msg');
const blob = l => new Blob([Uint8Array.from(atob(IMG[l]), c => c.charCodeAt(0))], {{ type: 'image/png' }});
function show() {{ pic.src = 'data:image/png;base64,' + IMG[lang]; pic.alt = ALT[lang]; }}
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => {{
  lang = b.dataset.l; document.querySelectorAll('.seg button').forEach(x => x.setAttribute('aria-pressed', String(x === b))); show();
}});
function say(t) {{ msg.textContent = t; clearTimeout(say.t); say.t = setTimeout(() => msg.textContent = '', 2500); }}
async function text(t) {{
  try {{ await navigator.clipboard.writeText(t); }}
  catch (e) {{ const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); }}
}}
document.getElementById('cp').onclick = async () => {{
  try {{ await navigator.clipboard.write([new ClipboardItem({{ 'image/png': blob(lang) }})]); say('تم نسخ الصورة ✓ الصقها بنص الإيميل'); }}
  catch (e) {{
    const r = document.createRange(); r.selectNode(pic); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
    const ok = document.execCommand('copy'); s.removeAllRanges();
    say(ok ? 'تم نسخ الصورة ✓ الصقها بنص الإيميل' : 'ما زبط النسخ: كليك يمين على الصورة ← Copy image');
  }}
}};
document.getElementById('cs').onclick = async () => {{ await text(SUBJ[lang]); say('تم نسخ العنوان ✓'); }};
document.getElementById('cl').onclick = async () => {{ await text(LINK); say('تم نسخ الرابط ✓'); }};
show();
</script>
</body>
</html>
'''


if __name__ == '__main__':
    imgs = {}
    for lang in ('ar', 'en'):
        out = ROOT / f'gift-image-{lang}.png'
        print(out.name, render(lang, out), f'{out.stat().st_size // 1024} KB')
        imgs[lang] = out.read_bytes()
    (ROOT / 'copy-gift.html').write_text(copy_page(imgs), encoding='utf-8')
    print('copy-gift.html')

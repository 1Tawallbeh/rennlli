"""Rennlli's playful Arabic picture emails ("قسم العلاقات العامة جداً", "قسم الدلال", ...).

python _build/render-fun-emails.py
  -> <key>-ar.png for every email below, into rennlli-website/assets/email/
  -> rennlli-website/api/_fun.js: their subjects, plain text, link and picture sizes (used by _email.js)
"hello" goes out by itself 30 minutes after the welcome email; the rest are picked in the admin page (/velvet-turnip).
After changing a picture, bump PIC_V in rennlli-website/api/_email.js.

Same look and tools as render-image-emails.py: Chrome draws it with the Rennlli font and vector logo. Needs Chrome and Pillow.
"""
import html, importlib.util, json, re, subprocess, tempfile
from pathlib import Path
from PIL import Image

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location('rie', HERE / 'render-image-emails.py')
R = importlib.util.module_from_spec(spec); spec.loader.exec_module(R)
INK, PAPER, SAND, CARD, UMBER, SPARK, F, ASSETS, url = R.INK, R.PAPER, R.SAND, R.CARD, R.UMBER, R.SPARK, R.F, R.ASSETS, R.url
MUTED = '#8F7661'
API = R.REPO / 'rennlli-website' / 'api' / '_fun.js'
INSTAGRAM = 'https://www.instagram.com/rennlli.app/'

# blocks: ('p', text) paragraph · ('b', text) bold line · ('n', text) small note · ('ol', [..]) numbered steps
#         ('ul', [..]) steps that start with their own emoji · ('sign', [..]) signature lines · ('poem', [..]) sung lines
#         ('cta', None) puts the button there instead of at the end
# cta: 'reserve' (make your card), 'open' (open Rennlli), 'join' (sign up) or 'insta' (follow on Instagram)
EMAILS = [
  dict(key='invite', title='دعوة للتسجيل', kicker='💌 دعوة شخصية', cta='join', link='/#interest',
       subject='عنا إلك دعوة شخصية من رنلّي 💌',
       blocks=[('p', 'ألووو؟ 📞'), ('p', 'معك قسم العلاقات العامة جداً من رنلّي!'), ('p', 'عنا إلك دعوة شخصية، ومش Spam زي ما ممكن تفكر. 😂'),
               ('b', 'قررنا نوسّع دائرة معارفنا، ووقع الاختيار عليك!'), ('p', 'حابين ندعوك تنضم لعالم رنلّي، المكان اللي فيه:'),
               ('ul', ['📇 كرتك الرقمي بدل ألف كرت ورقي.', '🤝 علاقاتك المهنية بمكان واحد.', '📲 مشاركة معلوماتك صارت أسهل من إنك تحكي: ابعثلي رقمك!']),
               ('p', 'يعني باختصار...'), ('b', 'إنت عليك تتعرّف، تشارك، وتتواصل. واحكيله «رنلّي»'), ('cta', None),
               ('p', 'وبالمناسبة، الدعوة مش محدودة الوقت...'), ('p', 'بس إحنا متحمسين، فلو تسجّل هسا بنكون ممنونين. 🥹'),
               ('sign', ['مع فائق الدلال والاحترام،', 'قسم العلاقات العامة جداً', 'Rennlli 🤎']),
               ('n', 'P.S. إذا سألوك مين عرّفك علينا، احكيلهم العلاقات العامة جداً. إحنا بنحب السمعة الحلوة. 😂')]),
  dict(key='hello', title='ألووو؟ (تلقائي بعد الترحيب)', kicker='📞 قسم العلاقات العامة جداً', cta='reserve', link='/#try',
       subject='ألو؟ معك قسم العلاقات العامة جداً 🤎',
       blocks=[('p', 'ألووو؟ 📞'), ('p', 'معك قسم العلاقات العامة جداً في رنلّي!'), ('p', 'بنحكي معك بخصوص موضوع مهم جداً...'),
               ('b', 'تم رصد علاقة مهنية جديدة في المنطقة. 👀'),
               ('p', 'وبعد مراجعة طلبك، ومراجعة لجنة الدلال، قررنا نرحّب فيك رسمياً بين جماعة رنلّي.'),
               ('p', 'من اليوم، كروتك وعلاقاتك إلها بيت واحد.'), ('p', 'بس رجاءً لا توزع رقمك عشوائياً، إحنا بنحب التنظيم.'),
               ('b', 'أهلاً فيك 🤎'), ('sign', ['قسم العلاقات العامة جداً']), ('n', 'نحن نأخذ علاقاتك على محمل الجد، بس مش كثير.')]),
  dict(key='comeback', title='اللي راح ممكن يرجع', kicker='📞 قسم العلاقات العامة جداً', cta='open', link='/',
       subject='اللي راح ممكن يرجع؟ 👀',
       blocks=[('p', 'مساء العلاقات القديمة والجديدة!'), ('p', 'ألو؟ معك قسم العلاقات العامة جداً.'), ('p', 'صارلنا فترة ما سمعنا صوتك!'),
               ('b', 'وينك؟ اختفيت؟ غيرت رقمك؟ ولا لقيت حدا غيرنا؟ 💔'), ('p', 'على كل حال، إحنا مؤمنين إنه:'),
               ('poem', ['اللي راح ممكن يرجع،', 'واللي ضاع رقمه ممكن نلاقيه،', 'واللي حكيت معه مرة بمؤتمر ولسه بتتذكر وجهه... يمكن هاي فرصتك ترجع تتواصل معه.']),
               ('p', 'يلا، افتح رنلّي وخلي علاقاتك ترجع للحياة.'), ('sign', ['قسم العلاقات العامة جداً 🤎']), ('n', 'ملاحظة: الرجعة حلوة، بس لا ترجع للإكس.')]),
  dict(key='private', title='عرض ما بنقدر نحكيه بالتلفون', kicker='🤫 عرض خاص', cta='insta', link=INSTAGRAM,
       subject='ممكن نحكي معك على انفراد؟ 📞👀',
       blocks=[('p', 'أهلًا، معك رنلّي.'), ('p', 'عنا عرض خاص إلك، بس ما بنحب نحكي بالتفاصيل بالإيميلات الرسمية...'), ('p', 'خلّينا نختصر:'),
               ('ul', ['👆 إنت تعمل Follow، وإحنا ندلّعك.', '💬 إنت تعمل Mention، وإحنا نفرح فيك.', '🎁 إنت تنشر هالإيميل، وإحنا نجهّز هديتك!']),
               ('b', 'لا تخلي العرض يروح عليك، إحنا مش كل يوم بنصير كرماء هيك. 😂🤎')]),
  dict(key='notseen', title='لا تعمل حالك مش شايفنا', kicker='👀 وين الحماس؟', cta='insta', link=INSTAGRAM,
       subject='لا تعمل حالك مش شايفنا 😂',
       blocks=[('p', 'يعني صرت من رنلّي وبدك تسكت؟ 👀'), ('p', 'وين الحماس؟ وين الفشخرة؟ وين الستوري؟ 😂'), ('p', 'يلا ورجينا إبداعك:'),
               ('ol', ['خذ Screenshot للإيميل.', 'نزّله على Instagram Story.', 'اعملنا Tag @rennlli.app.']),
               ('p', 'بدنا نشوف مين من عيلتنا بفشخر فينا!'), ('b', 'وإذا ما عملت منشن... بنزعل، بس مش كثير. 🤎')]),
  dict(key='jealous', title='خليهم يغاروا شوي', kicker='😎 للناس الراقية', cta='insta', link=INSTAGRAM,
       subject='خليهم يغاروا شوي 👀🤎',
       blocks=[('p', 'يا مرحبا بالناس الراقية! 😎'), ('p', 'رسميًا صرت من عيلة رنلّي!'), ('p', 'بس بيني وبينك... مش حلو تحتفظ بهالخبر لحالك.'),
               ('ul', ['📸 صوّر الإيميل.', '📲 نزّله على الستوري.', '🤎 واعملنا منشن @rennlli.app.']),
               ('p', 'وخلي أصحابك يسألوا: شو رنلّي؟ ومن وين طلعتلنا؟'), ('b', 'مش ذنبنا إنك سبقتهم! 😂'), ('sign', ['رنلّي بتحبك 🟤'])]),
  dict(key='bill', title='افتح، مش فاتورة كهربا', kicker='🎁 هدية من رنلّي', cta='insta', link=INSTAGRAM,
       subject='افتح، مش فاتورة كهربا! 😂',
       blocks=[('p', 'لا تخاف، ما عليك تدفع إشي!'), ('p', 'بالعكس، في هدية إلك من رنلّي. 🎁'), ('p', 'بس بدنا منك شوية حب:'),
               ('ol', ['Follow لـ @rennlli.app.', 'انشر هالإيميل على الستوري.', 'اعملنا Mention.']),
               ('b', 'أول مرة الإيميل بجيبلك إشي بدل ما يطلب منك مصاري! 😂🤎')]),
  dict(key='birthday', title='مش عيد ميلادك، بس مين مهتم؟', kicker='🎂 احتفال بدون مناسبة', cta='insta', link=INSTAGRAM,
       subject='مش عيد ميلادك، بس مين مهتم؟ 🎂😂',
       blocks=[('p', 'مين حكى لازم يكون عيد ميلادك عشان تاخد هدية؟'), ('p', 'إنت إنسان مهم، حتى لو التقويم مش معترف فيك. 😂'),
               ('p', 'رنلّي عندها إلك هدية، وبدنا بالمقابل شوية حب!'),
               ('ol', ['Follow لـ @rennlli.app.', 'شارك هالإيميل على الستوري.', 'اعملنا Mention.']),
               ('b', 'لا تنسى، إحنا بنحتفل فيك بدون مناسبة! 🤎🟤')]),
  dict(key='broke', title='وضعك المادي ما بسمح؟', kicker='💸 آخر الشهر', cta='insta', link=INSTAGRAM,
       subject='وضعك المادي ما بسمح؟ تعال هون 😂',
       blocks=[('p', 'عارفين إن آخر الشهر صعب...'), ('p', 'وعارفين إن كلمة Gift Card بتخليك تبتسم. 😂'), ('p', 'بس اليوم مش جايين نبيعك إشي!'),
               ('p', 'عنا هدية إلك من رنلّي. 🎁'),
               ('ol', ['اعمل Follow لـ @rennlli.app.', 'شارك هالإيميل على الستوري.', 'اعملنا Mention.']),
               ('b', 'اليوم إنت المستفيد، مش البطاقة البنكية! 🤎')]),
  dict(key='report', title='بلاغ رسمي: مش عاملنا Follow', kicker='🚨 بلاغ رسمي', cta='insta', link=INSTAGRAM,
       subject='بلاغ رسمي: إنت مش عاملنا Follow! 🚨',
       blocks=[('p', 'وصلنا تقرير خطير...'), ('p', 'في شخص صار من عيلة رنلّي، بس لسه مش عامل Follow! 😳'),
               ('b', 'المشتبه فيه: إنت.'), ('p', 'التهمة: تفويت محتوى حلو وهدية مستحقة. 😂'), ('p', 'الحل:'),
               ('ol', ['Follow لـ @rennlli.app.', 'انشر هالإيميل على الستوري.', 'اعملنا Mention.']),
               ('p', 'بعد تنفيذ المطلوب، بنحكيلك كيف تستلم هديتك! 🎁'), ('b', 'القضية بتنتهي لما نشوف المنشن. 🤎')]),
  dict(key='pamper', title='ألو؟ معك قسم الدلال', kicker='📞 قسم الدلال', cta='insta', link=INSTAGRAM,
       subject='ألو؟ معك قسم الدلال 📞🤎',
       blocks=[('p', 'ألووو؟ أستاذنا معك؟ 👀'), ('p', 'معك قسم الدلال في رنلّي، بنحكي معك بخصوص موضوع مهم جدًا...'),
               ('p', 'لاحظنا إنك صرت من عيلتنا، ولسه ما دلّعناك بهدية! وهاي ثغرة لازم نسكّرها فورًا. 😂'),
               ('b', 'عشان هيك، قررنا نخصصلك هدية من رنلّي! 🎁'), ('p', 'بس قبل ما نبعتها، بدنا منك 3 شغلات:'),
               ('ol', ['اعمل Follow لـ @rennlli.app.', 'صوّر هالإيميل وانشره على الستوري.', 'اعملنا Mention عشان نقدر نوصلّك هديتك.']),
               ('poem', ['🎶 يا حلو يا حلو، اعمل فولو...', 'والهدية من رنلّي بتوصلك عالطول! 😂']),
               ('b', 'خلص، هيك بنكون دلّعناك ودلّعتنا معك!'), ('sign', ['مع محبة كبيرة،', 'قسم الدلال – رنلّي 🤎🟤']),
               ('n', 'ملاحظة: المكالمة مسجلة لأغراض الدلال فقط. 😂')]),
  dict(key='violation', title='إشعار مخالفة: الدلال منخفض', kicker='🚨 إشعار مخالفة', cta='insta', link=INSTAGRAM,
       subject='🚨 إشعار مخالفة: مستوى الدلال منخفض!',
       blocks=[('p', 'السيد المحترم،'), ('p', 'بعد مراجعة ملفك في رنلّي، تبيّن أنك لم تحصل على جرعتك الكافية من الدلال!'),
               ('p', 'وهذا مخالف لقوانين قسم الدلال. 😂'), ('b', 'وعليه، تقرر منحك هدية فورية بشرط:'),
               ('ol', ['Follow لـ @rennlli.app.', 'مشاركة هذا الإيميل على الستوري.', 'Mention لحسابنا.']),
               ('b', 'يرجى تنفيذ العقوبة فورًا، وشكرًا لتعاونك! 🤎'), ('sign', ['قسم الدلال – رنلّي'])]),
  dict(key='relation', title='قسم العلاقات... مش ارتباط', kicker='🤎 قسم العلاقات', cta='insta', link=INSTAGRAM,
       subject='معك قسم العلاقات... لا تخاف مش ارتباط 😂',
       blocks=[('p', 'أهلًا يا صاحب العلاقات الحلوة!'), ('p', 'إحنا في رنلّي بنهتم بعلاقاتك، بس اليوم جايين نحكي عن علاقتنا إحنا فيك. 👀'),
               ('p', 'بدنا نضل على تواصل، ونحب نشوفك معنا على Instagram!'),
               ('ol', ['اعمل Follow لـ @rennlli.app.', 'شارك هالإيميل على الستوري.', 'اعملنا Mention.']),
               ('p', 'وعشان العلاقة تضل حلوة، في إلك هدية منّا! 🎁'), ('b', 'علاقاتك المهنية بمكان واحد، ودلالك علينا. 🤎')]),
]


def t(s):
    # escape, keep Latin words and the handle reading left to right inside Arabic lines
    s = html.escape(s)
    return re.sub(r'(P\.S\.|@[A-Za-z][A-Za-z.]*[A-Za-z]|[A-Za-z][A-Za-z ]*[A-Za-z])', r'<bdi dir="ltr">\1</bdi>', s)


def blocks_html(blocks, e=None):
    out = []
    for kind, v in blocks:
        if kind == 'cta':
            out.append(f'<div style="padding-top:26px; padding-bottom:6px;">{cta_html(e)}</div>')
        elif kind == 'p':
            out.append(f'<div style="padding-top:14px; font-size:19px; line-height:32px; font-weight:500; color:{UMBER};">{t(v)}</div>')
        elif kind == 'b':
            out.append(f'<div style="padding-top:18px; font-size:22px; line-height:34px; font-weight:800; color:{INK};">{t(v)}</div>')
        elif kind == 'n':
            out.append(f'<div style="padding-top:22px; font-size:14px; line-height:22px; font-weight:500; color:{MUTED};">{t(v)}</div>')
        elif kind == 'sign':
            out.append(f'<div style="padding-top:26px; font-size:18px; line-height:28px; font-weight:800; color:{INK};">{"<br>".join(t(x) for x in v)}</div>')
        elif kind == 'poem':
            out.append(f'<div style="margin:20px auto 0; padding:16px 22px; border-right:4px solid {SPARK}; background:#FBF7F1; border-radius:12px; text-align:right; '
                       f'font-size:18px; line-height:31px; font-weight:700; color:{INK};">{"<br>".join(t(x) for x in v)}</div>')
        elif kind in ('ol', 'ul'):
            rows = []
            for i, item in enumerate(v):
                if kind == 'ol':
                    mark = f'<div style="width:38px; height:38px; border-radius:19px; background:{SPARK}; color:#fff; text-align:center; font-size:19px; line-height:40px; font-weight:800;">{i + 1}</div>'
                    text = item
                else:
                    em, text = item.split(' ', 1)
                    mark = f'<div style="width:38px; height:38px; border-radius:12px; background:{SAND}; text-align:center; font-size:20px; line-height:40px;">{em}</div>'
                rows.append(f'<tr><td width="50" valign="middle" style="padding:{0 if i == 0 else 14}px 0 0;">{mark}</td>'
                            f'<td dir="rtl" valign="middle" style="padding:{0 if i == 0 else 14}px 14px 0 0; text-align:right; font-size:18px; line-height:28px; font-weight:700; color:{PAPER};">{t(text)}</td></tr>')
            out.append(f'<div style="margin-top:22px; background:{INK} url(\'{url(ASSETS / "doodle-ink.png")}\') repeat; border-radius:20px; padding:24px 26px;">'
                       f'<table role="presentation" dir="rtl" width="100%" cellpadding="0" cellspacing="0" border="0">{"".join(rows)}</table></div>')
    return '\n'.join(out)


def cta_html(e):
    btn = lambda label: (f'<span dir="rtl" style="display:inline-block; background:{SPARK}; color:#fff; font-family:{F}; font-size:19px; font-weight:800; '
                         f'line-height:56px; padding:0 36px; border-radius:14px;">{label} &nbsp;&#8598;</span>')
    if e['cta'] == 'reserve':
        return R.reserve_html('ar', F, SPARK, UMBER, INK)
    if e['cta'] == 'join':
        return btn('انضم لرنلّي') + f'<div dir="ltr" style="padding-top:10px; font-size:15px; line-height:22px; font-weight:500; color:{UMBER};">rennlli.com</div>'
    if e['cta'] == 'open':
        return btn('افتح رنلّي') + f'<div dir="ltr" style="padding-top:10px; font-size:15px; line-height:22px; font-weight:500; color:{UMBER};">rennlli.com</div>'
    return btn('تابعنا على إنستغرام') + f'<div dir="ltr" style="padding-top:10px; font-size:17px; line-height:24px; font-weight:800; color:{INK};">@rennlli.app</div>'


def card_html(e):
    doodle = url(ASSETS / 'doodle-ink.png')
    faces = ''.join(f"@font-face {{ font-family: 'Baloo Bhaijaan 2'; font-weight: {w}; src: url('{url(R.FONTS / f)}'); }}\n"
                    for w, f in ((500, 'BalooBhaijaan2-Medium.ttf'), (700, 'BalooBhaijaan2-Bold.ttf'), (800, 'BalooBhaijaan2-ExtraBold.ttf')))
    title = t(e['subject'])
    return f'''<!doctype html><html><head><meta charset="utf-8"><style>
{faces}html, body {{ margin: 0; padding: 0; background: transparent; }}
body {{ font-family: {F}; }} table {{ border-collapse: collapse; }} img {{ border: 0; }} div {{ text-wrap: balance; }}
</style></head><body><div style="width:600px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0">
  <tr><td align="center" style="background:{INK} url('{doodle}') repeat; border-radius:20px 20px 0 0; padding:34px 24px 30px;">
    <img src="{url(R.LOGO['ar'])}" style="display:block; height:118px; width:auto; margin:0 auto;">
    <div style="padding-top:20px;"><span dir="rtl" style="display:inline-block; background:{SAND}; color:{INK}; font-size:16px; line-height:36px; font-weight:800; padding:0 18px; border-radius:18px;">{t(e['kicker'])}</span></div>
  </td></tr>
  <tr><td dir="rtl" style="background:{PAPER}; padding:40px 44px 40px; text-align:center;">
    <div style="font-size:29px; line-height:42px; font-weight:800; color:{INK};">{title}</div>
    <div style="width:56px; height:4px; border-radius:2px; background:{SPARK}; margin:18px auto 6px;"></div>
    {blocks_html(e['blocks'], e)}
    {'' if any(k == 'cta' for k, _ in e['blocks']) else f'<div style="padding-top:30px;">{cta_html(e)}</div>'}
  </td></tr>
  <tr><td align="center" style="background:{INK}; border-radius:0 0 20px 20px; padding:28px 28px 30px;">
    {R.footer_logo('ar')}
    <div style="padding-top:14px; font-size:12px; line-height:20px; color:#A8998C;">rennlli.com</div>
  </td></tr>
</table></div></body></html>'''


def plain(e):
    out = []
    for kind, v in e['blocks']:
        if kind == 'cta': out.append('انضم من هون:\n{link}')
        elif kind == 'ol': out.append('\n'.join(f'{i + 1}. {x}' for i, x in enumerate(v)))
        elif kind in ('ul', 'sign', 'poem'): out.append('\n'.join(v))
        else: out.append(v)
    return '\n\n'.join(out)


def render(e, out):
    with tempfile.TemporaryDirectory() as tmp:
        page = Path(tmp) / f'{e["key"]}.html'
        page.write_text(card_html(e), encoding='utf-8')
        shot = Path(tmp) / 'shot.png'
        subprocess.run([R.CHROME, '--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files',
                        '--force-device-scale-factor=2', '--window-size=600,3200', '--default-background-color=00000000',
                        '--virtual-time-budget=3000', f'--screenshot={shot}', page.as_uri()],
                       check=True, capture_output=True, timeout=120)
        im = Image.open(shot).convert('RGBA')
        im = im.crop(im.getchannel('A').getbbox())
        im.save(out, optimize=True, dpi=(144, 144))
        return im.size


if __name__ == '__main__':
    meta = {}
    for e in EMAILS:
        out = ASSETS / f'{e["key"]}-ar.png'
        w, h = render(e, out)
        print(out.name, (w, h), f'{out.stat().st_size // 1024} KB')
        meta[e['key']] = dict(title=e['title'], link=e['link'], subject=e['subject'],
                              body='مرحبا {name}،\n\n' + plain(e), size=[w // 2, round(h / 2)])
    API.write_text('// Made by rennlli-email/_build/render-fun-emails.py: edit the texts there and run it again.\n'
                   '// The playful Arabic picture emails: subject, plain text (the text part, and its first line above the picture), link, picture size.\n'
                   f'export const FUN = {json.dumps(meta, ensure_ascii=False, indent=1)};\n', encoding='utf-8')
    print('wrote', API)

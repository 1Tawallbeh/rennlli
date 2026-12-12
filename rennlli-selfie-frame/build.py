"""Rennlli selfie frame: print-ready PDF (CMYK, bleed, cut paths) + editable SVG.

Run:  python build.py
Out:  out/print/*.pdf   out/svg/*.svg   out/preview/*.png

Everything is drawn in millimetres, y pointing down, origin at the top-left
corner of the TRIM (the finished 600 x 900 mm piece). Bleed runs from -3 to +3
beyond it. All type is shaped with HarfBuzz and outlined, so the PDF carries no
fonts.
"""
import math, re, zlib, datetime
import xml.etree.ElementTree as ET
from xml.sax.saxutils import escape as esc
from pathlib import Path

import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.basePen import BasePen

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
FONTS = ROOT / 'rennlli-logo-vector' / 'fonts'
LOGO = ROOT / 'rennlli-logo-vector' / 'svg'
DOODLE = ROOT / 'rennlli-social-kit' / '01-doodle-backgrounds'
OUT = HERE / 'out'

W, H, BLEED = 600.0, 900.0, 3.0
KAPPA = 0.5522847498
SAFE = 20.0           # minimum distance from any cut line to text / logo

# ---------------------------------------------------------------- geometry
# A path is a list of ops: ('M',x,y) ('L',x,y) ('C',x1,y1,x2,y2,x,y) ('Z',)

def mat_mul(m1, m2):
    a1, b1, c1, d1, e1, f1 = m1
    a2, b2, c2, d2, e2, f2 = m2
    return (a1*a2 + c1*b2, b1*a2 + d1*b2,
            a1*c2 + c1*d2, b1*c2 + d1*d2,
            a1*e2 + c1*f2 + e1, b1*e2 + d1*f2 + f1)

IDENT = (1, 0, 0, 1, 0, 0)

def m_translate(x, y=0): return (1, 0, 0, 1, x, y)
def m_scale(sx, sy=None): return (sx, 0, 0, sx if sy is None else sy, 0, 0)
def m_rotate(a, cx=0, cy=0):
    r = math.radians(a); c, s = math.cos(r), math.sin(r)
    m = (c, s, -s, c, 0, 0)
    return mat_mul(mat_mul(m_translate(cx, cy), m), m_translate(-cx, -cy))

def parse_transform(t):
    m = IDENT
    for name, args in re.findall(r'(\w+)\s*\(([^)]*)\)', t or ''):
        v = [float(x) for x in re.split(r'[\s,]+', args.strip()) if x]
        if name == 'translate': mm = m_translate(v[0], v[1] if len(v) > 1 else 0)
        elif name == 'scale': mm = m_scale(v[0], v[1] if len(v) > 1 else None)
        elif name == 'rotate': mm = m_rotate(*v)
        elif name == 'matrix': mm = tuple(v)
        else: raise ValueError(name)
        m = mat_mul(m, mm)
    return m

def apply(m, ops):
    a, b, c, d, e, f = m
    out = []
    for op in ops:
        if op[0] == 'Z': out.append(op); continue
        pts = op[1:]
        q = []
        for i in range(0, len(pts), 2):
            x, y = pts[i], pts[i+1]
            q += [a*x + c*y + e, b*x + d*y + f]
        out.append((op[0], *q))
    return out

def m_scale_factor(m):
    return math.sqrt(abs(m[0]*m[3] - m[1]*m[2]))

def arc_to_cubics(x1, y1, rx, ry, phi, fa, fs, x2, y2):
    if rx == 0 or ry == 0: return [('L', x2, y2)]
    phi = math.radians(phi); cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x1 - x2)/2, (y1 - y2)/2
    x1p, y1p = cp*dx + sp*dy, -sp*dx + cp*dy
    rx, ry = abs(rx), abs(ry)
    lam = x1p**2/rx**2 + y1p**2/ry**2
    if lam > 1: rx *= math.sqrt(lam); ry *= math.sqrt(lam)
    num = rx*rx*ry*ry - rx*rx*y1p*y1p - ry*ry*x1p*x1p
    den = rx*rx*y1p*y1p + ry*ry*x1p*x1p
    co = math.sqrt(max(0, num/den)) * (-1 if fa == fs else 1)
    cxp, cyp = co*rx*y1p/ry, -co*ry*x1p/rx
    cx = cp*cxp - sp*cyp + (x1 + x2)/2
    cy = sp*cxp + cp*cyp + (y1 + y2)/2
    def ang(ux, uy, vx, vy):
        a = math.atan2(ux*vy - uy*vx, ux*vx + uy*vy); return a
    t1 = ang(1, 0, (x1p - cxp)/rx, (y1p - cyp)/ry)
    dt = ang((x1p - cxp)/rx, (y1p - cyp)/ry, (-x1p - cxp)/rx, (-y1p - cyp)/ry)
    if not fs and dt > 0: dt -= 2*math.pi
    if fs and dt < 0: dt += 2*math.pi
    n = max(1, math.ceil(abs(dt)/(math.pi/2) - 1e-9))
    d = dt/n; al = 4/3*math.tan(d/4)
    out = []
    def pt(t): return (cx + rx*math.cos(t)*cp - ry*math.sin(t)*sp,
                       cy + rx*math.cos(t)*sp + ry*math.sin(t)*cp)
    def der(t): return (-rx*math.sin(t)*cp - ry*math.cos(t)*sp,
                        -rx*math.sin(t)*sp + ry*math.cos(t)*cp)
    t = t1
    for _ in range(n):
        p0, p3 = pt(t), pt(t + d); d0, d3 = der(t), der(t + d)
        out.append(('C', p0[0] + al*d0[0], p0[1] + al*d0[1],
                    p3[0] - al*d3[0], p3[1] - al*d3[1], p3[0], p3[1]))
        t += d
    return out

def parse_d(d):
    toks = re.findall(r'[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?', d)
    ops, i, cmd = [], 0, None
    cx = cy = sx = sy = 0.0; lc = lq = None
    def num():
        nonlocal i; v = float(toks[i]); i += 1; return v
    while i < len(toks):
        if re.match(r'[A-Za-z]', toks[i]): cmd = toks[i]; i += 1
        rel = cmd.islower(); C = cmd.upper()
        ox, oy = (cx, cy) if rel else (0, 0)
        if C == 'Z':
            ops.append(('Z',)); cx, cy = sx, sy; lc = lq = None; continue
        if C == 'M':
            cx, cy = num() + ox, num() + oy; sx, sy = cx, cy
            ops.append(('M', cx, cy)); cmd = 'l' if rel else 'L'; lc = lq = None; continue
        if C == 'L':
            cx, cy = num() + ox, num() + oy; ops.append(('L', cx, cy)); lc = lq = None
        elif C == 'H':
            cx = num() + ox; ops.append(('L', cx, cy)); lc = lq = None
        elif C == 'V':
            cy = num() + (cy if rel else 0); ops.append(('L', cx, cy)); lc = lq = None
        elif C in 'CS':
            if C == 'C': x1, y1 = num() + ox, num() + oy
            else: x1, y1 = (2*cx - lc[0], 2*cy - lc[1]) if lc else (cx, cy)
            x2, y2 = num() + ox, num() + oy; x, y = num() + ox, num() + oy
            ops.append(('C', x1, y1, x2, y2, x, y)); lc = (x2, y2); lq = None; cx, cy = x, y
        elif C in 'QT':
            if C == 'Q': qx, qy = num() + ox, num() + oy
            else: qx, qy = (2*cx - lq[0], 2*cy - lq[1]) if lq else (cx, cy)
            x, y = num() + ox, num() + oy
            ops.append(('C', cx + 2/3*(qx - cx), cy + 2/3*(qy - cy),
                        x + 2/3*(qx - x), y + 2/3*(qy - y), x, y))
            lq = (qx, qy); lc = None; cx, cy = x, y
        elif C == 'A':
            rx, ry, ph, fa, fs = num(), num(), num(), num(), num()
            x, y = num() + ox, num() + oy
            ops += arc_to_cubics(cx, cy, rx, ry, ph, int(fa), int(fs), x, y)
            cx, cy = x, y; lc = lq = None
    return ops

def rrect(x, y, w, h, r):
    return fillet_poly([(x, y), (x + w, y), (x + w, y + h), (x, y + h)], [r]*4)

def fillet_poly(pts, radii):
    """Closed orthogonal polygon with a fillet radius per corner -> path."""
    n = len(pts); ops = []
    for i in range(n):
        p0, p1, p2 = pts[i-1], pts[i], pts[(i+1) % n]
        r = radii[i]
        din = _unit(p1[0] - p0[0], p1[1] - p0[1]); dout = _unit(p2[0] - p1[0], p2[1] - p1[1])
        a = (p1[0] - din[0]*r, p1[1] - din[1]*r); b = (p1[0] + dout[0]*r, p1[1] + dout[1]*r)
        ops.append(('M' if i == 0 else 'L', *a))
        if r > 0:
            ops.append(('C', a[0] + din[0]*r*KAPPA, a[1] + din[1]*r*KAPPA,
                        b[0] - dout[0]*r*KAPPA, b[1] - dout[1]*r*KAPPA, *b))
    ops.append(('Z',))
    return ops

def _unit(x, y):
    l = math.hypot(x, y); return (x/l, y/l)

def offset_poly(pts, radii, d):
    """Offset an orthogonal filleted polygon by d (positive = outward)."""
    n = len(pts)
    area = sum(pts[i][0]*pts[(i+1) % n][1] - pts[(i+1) % n][0]*pts[i][1] for i in range(n))
    lines = []
    for i in range(n):
        p, q = pts[i], pts[(i+1) % n]
        u = _unit(q[0] - p[0], q[1] - p[1])
        nx, ny = (u[1], -u[0]) if area > 0 else (-u[1], u[0])   # outward normal
        lines.append(((p[0] + nx*d, p[1] + ny*d), u))
    newp, newr = [], []
    for i in range(n):
        (pa, ua), (pb, ub) = lines[i-1], lines[i]
        # one of the two is horizontal, the other vertical
        if abs(ua[1]) < 1e-9: newp.append((pb[0], pa[1]))
        else: newp.append((pa[0], pb[1]))
        cross = ua[0]*ub[1] - ua[1]*ub[0]
        convex = (cross > 0) == (area > 0)
        newr.append(max(0.0, radii[i] + (d if convex else -d)))
    return newp, newr

def bbox(ops):
    xs, ys = [], []
    for op in ops:
        if op[0] == 'Z': continue
        xs += op[1::2]; ys += op[2::2]
    return min(xs), min(ys), max(xs), max(ys)

def flatten(ops, steps=24):
    """Path -> list of polygons (for preview masks)."""
    polys, cur, cp = [], [], (0, 0)
    for op in ops:
        if op[0] == 'M':
            if cur: polys.append(cur)
            cur = [(op[1], op[2])]; cp = (op[1], op[2])
        elif op[0] == 'L': cur.append((op[1], op[2])); cp = (op[1], op[2])
        elif op[0] == 'C':
            x0, y0 = cp; x1, y1, x2, y2, x3, y3 = op[1:]
            for k in range(1, steps + 1):
                t = k/steps; mt = 1 - t
                cur.append((mt**3*x0 + 3*mt*mt*t*x1 + 3*mt*t*t*x2 + t**3*x3,
                            mt**3*y0 + 3*mt*mt*t*y1 + 3*mt*t*t*y2 + t**3*y3))
            cp = (x3, y3)
        elif op[0] == 'Z':
            if cur: polys.append(cur); cur = []
    if cur: polys.append(cur)
    return polys

# ---------------------------------------------------------------- type
class OpsPen(BasePen):
    def __init__(self, gs):
        super().__init__(gs); self.ops = []
    def _moveTo(self, p): self.ops.append(('M', *p))
    def _lineTo(self, p): self.ops.append(('L', *p))
    def _curveToOne(self, a, b, c): self.ops.append(('C', *a, *b, *c))
    def _qCurveToOne(self, a, b):
        p0 = self._getCurrentPoint()
        self.ops.append(('C', p0[0] + 2/3*(a[0] - p0[0]), p0[1] + 2/3*(a[1] - p0[1]),
                         b[0] + 2/3*(a[0] - b[0]), b[1] + 2/3*(a[1] - b[1]), *b))
    def _closePath(self): self.ops.append(('Z',))
    def _endPath(self): pass

class Face:
    def __init__(self, name):
        path = FONTS / f'BalooBhaijaan2-{name}.ttf'
        self.tt = TTFont(path); self.gs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder(); self.upem = self.tt['head'].unitsPerEm
        self.hbfont = hb.Font(hb.Face(hb.Blob.from_file_path(str(path))))
        self.cache = {}

    def glyph(self, gid):
        if gid not in self.cache:
            pen = OpsPen(self.gs); self.gs[self.order[gid]].draw(pen); self.cache[gid] = pen.ops
        return self.cache[gid]

    def run(self, text, size, rtl):
        """Outlined run with its left end at x=0 and baseline at y=0 (y down)."""
        buf = hb.Buffer(); buf.add_str(text)
        buf.direction = 'rtl' if rtl else 'ltr'
        buf.script = 'Arab' if rtl else 'Latn'
        buf.language = 'ar' if rtl else 'en'
        hb.shape(self.hbfont, buf, {})
        sc = size/self.upem; x = 0; ops = []
        for info, pos in zip(buf.glyph_infos, buf.glyph_positions):
            m = (sc, 0, 0, -sc, (x + pos.x_offset)*sc, -pos.y_offset*sc)
            ops += apply(m, self.glyph(info.codepoint))
            x += pos.x_advance
        return ops, x*sc

FACES = {}
def face(name):
    if name not in FACES: FACES[name] = Face(name)
    return FACES[name]

def text_right(txt, weight, size, right, baseline, rtl=True):
    ops, w = face(weight).run(txt, size, rtl)
    return apply(m_translate(right - w, baseline), ops), w

def text_left(txt, weight, size, left, baseline, rtl=False):
    ops, w = face(weight).run(txt, size, rtl)
    return apply(m_translate(left, baseline), ops), w

# ---------------------------------------------------------------- colour
# Print values. Light colours use the brand guide's CMYK (Rennlli Brand
# Guidelines 04.4). Large dark solids use a rich build in the same hue, so the
# plum prints deep instead of as flat K-only grey. Anything not listed is
# converted the same way: brand-style for light tones, rich for dark ones.
CMYK_TABLE = {
    '#2F2629': (35, 50, 40, 72),   # Ink, rich (brand single-ink value 0/19/13/82)
    '#F7F2EB': (0, 2, 5, 3),       # Paper   (brand)
    '#E4D3C1': (0, 7, 15, 11),     # Sand    (brand)
    '#CAB39E': (0, 11, 22, 21),    # Card    (brand)
    '#5E4E43': (33, 44, 52, 45),   # Clay Dark, rich (brand 0/17/29/63)
    '#8F7661': (0, 17, 32, 44),    # logo card lines
    '#F3ECE2': (0, 3, 7, 5),       # logo reversed wordmark
}

def hex_rgb(h): h = h.lstrip('#'); return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))
def rgb_hex(c): return '#%02X%02X%02X' % tuple(round(v) for v in c)
def mix(h1, h2, t):
    a, b = hex_rgb(h1), hex_rgb(h2); return rgb_hex([a[i]*(1 - t) + b[i]*t for i in range(3)])

CMYK_CACHE = {}
def cmyk(hexc):
    """sRGB hex -> whole-percent CMYK (see CMYK_TABLE)."""
    if hexc not in CMYK_CACHE:
        if hexc in CMYK_TABLE:
            CMYK_CACHE[hexc] = CMYK_TABLE[hexc]
        else:
            r, g, b = [v/255 for v in hex_rgb(hexc)]
            k = 1 - max(r, g, b)
            if k > 0.35: k *= 0.8          # dark: rich build, K carries ~80%
            CMYK_CACHE[hexc] = tuple(round(max(0, 1 - v/(1 - k))*100) for v in (r, g, b)) + (round(k*100),)
    return CMYK_CACHE[hexc]

def cmyk_to_rgb(c, m, y, k):
    """The same simple model back to screen colour (used for previews)."""
    return tuple(255*(1 - c)*(1 - k) for c in (c, m, y))

# ---------------------------------------------------------------- brand art
def load_svg_art(file, color_map=None):
    """Flatten an SVG (paths + rects, nested transforms) into filled/stroked items."""
    root = ET.parse(file).getroot()
    items = []
    def walk(el, m, style):
        tag = el.tag.split('}')[-1]
        m = mat_mul(m, parse_transform(el.get('transform')))
        st = dict(style)
        for k in ('fill', 'stroke', 'stroke-width', 'fill-rule'):
            if el.get(k) is not None: st[k] = el.get(k)
        if tag == 'path': ops = parse_d(el.get('d'))
        elif tag == 'rect':
            ops = rrect(float(el.get('x', 0)), float(el.get('y', 0)),
                        float(el.get('width')), float(el.get('height')), float(el.get('rx', 0)))
        else:
            ops = None
        if ops is not None:
            fill = st.get('fill', '#000000'); stroke = st.get('stroke')
            if color_map:
                fill = color_map.get(fill.upper(), fill) if fill != 'none' else fill
                stroke = color_map.get(stroke.upper(), stroke) if stroke else stroke
            items.append(dict(ops=ops, m=m, fill=None if fill == 'none' else fill.upper(),
                              stroke=None if not stroke or stroke == 'none' else stroke.upper(),
                              sw=float(st.get('stroke-width', 1)),
                              evenodd=st.get('fill-rule') == 'evenodd'))
        for ch in el: walk(ch, m, st)
    for ch in root: walk(ch, IDENT, {})
    return items, root.get('viewBox')

def place_items(items, m):
    out = []
    for it in items:
        mm = mat_mul(m, it['m'])
        out.append(dict(ops=apply(mm, it['ops']), fill=it['fill'], stroke=it['stroke'],
                        sw=it['sw']*m_scale_factor(mm), evenodd=it['evenodd']))
    return out

ICON_PHONE = 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'
ICON_MAIL = [rrect(3, 5, 18, 14, 2), parse_d('M3 7l9 6 9-6')]

# ---------------------------------------------------------------- layout
TOP, SIDE = 120.0, 60.0            # frame rails around the opening
STEP_X, LIP_Y, PANEL_Y = 250.0, 560.0, 640.0
R_OUT, R_TOP, R_LOW, R_STEP = 40.0, 36.0, 30.0, 34.0
MARGIN = 32.0                      # text inset from the outer trim

OUTER_P = [(0, 0), (W, 0), (W, H), (0, H)]
OUTER_R = [R_OUT]*4
CUT_P = [(SIDE, TOP), (W - SIDE, TOP), (W - SIDE, LIP_Y), (STEP_X, LIP_Y), (STEP_X, PANEL_Y), (SIDE, PANEL_Y)]
CUT_R = [R_TOP, R_TOP, R_LOW, R_STEP, R_STEP, R_LOW]
PANEL_P = [(-20, PANEL_Y), (STEP_X, PANEL_Y), (STEP_X, LIP_Y), (W + 20, LIP_Y), (W + 20, H + 20), (-20, H + 20)]
PANEL_R = [0, R_STEP, R_STEP, 0, 0, 0]

VARIANTS = {
    # top rail, doodle tones, panel, name, secondary, strong, logo version on the rail
    'Cream': dict(label='Ink & Cream', top='#2F2629', doodle=('#463C40', '#564B4E'), panel='#F7F2EB',
                  name='#2F2629', sub='#5E4E43', strong='#2F2629', logo='reversed'),
    'Ink': dict(label='Sand & Ink', top='#E4D3C1', doodle=('#D7C4B0', '#CDB7A1'), panel='#2F2629',
                name='#F7F2EB', sub='#CAB39E', strong='#F7F2EB', logo='color'),
    'Sand': dict(label='Umber & Sand', top='#5E4E43', doodle=('#6A5A4F', '#76665B'), panel='#E4D3C1',
                 name='#2F2629', sub='#5E4E43', strong='#2F2629', logo='reversed'),
}

CONTENT = dict(name='فلان الفلاني', title='مستشار تسويق', company='رنلّي',
               phone='+962 7 1234 5678', email='fulan@rennlli.com', card_id='RN-0428')

def build(v):
    """Returns a dict of named layers, each a list of drawing items."""
    art = {}
    outer_bleed = fillet_poly(*offset_poly(OUTER_P, OUTER_R, BLEED))
    hole_inner = fillet_poly(*offset_poly(CUT_P, CUT_R, -BLEED))   # artwork runs 3 mm into the opening
    art['knockout'] = outer_bleed + hole_inner                       # even-odd clip
    art['cut_outer'] = fillet_poly(OUTER_P, OUTER_R)
    art['cut_inner'] = fillet_poly(CUT_P, CUT_R)

    # English logo, centred on the top rail
    logo_items, vb = load_svg_art(LOGO / f"rennlli-logo-horizontal-800-{v['logo']}.svg")
    vbw, vbh = [float(x) for x in vb.split()[2:]]
    logo_h = 50.0
    logo_w = logo_h*vbw/vbh
    lx, ly = (W - logo_w)/2, (TOP - logo_h)/2
    clear = 22.0                                     # doodle-free space around the logo
    keep_out = (lx - clear, ly - clear, lx + logo_w + clear, ly + logo_h + clear)

    items = [dict(ops=rrect(-BLEED - 1, -BLEED - 1, W + 2*BLEED + 2, H + 2*BLEED + 2, 0), fill=v['top'])]

    # brand doodle pattern on the rails (300 mm tile)
    tile, _ = load_svg_art(DOODLE / 'ink' / 'rennlli-doodle-ink-seamless-tile-600.svg',
                           {'#463C40': v['doodle'][0], '#564B4E': v['doodle'][1]})
    tile = [t for t in tile if not (t['fill'] == '#2F2629' and t['stroke'] is None)]  # drop tile bg
    s = 0.5
    doodles = []
    for ty in range(4):
        for tx in range(3):
            for it in place_items(tile, mat_mul(m_translate(-BLEED + tx*300, -BLEED + ty*300), m_scale(s))):
                b = bbox(it['ops'])
                if b[2] < -BLEED - 6 or b[0] > W + BLEED + 6 or b[3] < -BLEED - 6 or b[1] > PANEL_Y: continue
                if b[0] < keep_out[2] and b[2] > keep_out[0] and b[1] < keep_out[3] and b[3] > keep_out[1]: continue
                doodles.append(it)
    # dedupe copies that coincide at tile seams
    seen, uniq = set(), []
    for it in doodles:
        key = tuple(round(c, 1) for c in it['ops'][0][1:3]) + (len(it['ops']),)
        if key in seen: continue
        seen.add(key); uniq.append(it)
    items += uniq

    items.append(dict(ops=fillet_poly(PANEL_P, PANEL_R), fill=v['panel']))
    # panel colour also runs 3 mm into the opening along the step
    items.append(dict(ops=fillet_poly(*offset_poly(PANEL_P, PANEL_R, BLEED)), fill=v['panel'],
                      clip=art['cut_inner']))
    art['background'] = items

    art['logo'] = place_items(logo_items, mat_mul(m_translate(lx, ly), m_scale(logo_h/vbh)))

    # ---- type
    txt = []
    xr = W - MARGIN
    # name: as large as fits on the lip
    avail = xr - (STEP_X + 30)
    size = 66.0
    while True:
        ops, w = face('ExtraBold').run(CONTENT['name'], size, True)
        if w <= avail: break
        size -= 0.5
    b = bbox(ops)
    base = LIP_Y + 24 - b[1]                         # ink top 24 mm under the lip edge
    name_ops = apply(m_translate(xr - w, base), ops)
    txt.append(dict(ops=name_ops, fill=v['name']))
    nb = bbox(name_ops)

    # title · company
    ts = 25.0
    t1, w1 = face('Medium').run(CONTENT['title'], ts, True)
    dot, wd = face('Bold').run(' · ', ts, True)
    t2, w2 = face('Bold').run(CONTENT['company'], ts, True)
    tb = nb[3] + 14 - bbox(t1)[1]
    x = xr - w1
    txt.append(dict(ops=apply(m_translate(x, tb), t1), fill=v['sub']))
    x -= wd; txt.append(dict(ops=apply(m_translate(x, tb), dot), fill=v['sub']))
    x -= w2; txt.append(dict(ops=apply(m_translate(x, tb), t2), fill=v['strong']))

    # contacts
    cs, pitch = 21.0, 36.0
    icon = cs*1.15
    rows = [([parse_d(ICON_PHONE)], CONTENT['phone']), (ICON_MAIL, CONTENT['email'])]
    y0 = 742.0
    for i, (ic, value) in enumerate(rows):
        base = y0 + i*pitch
        ops, w = face('Medium').run(value, cs, False)
        # vertical centre of the icon on the x-height-ish middle of the digits
        g = bbox(face('Medium').run('0', cs, False)[0])
        mid = base + (g[1] + g[3])/2
        im = mat_mul(m_translate(xr - icon, mid - icon/2), m_scale(icon/24))
        for p in ic:
            txt.append(dict(ops=apply(im, p), stroke=v['sub'], sw=2*icon/24, fill=None))
        txt.append(dict(ops=apply(m_translate(xr - icon - cs*0.45 - w, base), ops), fill=v['name']))

    # divider + footer
    yd = 812.0
    txt.append(dict(ops=rrect(MARGIN + 4, yd, W - 2*MARGIN - 4, 0.9, 0), fill=mix(v['panel'], v['sub'], 0.4)))
    fb = 857.0
    ops, w = face('Bold').run(CONTENT['company'], 26, True)
    txt.append(dict(ops=apply(m_translate(xr - w, fb), ops), fill=v['strong']))
    ops, w = face('SemiBold').run(CONTENT['card_id'], 18, False)
    txt.append(dict(ops=apply(m_translate(MARGIN + 4, fb), ops), fill=v['sub']))
    art['type'] = txt
    return art

# ---------------------------------------------------------------- SVG out
def num(v):
    s = f'{v:.3f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s

def d_str(ops):
    out = []
    for op in ops:
        out.append(op[0] + ('' if op[0] == 'Z' else ' '.join(num(x) for x in op[1:])))
    return ''.join(out)

def write_svg(name, v, art, path):
    cm = lambda h: 'C%d M%d Y%d K%d' % cmyk(h)
    used = []
    def col(h):
        if h and h not in used: used.append(h)
        return h
    def item_svg(it, extra=''):
        a = [f'd="{d_str(it["ops"])}"']
        a.append(f'fill="{col(it["fill"])}"' if it.get('fill') else 'fill="none"')
        if it.get('evenodd'): a.append('fill-rule="evenodd"')
        if it.get('stroke'):
            a.append(f'stroke="{col(it["stroke"])}" stroke-width="{num(it["sw"])}" '
                     'stroke-linecap="round" stroke-linejoin="round"')
        return f'<path {" ".join(a)}{extra}/>'
    bg = art['background']
    body_bg = []
    for i, it in enumerate(bg):
        if it.get('clip') is not None:
            body_bg.append(f'<g clip-path="url(#opening)">{item_svg(it)}</g>')
        else:
            body_bg.append(item_svg(it))
    logo = '\n'.join(item_svg(it) for it in art['logo'])
    typ = '\n'.join(item_svg(it) for it in art['type'])
    xr = W - MARGIN
    live = f'''<g id="Live-text-editable" inkscape:groupmode="layer" inkscape:label="Live text (editable, hidden)" style="display:none" font-family="'Baloo Bhaijaan 2'" direction="rtl" text-anchor="start">
  <text x="{num(xr)}" y="620" font-size="60" font-weight="800" fill="{v['name']}">{CONTENT['name']}</text>
  <text x="{num(xr)}" y="684" font-size="25" font-weight="500" fill="{v['sub']}">{CONTENT['title']} · <tspan font-weight="700" fill="{v['strong']}">{CONTENT['company']}</tspan></text>
  <text x="{num(xr - 33)}" y="749" font-size="21" font-weight="500" fill="{v['name']}" direction="ltr" text-anchor="end">{CONTENT['phone']}</text>
  <text x="{num(xr - 33)}" y="785" font-size="21" font-weight="500" fill="{v['name']}" direction="ltr" text-anchor="end">{CONTENT['email']}</text>
  <text x="{num(MARGIN + 4)}" y="857" font-size="18" font-weight="600" fill="{v['sub']}" direction="ltr" text-anchor="start">{CONTENT['card_id']}</text>
</g>'''
    legend = '\n'.join(f'  {h}  =  {cm(h)}' for h in used)
    svg = f'''<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"
     width="{num(W + 2*BLEED)}mm" height="{num(H + 2*BLEED)}mm" viewBox="{num(-BLEED)} {num(-BLEED)} {num(W + 2*BLEED)} {num(H + 2*BLEED)}">
<title>Rennlli selfie frame, {esc(v['label'])}, 600 x 900 mm + 3 mm bleed</title>
<desc>Units: 1 user unit = 1 mm. Trim 0,0 to 600,900; bleed -3 to 603 / 903.
Layer "Artwork" is clipped so the face opening is a true knockout (artwork runs 3 mm past both cut lines).
Layer "CutContour" holds the two die/router lines (outer shape, face opening): stroke only, do not print.
SVG has no CMYK, so colours are sRGB here. Print CMYK values (brand guide values; rich build for large dark solids):
{legend}
Type is outlined. A hidden layer keeps the same lines as live text for editing (font: Baloo Bhaijaan 2).</desc>
<defs>
  <clipPath id="knockout" clipPathUnits="userSpaceOnUse"><path clip-rule="evenodd" d="{d_str(art['knockout'])}"/></clipPath>
  <clipPath id="opening" clipPathUnits="userSpaceOnUse"><path d="{d_str(art['cut_inner'])}"/></clipPath>
</defs>
<g id="Artwork" inkscape:groupmode="layer" inkscape:label="Artwork" clip-path="url(#knockout)">
<g id="Background">
{chr(10).join(body_bg)}
</g>
<g id="Logo">
{logo}
</g>
<g id="Type-outlined">
{typ}
</g>
</g>
{live}
<g id="CutContour" inkscape:groupmode="layer" inkscape:label="CutContour" fill="none" stroke="#EC008C" stroke-width="0.25">
  <path id="cut-outer" d="{d_str(art['cut_outer'])}"/>
  <path id="cut-face-opening" d="{d_str(art['cut_inner'])}"/>
</g>
</svg>
'''
    path.write_text(svg, encoding='utf-8')

# ---------------------------------------------------------------- PDF out
def pdf_path(ops):
    out = []
    for op in ops:
        if op[0] == 'M': out.append(f'{num(op[1])} {num(op[2])} m')
        elif op[0] == 'L': out.append(f'{num(op[1])} {num(op[2])} l')
        elif op[0] == 'C': out.append(' '.join(num(x) for x in op[1:]) + ' c')
        else: out.append('h')
    return '\n'.join(out)

def kcol(h, stroke=False):
    c = cmyk(h)
    return ' '.join(num(x/100) for x in c) + (' K' if stroke else ' k')

def write_pdf(name, v, art, path):
    k = 72/25.4
    PW, PH = (W + 2*BLEED)*k, (H + 2*BLEED)*k
    s = []
    s.append(f'q {num(k)} 0 0 {num(-k)} {num(BLEED*k)} {num((H + BLEED)*k)} cm')
    s.append('/OC /oc1 BDC q')
    s.append(pdf_path(art['knockout']) + '\nW* n')
    def draw(it):
        if it.get('clip') is not None:
            s.append('q ' + pdf_path(it['clip']) + '\nW n')
        if it.get('fill') and it.get('stroke'):
            s.append(kcol(it['fill']) + ' ' + kcol(it['stroke'], True) + f' {num(it["sw"])} w 1 J 1 j')
            s.append(pdf_path(it['ops']) + ('\nB*' if it.get('evenodd') else '\nB'))
        elif it.get('fill'):
            s.append(kcol(it['fill']))
            s.append(pdf_path(it['ops']) + ('\nf*' if it.get('evenodd') else '\nf'))
        elif it.get('stroke'):
            s.append(kcol(it['stroke'], True) + f' {num(it["sw"])} w 1 J 1 j')
            s.append(pdf_path(it['ops']) + '\nS')
        if it.get('clip') is not None: s.append('Q')
    for layer in ('background', 'logo', 'type'):
        for it in art[layer]: draw(it)
    s.append('Q EMC')
    s.append('/OC /oc2 BDC q /GS1 gs /CS0 CS 1 SCN ' + num(0.25/72*25.4) + ' w 0 J 0 j')
    s.append(pdf_path(art['cut_outer']) + '\nS')
    s.append(pdf_path(art['cut_inner']) + '\nS')
    s.append('Q EMC Q')
    content = zlib.compress('\n'.join(s).encode('ascii'), 9)
    now = datetime.datetime.now().strftime('D:%Y%m%d%H%M%S')
    title = f'Rennlli selfie frame - {v["label"]} - 600x900 mm'
    objs = [
        None,
        '<< /Type /Catalog /Pages 2 0 R '
        '/OCProperties << /OCGs [5 0 R 6 0 R] /D << /Name (Default) /Order [5 0 R 6 0 R] /ON [5 0 R 6 0 R] >> >> >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {num(PW)} {num(PH)}] '
        f'/BleedBox [0 0 {num(PW)} {num(PH)}] '
        f'/TrimBox [{num(BLEED*k)} {num(BLEED*k)} {num(PW - BLEED*k)} {num(PH - BLEED*k)}] '
        '/Resources << /ColorSpace << /CS0 [/Separation /CutContour /DeviceCMYK 7 0 R] >> '
        '/ExtGState << /GS1 << /Type /ExtGState /OP true /op true /OPM 1 >> >> '
        '/Properties << /oc1 5 0 R /oc2 6 0 R >> >> /Contents 4 0 R >>',
        (f'<< /Length {len(content)} /Filter /FlateDecode >>', content),
        '<< /Type /OCG /Name (Artwork) >>',
        '<< /Type /OCG /Name (CutContour) >>',
        '<< /FunctionType 2 /Domain [0 1] /C0 [0 0 0 0] /C1 [0 1 0 0] /N 1 >>',
        f'<< /Title ({title}) /Author (Rennlli) /Creator (rennlli-selfie-frame/build.py) '
        f'/Producer (rennlli-selfie-frame/build.py) /CreationDate ({now}) /Trapped /False >>',
    ]
    out = bytearray(b'%PDF-1.6\n%\xe2\xe3\xcf\xd3\n')
    offs = []
    for i, o in enumerate(objs[1:], 1):
        offs.append(len(out))
        if isinstance(o, tuple):
            out += f'{i} 0 obj\n{o[0]}\nstream\n'.encode() + o[1] + b'\nendstream\nendobj\n'
        else:
            out += f'{i} 0 obj\n{o}\nendobj\n'.encode()
    xref = len(out)
    out += f'xref\n0 {len(objs)}\n0000000000 65535 f \n'.encode()
    for o in offs: out += f'{o:010d} 00000 n \n'.encode()
    out += f'trailer\n<< /Size {len(objs)} /Root 1 0 R /Info 8 0 R >>\nstartxref\n{xref}\n%%EOF\n'.encode()
    path.write_bytes(bytes(out))

# ---------------------------------------------------------------- main
def main():
    for d in ('print', 'svg', 'preview'): (OUT / d).mkdir(parents=True, exist_ok=True)
    report = []
    for key, v in VARIANTS.items():
        art = build(v)
        base = f'Rennlli-Selfie-Frame-600x900-{key}'
        write_pdf(key, v, art, OUT / 'print' / f'{base}.pdf')
        write_svg(key, v, art, OUT / 'svg' / f'{base}.svg')
        report.append((key, art))
        print('built', base)
    return report

if __name__ == '__main__':
    main()
    for h, c in sorted(CMYK_CACHE.items()): print(h, 'C%d M%d Y%d K%d' % c)

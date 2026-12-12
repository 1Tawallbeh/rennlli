"""Previews from the print PDFs (CMYK shown with the same simple model as build.cmyk).

out/preview/<name>-proof.png     bleed, trim/cut lines in magenta, safe zone dashed
out/preview/<name>-mockup.png    cut to shape, transparent face opening
out/preview/Rennlli-Selfie-Frame-all.png   the three side by side
"""
import sys
import numpy as np
import pymupdf as fitz
from PIL import Image, ImageDraw, ImageFilter
fitz.TOOLS.set_icc(False)   # keep the PDF's CMYK numbers untouched
import build as B

DPI = int(sys.argv[1]) if len(sys.argv) > 1 else 50
PX = DPI/25.4

def to_px(x, y):  # trim mm -> pixel in the bleed-sized render
    return ((x + B.BLEED)*PX, (y + B.BLEED)*PX)

def render(pdf, cut_lines):
    doc = fitz.open(pdf)
    if not cut_lines:
        for cfg in doc.layer_ui_configs():
            if cfg['text'] == 'CutContour': doc.set_layer_ui_config(cfg['number'], 2)
    pix = doc[0].get_pixmap(dpi=DPI, colorspace=fitz.csCMYK, alpha=False)
    im = Image.frombytes('CMYK', (pix.width, pix.height), pix.samples)
    c, m, y, k = [np.asarray(ch, dtype=np.float32)/255 for ch in im.split()]
    rgb = np.stack([255*(1 - ch)*(1 - k) for ch in (c, m, y)], axis=-1)
    return Image.fromarray(rgb.round().astype(np.uint8), 'RGB')

def shape_mask(size):
    m = Image.new('L', size, 0); d = ImageDraw.Draw(m)
    for poly in B.flatten(B.fillet_poly(B.OUTER_P, B.OUTER_R)):
        d.polygon([to_px(*p) for p in poly], fill=255)
    for poly in B.flatten(B.fillet_poly(B.CUT_P, B.CUT_R)):
        d.polygon([to_px(*p) for p in poly], fill=0)
    return m

def dashed(d, poly, fill, width, dash=10, gap=7):
    pts = [to_px(*p) for p in poly] + [to_px(*poly[0])]
    run = 0.0
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        L = ((x1 - x0)**2 + (y1 - y0)**2)**0.5
        n = max(1, int(L))
        for k in range(n):
            if (run + k*L/n) % (dash + gap) < dash:
                t0, t1 = k/n, (k + 1)/n
                d.line([(x0 + (x1 - x0)*t0, y0 + (y1 - y0)*t0), (x0 + (x1 - x0)*t1, y0 + (y1 - y0)*t1)], fill=fill, width=width)
        run += L

def main():
    mocks = []
    for key in B.VARIANTS:
        base = f'Rennlli-Selfie-Frame-600x900-{key}'
        pdf = B.OUT / 'print' / f'{base}.pdf'
        proof = render(pdf, True).convert('RGBA')
        # white where the opening is cut away, so the proof shows what is removed
        hole = Image.new('L', proof.size, 0); dh = ImageDraw.Draw(hole)
        for poly in B.flatten(B.fillet_poly(B.CUT_P, B.CUT_R)):
            dh.polygon([to_px(*p) for p in poly], fill=110)
        proof = Image.composite(Image.new('RGBA', proof.size, (255, 255, 255, 255)), proof, hole)
        d = ImageDraw.Draw(proof)
        for poly in B.flatten(B.fillet_poly(*B.offset_poly(B.OUTER_P, B.OUTER_R, -B.SAFE))):
            dashed(d, poly, (0, 160, 220, 255), 1)
        for poly in B.flatten(B.fillet_poly(*B.offset_poly(B.CUT_P, B.CUT_R, B.SAFE))):
            dashed(d, poly, (0, 160, 220, 255), 1)
        proof.convert('RGB').save(B.OUT / 'preview' / f'{base}-proof.png')

        clean = render(pdf, False).convert('RGBA')
        clean.putalpha(shape_mask(clean.size))
        b = int(B.BLEED*PX)
        clean = clean.crop((b, b, clean.width - b, clean.height - b))
        clean.save(B.OUT / 'preview' / f'{base}-mockup.png')
        mocks.append(clean)
        print('preview', base)

    # side-by-side sheet on a warm wall colour with a soft shadow
    w, h = mocks[0].size; gap = int(w*0.18)
    sheet = Image.new('RGBA', (w*3 + gap*4, h + gap*2), (236, 230, 222, 255))
    for i, m in enumerate(mocks):
        x, y = gap + i*(w + gap), gap
        sh = Image.new('RGBA', sheet.size, (0, 0, 0, 0))
        a = m.split()[3].point(lambda v: int(v*0.35))
        sh.paste((40, 30, 30, 255), (x + int(w*0.015), y + int(w*0.03)), a)
        sheet = Image.alpha_composite(sheet, sh.filter(ImageFilter.GaussianBlur(w*0.025)))
        sheet.alpha_composite(m, (x, y))
    sheet.convert('RGB').save(B.OUT / 'preview' / 'Rennlli-Selfie-Frame-all.png')

if __name__ == '__main__':
    main()

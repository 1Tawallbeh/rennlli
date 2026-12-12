"""Canva version of one colourway: artwork without the type, so the text can be added
in Canva as real, editable text boxes.

python export_canva.py Sand
  -> out/canva/Rennlli-Selfie-Frame-<Variant>-canva-art.pdf   (600 x 900 mm trim, RGB vectors)
  -> prints the text layout (mm) to recreate as Canva text
"""
import json, sys, zlib
import build as B

def write(v, art, path):
    k = 72/25.4
    PW, PH = B.W*k, B.H*k
    s = [f'q {B.num(k)} 0 0 {B.num(-k)} 0 {B.num(B.H*k)} cm']
    s.append(B.pdf_path(art['knockout']) + '\nW* n')
    def rgb(h, stroke=False):
        r, g, b = B.hex_rgb(h)
        return f'{B.num(r/255)} {B.num(g/255)} {B.num(b/255)} ' + ('RG' if stroke else 'rg')
    def draw(it):
        if it.get('clip') is not None: s.append('q ' + B.pdf_path(it['clip']) + '\nW n')
        if it.get('fill') and it.get('stroke'):
            s.append(rgb(it['fill']) + ' ' + rgb(it['stroke'], True) + f' {B.num(it["sw"])} w 1 J 1 j')
            s.append(B.pdf_path(it['ops']) + ('\nB*' if it.get('evenodd') else '\nB'))
        elif it.get('fill'):
            s.append(rgb(it['fill'])); s.append(B.pdf_path(it['ops']) + ('\nf*' if it.get('evenodd') else '\nf'))
        elif it.get('stroke'):
            s.append(rgb(it['stroke'], True) + f' {B.num(it["sw"])} w 1 J 1 j'); s.append(B.pdf_path(it['ops']) + '\nS')
        if it.get('clip') is not None: s.append('Q')
    for it in art['background'] + art['logo']: draw(it)
    for it in art['type']:
        if it.get('stroke') or it.get('divider'): draw(it)        # icons + divider stay as shapes
    s.append('Q')
    content = zlib.compress('\n'.join(s).encode('ascii'), 9)
    objs = [None,
            '<< /Type /Catalog /Pages 2 0 R >>',
            '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
            f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 {B.num(PW)} {B.num(PH)}] /Contents 4 0 R /Resources << >> >>',
            (f'<< /Length {len(content)} /Filter /FlateDecode >>', content),
            f'<< /Title (Rennlli selfie frame - {v["label"]} - Canva artwork) /Creator (rennlli-selfie-frame) >>']
    out = bytearray(b'%PDF-1.4\n%\xe2\xe3\xcf\xd3\n'); offs = []
    for i, o in enumerate(objs[1:], 1):
        offs.append(len(out))
        if isinstance(o, tuple): out += f'{i} 0 obj\n{o[0]}\nstream\n'.encode() + o[1] + b'\nendstream\nendobj\n'
        else: out += f'{i} 0 obj\n{o}\nendobj\n'.encode()
    x = len(out)
    out += f'xref\n0 {len(objs)}\n0000000000 65535 f \n'.encode() + b''.join(f'{o:010d} 00000 n \n'.encode() for o in offs)
    out += f'trailer\n<< /Size {len(objs)} /Root 1 0 R /Info 5 0 R >>\nstartxref\n{x}\n%%EOF\n'.encode()
    path.write_bytes(bytes(out))

def main(key):
    v = B.VARIANTS[key]
    art = B.build(v)
    # the divider is the one plain filled rectangle in the type list
    for it in art['type']:
        if it.get('fill') and not it.get('stroke'):
            b = B.bbox(it['ops'])
            if b[3] - b[1] < 2: it['divider'] = True
    out = B.OUT / 'canva'; out.mkdir(parents=True, exist_ok=True)
    p = out / f'Rennlli-Selfie-Frame-{key}-canva-art.pdf'
    write(v, art, p)
    # text boxes (mm): ink bounds of each outlined line, to place Canva text at the same spot
    t = art['type']
    rows = {'name': [t[0]], 'title': t[1:4]}
    texts = [it for it in t[4:] if not it.get('stroke') and not it.get('divider')]
    for k_, it in zip(('phone', 'email', 'company', 'card_id'), texts): rows[k_] = [it]
    lay = {}
    for k_, items in rows.items():
        bb = [B.bbox(i['ops']) for i in items]
        lay[k_] = [round(min(b[0] for b in bb), 1), round(min(b[1] for b in bb), 1),
                   round(max(b[2] for b in bb), 1), round(max(b[3] for b in bb), 1)]
    print(p)
    print(json.dumps(dict(layout_mm=lay, colours=dict(name=v['name'], sub=v['sub'], strong=v['strong'])), ensure_ascii=False))

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'Sand')

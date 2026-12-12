"""Parts for building a layered PhotoCraft document of one colourway.

python export_photocraft.py Sand
  -> out/photocraft/parts/<Variant>-*.svg   (full-page SVGs, placed as smart objects)
  -> out/photocraft/<Variant>-shapes.json   (rail, panel and cut paths in document pixels)

Document: 606 x 906 mm (with bleed) at 300 ppi = 7157 x 10701 px, CMYK.
"""
import json, sys
import build as B

PPI = 300
S = PPI/25.4
PW, PH = round((B.W + 2*B.BLEED)*S), round((B.H + 2*B.BLEED)*S)

def px(x, y): return [round((x + B.BLEED)*S, 1), round((y + B.BLEED)*S, 1)]

def knots(ops):
    """Path ops (mm) -> PhotoCraft subpaths with anchor/in/out handles (px)."""
    subs, cur = [], None
    for op in ops:
        if op[0] == 'M':
            cur = [{'anchor': px(op[1], op[2])}]; subs.append(cur)
        elif op[0] == 'L':
            cur.append({'anchor': px(op[1], op[2])})
        elif op[0] == 'C':
            cur[-1]['out'] = px(op[1], op[2])
            cur.append({'anchor': px(op[5], op[6]), 'in': px(op[3], op[4])})
        elif op[0] == 'Z':
            if len(cur) > 1 and all(abs(a - b) < 0.05 for a, b in zip(cur[0]['anchor'], cur[-1]['anchor'])):
                last = cur.pop()
                if 'in' in last: cur[0]['in'] = last['in']
    out = []
    for s in subs:
        ks = []
        for k in s:
            a = k['anchor']
            ks.append({'anchor': a, 'in': k.get('in', a), 'out': k.get('out', a)})
        out.append({'closed': True, 'op': 'combine', 'knots': ks})
    return out

def part_svg(items, path):
    body = []
    for it in items:
        a = [f'd="{B.d_str(it["ops"])}"', f'fill="{it["fill"]}"' if it.get('fill') else 'fill="none"']
        if it.get('evenodd'): a.append('fill-rule="evenodd"')
        if it.get('stroke'):
            a.append(f'stroke="{it["stroke"]}" stroke-width="{B.num(it["sw"])}" stroke-linecap="round" stroke-linejoin="round"')
        body.append(f'<path {" ".join(a)}/>')
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{PW}" height="{PH}" '
        f'viewBox="{B.num(-B.BLEED)} {B.num(-B.BLEED)} {B.num(B.W + 2*B.BLEED)} {B.num(B.H + 2*B.BLEED)}">\n'
        + '\n'.join(body) + '\n</svg>\n', encoding='utf-8')

def merged(items, label):
    """Merge items that share fill / stroke / width / fill rule into one named path each."""
    buckets = {}
    for it in items:
        k = (it.get('fill'), it.get('stroke'), round(it.get('sw', 0), 1) if it.get('stroke') else 0, bool(it.get('evenodd')))
        buckets.setdefault(k, []).extend(it['ops'])
    out = []
    for i, ((fill, stroke, sw, eo), ops) in enumerate(buckets.items(), 1):
        out.append(dict(ops=ops, fill=fill, stroke=stroke, sw=sw, evenodd=eo,
                        name=f'{label} {i}' if len(buckets) > 1 else label))
    return out

def layered_svg(groups, path):
    """One SVG, one <g> per layer group, one <path> per layer, all named."""
    parts = []
    for gname, items in groups:
        rows = []
        for it in items:
            a = [f'id="{it["name"]}"', f'inkscape:label="{it["name"]}"', f'd="{B.d_str(it["ops"])}"',
                 f'fill="{it["fill"]}"' if it.get('fill') else 'fill="none"']
            if it.get('evenodd'): a.append('fill-rule="evenodd"')
            if it.get('stroke'):
                a.append(f'stroke="{it["stroke"]}" stroke-width="{B.num(it["sw"])}" stroke-linecap="round" stroke-linejoin="round"')
            rows.append(f'  <path {" ".join(a)}/>')
        parts.append(f'<g id="{gname}" inkscape:label="{gname}" inkscape:groupmode="layer">\n' + '\n'.join(rows) + '\n</g>')
    path.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" '
        f'width="{PW}" height="{PH}" '
        f'viewBox="{B.num(-B.BLEED)} {B.num(-B.BLEED)} {B.num(B.W + 2*B.BLEED)} {B.num(B.H + 2*B.BLEED)}">\n'
        + '\n'.join(parts) + '\n</svg>\n', encoding='utf-8')

def main(key):
    v = B.VARIANTS[key]
    art = B.build(v)
    out = B.OUT / 'photocraft'; parts = out / 'parts'
    parts.mkdir(parents=True, exist_ok=True)

    bg = art['background']
    doodles = [it for it in bg[1:] if it.get('stroke')]
    part_svg(doodles, parts / f'{key}-doodles.svg')
    part_svg(art['logo'], parts / f'{key}-logo.svg')
    t = art['type']
    groups = {'name': t[0:1], 'title': t[1:4], 'contacts': t[4:-3], 'footer': t[-3:]}
    for g, items in groups.items():
        part_svg(items, parts / f'{key}-{g}.svg')
    layered_svg([
        ('Doodles', merged(doodles, 'Doodle')),
        ('Logo - Rennlli', merged(art['logo'], 'Logo')),
        ('Type', merged(groups['name'], 'Name') + merged(groups['title'], 'Title')
                 + merged(groups['contacts'], 'Contacts') + merged(groups['footer'], 'Footer')),
        ('CutContour', [dict(ops=art['cut_outer'] + art['cut_inner'], fill=None, stroke='#EC008C',
                             sw=0.5, name='CutContour - die line (do not print)')]),
    ], out / f'{key}-layers.svg')

    # rail: outer bleed minus the opening shrunk 3 mm (the knockout itself)
    rail = {'subpaths': knots(art['knockout']), 'fillRule': 'evenodd'}
    # panel: step edge pushed 3 mm into the opening between the opening's corner fillets
    x1, x2 = B.SIDE + B.R_LOW, B.W - B.SIDE - B.R_LOW
    d = B.BLEED
    pp = [(-20, B.PANEL_Y), (x1, B.PANEL_Y), (x1, B.PANEL_Y - d), (B.STEP_X - d, B.PANEL_Y - d),
          (B.STEP_X - d, B.LIP_Y - d), (x2, B.LIP_Y - d), (x2, B.LIP_Y), (B.W + 20, B.LIP_Y),
          (B.W + 20, B.H + 20), (-20, B.H + 20)]
    pr = [0, 0, 0, B.R_STEP - d, B.R_STEP + d, 0, 0, 0, 0, 0]
    panel = {'subpaths': knots(B.fillet_poly(pp, pr)), 'fillRule': 'nonzero'}
    cut = {'subpaths': knots(art['cut_outer']) + knots(art['cut_inner']), 'fillRule': 'evenodd'}
    spec = dict(width=PW, height=PH, ppi=PPI, rail=rail, panel=panel, cut=cut,
                rail_cmyk=[c/100 for c in B.cmyk(v['top'])], panel_cmyk=[c/100 for c in B.cmyk(v['panel'])],
                rail_hex=v['top'], panel_hex=v['panel'],
                trim_px=[round(B.BLEED*S, 2), round((B.W + B.BLEED)*S, 2), round((B.H + B.BLEED)*S, 2)])
    (out / f'{key}-shapes.json').write_text(json.dumps(spec, separators=(',', ':')), encoding='utf-8')
    print(PW, PH, 'doodles', len(doodles))
    for k in ('rail', 'panel', 'cut'):
        print(k, json.dumps(spec[k], separators=(',', ':')))
    print('cmyk', spec['rail_cmyk'], spec['panel_cmyk'], 'trim', spec['trim_px'])

if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'Sand')

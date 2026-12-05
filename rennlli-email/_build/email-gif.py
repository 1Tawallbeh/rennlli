"""Frames (f0000.png ...) -> looping GIF for email.

    python email-gif.py <frames dir> <out.gif> <width> <height> <frame ms> <matte hex>

- Starts on the full-logo hold (the longest still stretch), so clients that show only the
  first frame (Outlook for Windows) still show the whole logo.
- Every 2nd motion frame (~16 fps) keeps the file small; skipped time is added to the kept frame.
- Soft edges are blended onto the matte colour (the background the GIF sits on); pixels under
  half coverage become transparent. One shared palette keeps colours steady.
"""
import sys, os
from pathlib import Path
from PIL import Image

src, out, w, h, ms, matte = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5]), sys.argv[6]
MATTE = tuple(int(matte.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))

frames = []
for f in sorted(src.glob('f*.png')):
    im = Image.open(f).convert('RGBA')
    if im.size != (w, h): im = im.resize((w, h), Image.LANCZOS)
    rgb = Image.new('RGB', im.size, MATTE); rgb.paste(im, mask=im.getchannel('A'))
    frames.append((rgb, im.getchannel('A').point(lambda a: 255 if a >= 128 else 0)))

# merge identical neighbours into holds, then rotate so the longest hold comes first
runs = []
for rgb, cov in frames:
    key = rgb.tobytes() + cov.tobytes()
    if runs and runs[-1][2] == key: runs[-1][3] += ms
    else: runs.append([rgb, cov, key, ms])
start = max(range(len(runs)), key=lambda i: runs[i][3])
runs = runs[start:] + runs[:start]
kept = []
for k, r in enumerate(runs):
    if k == 0 or r[3] > ms or k % 2 == 0: kept.append([r[0], r[1], r[3]])
    else: kept[-1][2] += r[3]

sample = [r[0] for r in kept[::3]]
strip = Image.new('RGB', (w, h * len(sample)), MATTE)
for i, rgb in enumerate(sample): strip.paste(rgb, (0, i * h))
pal = strip.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
palette = pal.getpalette()[:255 * 3] + [0, 255, 0]
pal.putpalette(palette)

imgs, durs = [], []
for rgb, cov, d in kept:
    q = rgb.quantize(palette=pal, dither=Image.Dither.NONE)
    fr = Image.new('P', q.size, 255); fr.paste(q, mask=cov); fr.putpalette(palette)
    if cov.getbbox() is None: fr.putpixel((0, 0), q.getpixel((0, 0)))  # Pillow writes a broken frame when one is fully transparent
    imgs.append(fr); durs.append(d)
imgs[0].save(out, save_all=True, append_images=imgs[1:], duration=durs, loop=0, disposal=2, transparency=255, optimize=False)
print(out, (w, h), len(imgs), 'frames', sum(durs), 'ms', os.path.getsize(out) // 1024, 'KB')

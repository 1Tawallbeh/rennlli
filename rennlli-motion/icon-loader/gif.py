"""Assembles transparent 2x PNG frames into a looping transparent GIF.

GIF transparency is on/off per pixel, so soft edges are blended onto white (the usual email background)
and pixels under half coverage become transparent. One shared 255-colour palette keeps colours steady
across frames; disposal=2 clears each frame so nothing trails.

    python gif.py <frames dir> <out.gif> <width> <height> <frame ms>
"""
import sys
from pathlib import Path
from PIL import Image

src, out, w, h, ms = Path(sys.argv[1]), sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
MATTE = (255, 255, 255)
TRANSPARENT = 255

frames = []
for f in sorted(src.glob('f*.png')):
    im = Image.open(f).convert('RGBA').resize((w, h), Image.LANCZOS)
    rgb = Image.new('RGB', im.size, MATTE)
    rgb.paste(im, mask=im.getchannel('A'))
    cover = im.getchannel('A').point(lambda a: 255 if a >= 128 else 0)
    frames.append((rgb, cover))

# shared palette from a strip of frames (every 4th), 255 colours + 1 reserved for transparency
sample = frames[::4]
strip = Image.new('RGB', (w, h * len(sample)), MATTE)
for i, (rgb, _) in enumerate(sample):
    strip.paste(rgb, (0, i * h))
pal_img = strip.quantize(colors=255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
palette = pal_img.getpalette()[:255 * 3]
palette += [0, 255, 0]  # index 255: transparent key (never shown)
pal_img.putpalette(palette)

out_frames, durations = [], []
for rgb, cover in frames:
    q = rgb.quantize(palette=pal_img, dither=Image.Dither.NONE)
    clear = Image.new('P', q.size, TRANSPARENT)
    clear.paste(q, mask=cover)
    clear.putpalette(palette)
    # identical consecutive frames (the empty pause, the hold) become one longer frame, so the loop keeps its exact length
    if out_frames and clear.tobytes() == out_frames[-1].tobytes():
        durations[-1] += ms
    else:
        out_frames.append(clear)
        durations.append(ms)

out_frames[0].save(out, save_all=True, append_images=out_frames[1:], duration=durations, loop=0,
                   disposal=2, transparency=TRANSPARENT, optimize=False)
print(out, len(out_frames), 'frames,', sum(durations), 'ms')

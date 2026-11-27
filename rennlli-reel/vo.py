"""Jordanian Arabic voice-over for the Rennlli reel.

Speaks each line with Microsoft's neural Jordanian voice (edge-tts), speeds a line up only if it
would run into the next one, places it at its start time, then mixes:
music (ducked under the voice) + sound effects + voice  ->  reel-audio.wav (replaces the no-voice mix).

Needs: `pip install edge-tts`, an ffmpeg binary (FFMPEG env var), and reel-music.wav / reel-sfx.wav
from `node audio.mjs`.   Usage:  python vo.py [voice]   (default ar-JO-TaimNeural; or ar-JO-SanaNeural)
"""
import asyncio, os, re, subprocess, sys
import edge_tts

HERE = os.path.dirname(os.path.abspath(__file__))
FF = os.environ.get('FFMPEG', 'ffmpeg')
VOICE = sys.argv[1] if len(sys.argv) > 1 else 'ar-JO-TaimNeural'
DUR = 35.6
OUT_DIR = os.path.join(HERE, 'vo')

# (start seconds, line). Each line must end before the next one starts.
LINES = [
    (0.30, 'رِنّلي، بطاقة أعمالك على جوالك.'),
    (2.90, 'اعمل بطاقتك بدقيقة: اسمك، وشغلك، ورقمك.'),
    (7.80, 'كلاسيك بالعرض، أو حديث مع صورتك، ولوّنها زي ما بدك.'),
    (13.15, 'ضيفها على محفظة جوالك، وبكبستين بتكون جاهزة.'),
    (18.10, 'بيمسح الكود بدون أي تطبيق، وبكبسة بتصير عنده.'),
    (22.35, 'وهو بيبعتلك بطاقته، بنفس اللحظة.'),
    (25.50, 'ورِنّلي بيذكّرك مين لازم تتابع معه.'),
    (29.80, 'عربي وإنجليزي، فاتح وداكن.'),
    (32.60, 'رِنّلي، بطاقات بتجمع الناس.'),
]


def duration(path):
    err = subprocess.run([FF, '-hide_banner', '-i', path], capture_output=True, text=True).stderr
    h, m, s = re.search(r'Duration: (\d+):(\d+):([\d.]+)', err).groups()
    return int(h) * 3600 + int(m) * 60 + float(s)


async def speak(text, rate, path):
    await edge_tts.Communicate(text, VOICE, rate=f'{rate:+d}%').save(path)


async def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    clips = []
    for n, (start, text) in enumerate(LINES):
        end = LINES[n + 1][0] - 0.2 if n + 1 < len(LINES) else DUR - 0.3
        rate, mp3, path = 0, os.path.join(OUT_DIR, 'tmp.mp3'), os.path.join(OUT_DIR, f'line{n + 1}.wav')
        trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,apad=pad_dur=0.08'
        while True:
            await speak(text, rate, mp3)
            subprocess.run([FF, '-v', 'error', '-y', '-i', mp3, '-af', trim, '-ar', '48000', path], check=True)
            d = duration(path)
            if start + d <= end or rate >= 25:
                break
            rate += 5
        print(f'line {n + 1}: {d:.2f}s  rate {rate:+d}%  slot {end - start:.2f}s{"  (TOO LONG)" if start + d > end else ""}')
        clips.append((start, path))

    args = [FF, '-hide_banner', '-v', 'error', '-y', '-i', os.path.join(HERE, 'reel-music.wav'), '-i', os.path.join(HERE, 'reel-sfx.wav')]
    for _, p in clips:
        args += ['-i', p]
    f = []
    for i, (start, _) in enumerate(clips):
        ms = int(start * 1000)
        f.append(f'[{i + 2}:a]aresample=48000,pan=stereo|c0=c0|c1=c0,highpass=f=80,acompressor=threshold=-20dB:ratio=3:attack=5:release=80,adelay={ms}|{ms}[v{i}]')
    f.append(''.join(f'[v{i}]' for i in range(len(clips))) + f'amix=inputs={len(clips)}:normalize=0,apad,atrim=0:{DUR},volume=1.5,asplit=2[vo][key]')
    f.append('[0:a][key]sidechaincompress=threshold=0.03:ratio=6:attack=40:release=450[duck]')
    f.append('[duck][1:a][vo]amix=inputs=3:normalize=0,alimiter=limit=0.95[out]')
    args += ['-filter_complex', ';'.join(f), '-map', '[out]', '-ar', '48000', '-ac', '2', os.path.join(HERE, 'reel-audio.wav')]
    subprocess.run(args, check=True)
    print('reel-audio.wav written with voice-over:', VOICE)


asyncio.run(main())

"""Records the practice words and sentences with a natural voice (Kokoro, Apache 2.0 licence).

pip install kokoro-onnx soundfile ; needs ffmpeg
Download kokoro-v1.0.onnx and voices-v1.0.bin from
https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0 into this folder, then:

    python3 record.py "word or sentence" "another one" ...

Run it for every new word in content.js and for the `k` text of new listening questions.
Text without a recording is read by the phone's own voice. Listen to each new file before publishing.
Single words are cut out of a longer sentence, because the voice adds extra sounds to a word said alone.
"""
import os, re, subprocess, sys
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
SR = 24000
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'audio', 'a')

def name(t):  # must match clip() in practice.js
    t = re.sub(r'\s+', ' ', t.replace('\u2019', "'").replace('\u2018', "'")).strip().lower(); x = 0x811c9dc5
    for b in t.encode('utf-8'): x = ((x ^ b) * 0x01000193) & 0xffffffff
    return f'{x:08x}.mp3'

def after_pause(a):
    f = SR // 100; e = np.array([np.sqrt((a[i:i+f] ** 2).mean()) for i in range(0, len(a) - f, f)]); q = e < .04 * e.max()
    gaps, s = [], None
    for i, x in enumerate(list(q) + [False]):
        if x and s is None: s = i
        if not x and s is not None: gaps.append((i - s, s * f, i * f)); s = None
    gaps = [g for g in gaps if g[1] > .2 * SR and g[2] < len(a) - .15 * SR]
    return a[max(gaps)[2] - int(.03 * SR):] if gaps else a

k = Kokoro('kokoro-v1.0.onnx', 'voices-v1.0.bin'); os.makedirs(OUT, exist_ok=True)
for t in sys.argv[1:]:
    say = lambda x, s: k.create(x, voice='af_heart', speed=s, lang='en-us')[0]
    a = say(t, .92) if t[-1] in '.!?' else after_pause(say(f'The next word is this one: {t}.', .9))
    e = np.where(np.abs(a) > .015 * np.abs(a).max())[0]; a = a[max(0, e[0] - 720):e[-1] + 2400]
    a = np.concatenate([np.zeros(1200), a * (.89 / np.abs(a).max()), np.zeros(3600)]); sf.write('take.wav', a.astype(np.float32), SR)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', 'take.wav', '-af', 'loudnorm=I=-17:TP=-1.5', '-ar', str(SR), '-ac', '1', '-b:a', '48k', os.path.join(OUT, name(t))], check=True)
    print(name(t), t)

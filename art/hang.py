"""Két változat egy WAV-fájlban. Futtatás a projekt gyökeréből a három
kicsomagolt Kenney-csomag közös mappájával. Python 3, scipy, numpy és ffmpeg kell.
"""
from pathlib import Path
import subprocess
import sys
import re
import numpy as np
from scipy import signal
from scipy.io.wavfile import write

RATE = 24000
# Fájlnév, lejátszási sebesség, hangerő a keverésen belül, késés ms-ban.
TAKES = {
    'pont': [[('drop_002', .89, 1, 0), ('impactWood_light_002', 1, .32, 4)],
             [('drop_003', .92, 1, 0), ('impactWood_light_000', .93, .32, 4)]],
    'pukk': [[('impactPunch_medium_002', 1.16, 1, 0), ('impactSoft_heavy_001', 1.35, .9, 4)],
             [('impactPunch_medium_003', 1.14, 1, 0), ('impactSoft_heavy_004', 1.28, .9, 4)]],
    'puff': [[('book_place_1', .85, 1, 0), ('impactSoft_medium_001', 1.55, .72, 0)],
             [('book_place_2', .85, 1, 0), ('impactSoft_medium_004', 1.47, .72, 0)]],
    'suhan': [[('cloth_2', 1.05, 1, 0)], [('cloth_3', 1.16, 1, 0)]],
    'ki': [[('cloth_1', 1, .72, 0), ('drop_leather', .91, 1, 193)],
           [('cloth_4', .87, .62, 0), ('book_close', .82, 1, 201)]],
    'tikk': [[('impactWood_light_001', 1.24, 1, 0)], [('impactWood_light_002', 1.18, 1, 0)]],
    'ding': [[('impactGlass_medium_003', .84, 1, 0), ('impactGlass_light_004', 1.06, .48, 51)],
             [('impactGlass_medium_000', .88, 1, 0), ('impactGlass_light_003', 1.02, .44, 58)]],
    'ajto': [[('door_close_4', 1, 1, 0)], [('door_close_2', .93, 1, 0)]],
    'hopp': [[('footstep_carpet_000', 1, .65, 0), ('cloth_4', 1.55, .48, 4)],
             [('footstep_carpet_002', 1, .65, 0), ('cloth_2', 1.46, .52, 4)]],
    'csipp': [[('drop_004', 1.18, 1, 0)], [('drop_003', 1.13, 1, 0)]],
}


def key(name):
    """A különböző kiadások fájlneveinek egységesítése."""
    return re.sub('[^a-z0-9]', '', name.lower())


def mix(parts, files):
    """Rövid felfutás, a szúrós magasak és a mély dübörgés csillapítása."""
    result = np.zeros(RATE)
    for name, rate, level, delay in parts:
        raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', files[key(name)], '-ac', '1',
                                       '-ar', str(round(RATE/rate)), '-f', 'f32le', '-'])
        samples = np.frombuffer(raw, dtype=np.float32)
        band = signal.butter(2, (85, 4100), btype='bandpass', fs=RATE, output='sos')
        samples = signal.sosfilt(band, samples)
        samples /= max(abs(samples))
        active = np.where(abs(samples) > .018)[0]
        samples = samples[max(0, active[0]-96):active[-1]+1000]
        at = round(delay * RATE / 1000)
        result[at:at+len(samples)] += samples*level
    end = min(len(result), np.where(abs(result) > .005)[0][-1]+1100)
    result = result[:end]
    result[:78] *= np.sin(np.linspace(0, np.pi/2, 78))**2
    result[-960:] *= np.cos(np.linspace(0, np.pi/2, 960))**2
    return result / max(abs(result)) * .84


if __name__ == '__main__':
    files = {key(p.stem): p for p in Path(sys.argv[1]).rglob('*.ogg')}
    for effect, pair in TAKES.items():
        clips = [mix(take, files) for take in pair]
        length = max(map(len, clips))+240
        data = np.concatenate([np.pad(t, (0, length-len(t))) for t in clips])
        write(Path('public/hang')/(effect+'.wav'), RATE, np.round(data*32767).astype('<i2'))

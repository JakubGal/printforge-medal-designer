"""Speaks the words of the film: one wav for every line, and voice.json with their lengths. film.mjs calls it; by hand:

    python -I -X utf8 scripts/film/voice.py LINES.json FOLDER [--engine supertonic|windows|none|auto] [--voice NAME] [--speed 1.0]

LINES.json is {"lang": "en", "lines": {"start": "Turn your run ..."}}. The engines can be exchanged:
  supertonic   the free model Supertonic 3, on this computer (pip install supertonic; its first run loads the model from the internet)
  windows      the voices that come with Windows, for drafts: English George, Hazel, Susan; Slovak Filip; Czech Jakub
  none         no voice: the lengths are only estimated, and the film gets music and clicks
  auto         supertonic when it is installed, otherwise windows, otherwise none
A line that was spoken before, with the same words, voice and speed, is not spoken again.
"""
import argparse, hashlib, importlib.util, json, subprocess, sys
from pathlib import Path

import numpy as np
from scipy.io import wavfile

VOICES = {'supertonic': {'en': 'M1', 'sk': 'M1', 'cs': 'M1'}, 'windows': {'en': 'George', 'sk': 'Filip', 'cs': 'Jakub'}, 'none': {}}
SPEED = {'supertonic': {'en': 1.05, 'sk': 1.05, 'cs': 1.05}, 'windows': {'en': 1.15, 'sk': 1.2, 'cs': 1.2}, 'none': {}}
# How a voice has to read what the page writes. Only the voice gets these; the page and the film keep the words as they are.
# Strava and Garmin need nothing: in Slovak and Czech they are read as they are written, and English voices know them.
SPELL = {
    'en': {'GPX': 'G P X', '3D': '3 D', 'Trailtile': 'Trail tile'},
    'sk': {'Export GPX': 'eksport gé pé iks', 'GPX': 'gé pé iks', '3D': 'tri dé', 'Trailtile': 'Trejltajl'},
    'cs': {'Export GPX': 'eksport gé pé iks', 'GPX': 'gé pé iks', '3D': 'tři dé', 'Trailtile': 'Trejltajl'},
}


def spelled(text, lang):
    for a, b in SPELL.get(lang, {}).items():
        text = text.replace(a, b)
    return text


def guess(text, lang):
    """How long a line takes when nobody speaks it: a quarter of a second, and about 280 English or 180 Slovak or Czech words a minute, like the voices of
    Windows at the speeds above."""
    words = len(text.split())
    return round(0.25 + words * (60 / 280 if lang == 'en' else 60 / 180), 2)


def tidy(rate, x):
    """A line without the silence around it, as numbers from -1 to 1, with soft ends."""
    x = np.asarray(x)
    x = x.astype(np.float64) / {'int16': 32768, 'int32': 2 ** 31}.get(x.dtype.name, 1)
    x = np.squeeze(x)
    if x.ndim > 1:
        x = x.mean(axis=int(x.shape[0] > x.shape[1]))
    n = max(1, int(rate * 0.01))
    loud = np.sqrt(np.convolve(x ** 2, np.ones(n) / n, 'same'))
    over = np.flatnonzero(loud > max(1e-5, loud.max() * 0.012))
    if not len(over):
        return x
    a, b = max(0, over[0] - int(rate * 0.02)), min(len(x), over[-1] + int(rate * 0.06))
    x = x[a:b].copy()
    f = int(rate * 0.008)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    return x


# ---------------------------------------------------------------- the engines: each takes [(text, path of the wav)] and writes the files
def supertonic(jobs, lang, voice, speed):
    import inspect
    from supertonic import TTS
    tts = TTS(auto_download=True)
    style, extra = tts.get_voice_style(voice_name=voice), {}
    if 'speed' in inspect.signature(tts.synthesize).parameters:
        extra['speed'] = speed
    for text, path in jobs:
        wav, _ = tts.synthesize(text, voice_style=style, lang=lang, **extra)
        tts.save_audio(wav, str(path))


POWERSHELL = r"""
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesizer, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$null = [Windows.Media.SpeechSynthesis.SpeechSynthesisStream, Windows.Media.SpeechSynthesis, ContentType = WindowsRuntime]
$task = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0].MakeGenericMethod([Windows.Media.SpeechSynthesis.SpeechSynthesisStream])
$job = Get-Content -Raw -Encoding UTF8 -LiteralPath '@JOB@' | ConvertFrom-Json
$s = New-Object Windows.Media.SpeechSynthesis.SpeechSynthesizer
$all = [Windows.Media.SpeechSynthesis.SpeechSynthesizer]::AllVoices
$v = $all | Where-Object { $_.DisplayName -like ('*' + $job.voice + '*') } | Select-Object -First 1
if (-not $v) { $v = $all | Where-Object { $_.Language -like ($job.lang + '*') } | Select-Object -First 1 }
if (-not $v) { throw ('Windows has no voice for ' + $job.lang) }
$s.Voice = $v
$s.Options.SpeakingRate = [double]$job.speed
foreach ($q in $job.lines) {
  $t = $task.Invoke($null, @($s.SynthesizeTextToStreamAsync($q.text)))
  $null = $t.Wait(60000)
  $in = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($t.Result)
  $out = [System.IO.File]::Create($q.path)
  $in.CopyTo($out); $out.Close(); $in.Close()
}
Write-Output $v.DisplayName
"""


def windows(jobs, lang, voice, speed):
    job = jobs[0][1].parent / 'job.json'
    job.write_text(json.dumps({'lang': lang, 'voice': voice, 'speed': speed, 'lines': [{'text': t, 'path': str(p)} for t, p in jobs]}, ensure_ascii=False), encoding='utf-8')
    r = subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-Command', POWERSHELL.replace('@JOB@', str(job).replace("'", "''"))], capture_output=True, text=True, encoding='utf-8', errors='replace')
    job.unlink(missing_ok=True)
    if r.returncode or not all(p.exists() for _, p in jobs):
        raise RuntimeError('Windows did not speak: ' + (r.stderr or r.stdout).strip()[:400])


ENGINES = {'supertonic': supertonic, 'windows': windows}


def pick(name):
    if name != 'auto':
        return name
    if importlib.util.find_spec('supertonic'):
        return 'supertonic'
    return 'windows' if sys.platform == 'win32' else 'none'


def main():
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('lines'); a.add_argument('folder')
    a.add_argument('--engine', default='auto', choices=['auto', 'supertonic', 'windows', 'none'])
    a.add_argument('--voice', default=''); a.add_argument('--speed', type=float, default=0)
    o = a.parse_args()
    job = json.loads(Path(o.lines).read_text(encoding='utf-8'))
    lang, lines, folder = job['lang'], job['lines'], Path(o.folder)
    folder.mkdir(parents=True, exist_ok=True)
    engine = pick(o.engine); voice = o.voice or VOICES[engine].get(lang, ''); speed = o.speed or SPEED[engine].get(lang, 1)
    book = folder / 'voice.json'
    old = json.loads(book.read_text(encoding='utf-8')) if book.exists() else {}
    out, jobs = {}, []
    for k, text in lines.items():
        key = hashlib.sha1(json.dumps([engine, voice, speed, spelled(text, lang)]).encode()).hexdigest()[:16]
        was = old.get('lines', {}).get(k)
        if engine == 'none':
            out[k] = {'text': text, 'seconds': guess(text, lang)}
        elif was and was.get('key') == key and (folder / was['file']).exists():
            out[k] = was
        else:
            raw = folder / f'{k}.raw.wav'; raw.unlink(missing_ok=True)
            jobs.append((k, text, key, raw)); out[k] = None
    if jobs:
        ENGINES[engine]([(spelled(t, lang), raw) for _, t, _, raw in jobs], lang, voice, speed)
        for k, text, key, raw in jobs:
            rate, x = wavfile.read(raw); x = tidy(rate, x); raw.unlink()
            wavfile.write(folder / f'{k}.wav', rate, (np.clip(x, -1, 1) * 32767).astype(np.int16))
            out[k] = {'text': text, 'file': f'{k}.wav', 'seconds': round(len(x) / rate, 3), 'key': key}
    book.write_text(json.dumps({'lang': lang, 'engine': engine, 'voice': voice, 'speed': speed, 'lines': out}, ensure_ascii=False, indent=1), encoding='utf-8')
    total = sum(v['seconds'] for v in out.values()); words = sum(len(t.split()) for t in lines.values())
    for k, v in out.items():
        print(f"{v['seconds']:6.2f} s  {k:8} {v['text']}")
    print(f'{total:6.2f} s  {words} words, {words / total * 60:.0f} a minute; {engine}{" " + voice if voice else ""}, speed {speed}')


if __name__ == '__main__':
    main()

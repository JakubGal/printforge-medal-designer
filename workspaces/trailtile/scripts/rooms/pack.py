# From the raw pictures of a room to the small files the page loads.   python pack.py living [quality] [try | light]
# For every mood: <room>-<mood>.webp the photograph with a white wall, <room>-<mood>-s.webp the same for phones, <room>-<mood>-light.webp a small picture of the light:
# left the light on the bare wall (as logarithm, every colour from its darkest to its brightest place: low and span in the .json), right (red) how much of the wall's own light comes back onto the wall, (green) onto the things in front of it. Once: <room>-mask.webp where the wall can be seen.
import sys, os, json, tempfile
import numpy as np
from PIL import Image
from dev import film, oetf, grade
HERE = os.path.dirname(os.path.abspath(__file__)); R = os.environ.get('ROOMS_OUT') or os.path.join(tempfile.gettempdir(), 'trailtile-rooms'); COPY = os.path.join(HERE, '..', '..', 'assets', 'rooms')
NUMBERS = json.load(open(os.path.join(HERE, 'numbers.json')))      # for every room: exposure [steps, r, g, b] of its moods, and in metres on the wall [x0, z0, x1, z1] the part for phones, for the small button and near the pieces
def load(n): return np.load(os.path.join(R, n + '.npy'))[..., :3].astype(np.float32)
MOST = 2.2; curve = lambda v: 1 - 0.0784 / (v - 0.44); pale = lambda v: 1 - 1 / (0.15 * (v - curve(v)) + 1)
def paler(c, p): r = c / np.maximum(p, 1e-6); return np.where(p > MOST, (r * (1 - pale(p)) + pale(p) - pale(MOST)) / (1 - pale(MOST)), r)      # a lamp itself is far brighter: it is kept as bright as 8 bits can tell apart, and already as pale as the page would make it
def squeeze(c):
    """The curve of the film without its loss of colour, so that the page can undo it."""
    p = c.max(-1, keepdims=True); return np.where(p > 0.72, paler(c, p) * curve(np.minimum(p, MOST)), c)
def small(a, w): h = round(a.shape[0] * w / a.shape[1]); return np.stack([np.asarray(Image.fromarray(a[..., i]).resize((w, h), Image.BOX if a.shape[1] % w == 0 else Image.LANCZOS)) for i in range(a.shape[-1])], -1)
def blur(a, r):
    k = np.exp(-(np.arange(-int(3 * r), int(3 * r) + 1) / r) ** 2 / 2); k /= k.sum(); n = len(k) // 2
    for ax in (0, 1): b = np.pad(a, [(n, n) if i == ax else (0, 0) for i in range(a.ndim)], 'edge'); a = np.apply_along_axis(lambda v: np.convolve(v, k, 'valid'), ax, b)
    return a
def fill(v, m, r=(1.5, 3, 6, 12, 24, 60)):
    """Carries values into places where there are none (m = 0)."""
    out = v * m; w = m.astype(np.float32).copy()
    for q in r: a, b = blur(v * m, q), blur(m, q); f = np.clip(1 - w, 0, 1) * np.clip(b * 6, 0, 1); out = out + f * a / np.maximum(b, 1e-5); w = w + f
    return out / np.maximum(w, 1e-5)
def u8(a): return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
def coded(b):
    """The light on the bare wall as a logarithm. Close to a lamp, above the brightest value of the photograph, it rises more slowly: only a dark paint shows it there."""
    p = b.max(-1, keepdims=True); b = np.where(p > MOST, b / np.maximum(p, 1e-6) * MOST * (np.maximum(p, MOST) / MOST) ** 0.35, b); low = np.maximum(np.percentile(b.reshape(-1, 3), 0.02, 0), 0.002); high = b.reshape(-1, 3).max(0); return np.log2(np.clip(b, low, high) / low) / np.log2(high / low), [round(float(v), 4) for v in np.log2(low)], [round(float(v), 4) for v in np.log2(high / low)]
PW = 0.8
def parts(room, mood, k, raw):
    lum = lambda a: a @ np.array([0.25, 0.6, 0.15], dtype=np.float32); P, B, B0, K = (np.nan_to_num(load(f'{room}-{mood}-{n}')) * k for n in ('white', 'bare', 'bare0', 'black')); M = load(f'{room}-day-mask')[..., 0].clip(0, 1); w = 360; m = small(M[..., None], w)[..., 0].clip(0, 1); b, b0, white, black = (small(a, w) for a in (B, B0, P, K)); h = m.shape[0]
    x0, z0, x1, z1 = raw['frame']; X, Z = np.meshgrid(x0 + (np.arange(w) + 0.5) / w * (x1 - x0), z1 - (np.arange(h) + 0.5) / h * (z1 - z0)); a = raw['wall']; e = 0.02; on = (X > a[0] + e) & (X < a[2] - e) & (Z > a[1] + e) & (Z < a[3] - e) & (lum(b) > 0.02 * np.median(lum(b)))
    share = np.where(on, 1 - lum(b0) / np.maximum(lum(b), 1e-4), 0); b = fill(b, on.astype(np.float32)[..., None]); sw = blur(fill(share, on.astype(np.float32)), 1.0); sf = np.where(m < 0.02, 1 - lum(black) / np.maximum(lum(white), 1e-4), 0).clip(0, 0.95); sf = fill(blur(sf, 0.7), (m < 0.02).astype(np.float32)); back = float(np.median(share[on & (m > 0.98)])) / PW; return P, b, sw.clip(0, 1), sf.clip(0, 1), M, back
def paint(P, b, sw, sf, M, back, p):
    """What the page does with a wall colour p (linear r, g, b)."""
    H, W = M.shape; up = lambda a: np.asarray(Image.fromarray(a.astype(np.float32)).resize((W, H), Image.BICUBIC)); B = np.stack([up(b[..., i]) for i in range(3)], -1); m = M[..., None]; F = np.clip(P - m * B, 0, None) * np.clip((1 - m) * 40, 0, 1); wall = P - F; p = np.array(p); f = p * (1 - PW * back) / (PW * (1 - p * back)); return F * (1 - up(sf)[..., None] * (1 - f)) + wall * (p / PW) * (1 - up(sw)[..., None] * (1 - f))
if __name__ == '__main__':
    room = sys.argv[1]; q = int(sys.argv[2]) if len(sys.argv) > 2 and sys.argv[2].isdigit() else 78; os.makedirs(COPY, exist_ok=True); moods = [m for m in ('day', 'evening') if os.path.exists(os.path.join(R, f'{room}-{m}-white.npy'))]; mine = NUMBERS[room]; info = {}
    for mood in moods:
        e = mine['exposure'][mood]; k = 2 ** e[0] * np.array(e[1:] or [1, 1, 1], dtype=np.float32); raw = json.load(open(os.path.join(R, f'{room}-{mood}.json'))); P, b, sw, sf, M, back = parts(room, mood, k, raw); im = u8(oetf(squeeze(P))); H, W = M.shape; x0, z0, x1, z1 = raw['frame']; files = {}
        cut = lambda c: [round((c[0] - x0) / (x1 - x0) * W), round((z1 - c[3]) / (z1 - z0) * H), round((c[2] - x0) / (x1 - x0) * W), round((z1 - c[1]) / (z1 - z0) * H)]; back_ = lambda b: [round(v * 1000) for v in (x0 + b[0] / W * (x1 - x0), z1 - b[3] / H * (z1 - z0), x0 + b[2] / W * (x1 - x0), z1 - b[1] / H * (z1 - z0))]; big = cut(raw.get('big') or raw['frame'])      # big: the part of the photograph for wide screens
        glow, low, span = coded(b); u8(np.concatenate([glow, np.stack([sw, sf, np.zeros_like(sw)], -1)], 1)).save(os.path.join(COPY, f'{room}-{mood}-light.webp'), lossless=True, method=6)
        if 'light' in sys.argv: print(room, mood, 'low', low, 'span', span, os.path.getsize(os.path.join(COPY, f'{room}-{mood}-light.webp')) // 1024, 'KB'); info[mood] = dict(low=low, span=span); continue      # only this picture anew
        im.crop(big).save(os.path.join(COPY, f'{room}-{mood}.webp'), quality=q, method=6)
        c = mine['phone']; box = cut(c); sw_ = 1200; sh_ = round(sw_ * (box[3] - box[1]) / (box[2] - box[0])); im.crop(box).resize((sw_, sh_), Image.LANCZOS).save(os.path.join(COPY, f'{room}-{mood}-s.webp'), quality=max(q - 6, 60), method=6)
        if mood == 'day': t = mine['tiny']; tb = [round((t[0] - x0) / (x1 - x0) * W), round((z1 - t[3]) / (z1 - z0) * H), round((t[2] - x0) / (x1 - x0) * W), round((z1 - t[1]) / (z1 - z0) * H)]; u8(grade(oetf(film(P[tb[1]:tb[3], tb[0]:tb[2]])))).resize((288, round(288 * (tb[3] - tb[1]) / (tb[2] - tb[0]))), Image.LANCZOS).save(os.path.join(COPY, f'{room}-tiny.webp'), quality=80, method=6)
        if mood == 'day': g = Image.fromarray((load(f'{room}-day-mask').clip(0, 1) * 255 + 0.5).astype(np.uint8) * np.array([1, 1, 0], dtype=np.uint8)) if raw.get('table') else u8(M); g.crop(big).save(os.path.join(COPY, f'{room}-mask.webp'), lossless=True, method=6); g.crop(box).resize((sw_, sh_), Image.LANCZOS).save(os.path.join(COPY, f'{room}-mask-s.webp'), lossless=True, method=6)
        pts = lambda L, at: [[round(l[0] * 1000), round(l[2] * 1000), round(-l[1] * 1000)] + [float(f'{v * q * sum((l[i] - at[i]) ** 2 for i in range(3)):.3g}') for v, q in zip(l[3:6], k)] + [round(l[6] * 1000)] for l in L]; info[mood] = dict(back=round(back, 3), low=low, span=span, lights=pts(raw['lights'], raw['probe']))
        if raw.get('table'): t = raw['table']; info[mood]['table'] = pts(raw['lights2'], raw.get('probe2') or (t['at'][0], t['at'][1], t['z'] + 0.13)); info['table'] = dict(info.get('table', {}), y=round(t['z'] * 1000), x=round(t['at'][0] * 1000), z=round(-t['at'][1] * 1000), free=[round(v * 1000) for v in t['free']], deep=round(t['deep'] * 1000))
        if raw.get('table', {}).get('lies') and mood == 'day':      # the colour of the table, for the light that comes back from it onto the walls of a model
            at = np.array(raw['probe2']); own = sum(np.array(l[3:6]) * max(0, (l[2] - at[2]) / np.linalg.norm(np.array(l[:3]) - at)) for l in raw['lights2']) * k * PW / np.pi; j0, j1, i0, i1 = [round(v) for v in ((z1 - 0.62) / (z1 - z0) * H, (z1 - 0.40) / (z1 - z0) * H, (-0.2 - x0) / (x1 - x0) * W, (0.2 - x0) / (x1 - x0) * W)]; info['table']['tone'] = [round(float(v), 3) for v in P[j0:j1, i0:i1].reshape(-1, 3).mean(0) / own * PW]; print('colour of the table', info['table']['tone'], 'white there', np.round(own, 3))
        info['wall'] = [round(v * 1000) for v in raw['wall']]; info['eye'] = [round(v * 1000) for v in raw['eye']]; info['frame'] = [round(v * 1000) for v in raw['frame']]; info['small'] = back_(box); info['big'] = back_(big)
        i, j = round((raw['probe'][2] - z1) / (z0 - z1) * b.shape[0]), round((raw['probe'][0] - x0) / (x1 - x0) * 360); print(mood, 'wall in the middle', np.round(b[i, j], 3), 'sum of the lights', np.round(sum(np.array(l[3:6]) * max(0, -(l[1] - raw['probe'][1]) / np.linalg.norm(np.array(l[:3]) - raw['probe'])) for l in raw['lights']) * k * 0.8 / np.pi, 3), 'back', round(back, 3))
        if 'try' in sys.argv:
            cols = dict(sage='#8f9b80', blue='#33475b', clay='#b9755a', dark='#2b2d2f'); lin = lambda h: [((int(h[i:i + 2], 16) / 255 + 0.055) / 1.055) ** 2.4 for i in (1, 3, 5)]; tiles = [u8(grade(oetf(film(paint(P, b, sw, sf, M, back, lin(c)))))).resize((900, round(900 * H / W)), Image.LANCZOS) for c in cols.values()]; t = Image.new('RGB', (1800, tiles[0].height * 2)); [t.paste(x, (900 * (i % 2), tiles[0].height * (i // 2))) for i, x in enumerate(tiles)]; t.save(os.path.join(R, f'{room}-{mood}-colours.jpg'), quality=90)
    if 'light' in sys.argv: f = os.path.join(COPY, f'{room}.json'); old = json.load(open(f)); [old[m].update(info[m]) for m in moods]; json.dump(old, open(f, 'w'), separators=(',', ':')); sys.exit()
    N = mine.get('near')
    if N and all(os.path.exists(os.path.join(R, f'{room}-{m}-near.npy')) for m in moods):      # the part near the pieces, taken from nearer
        x0, z0, x1, z1 = N['full']; M = load(f'{room}-day-near-mask').clip(0, 1); H, W = M.shape[:2]
        for tail, c in (('', N['full']), ('-s', N.get('phone'))):
            if not c: continue
            box = [round((c[0] - x0) / (x1 - x0) * W), round((z1 - c[3]) / (z1 - z0) * H), round((c[2] - x0) / (x1 - x0) * W), round((z1 - c[1]) / (z1 - z0) * H)]; info['near' + tail.replace('-', '_')] = [round(v * 1000) for v in (x0 + box[0] / W * (x1 - x0), z1 - box[3] / H * (z1 - z0), x0 + box[2] / W * (x1 - x0), z1 - box[1] / H * (z1 - z0))]
            for mood in moods: e = mine['exposure'][mood]; k = 2 ** e[0] * np.array(e[1:] or [1, 1, 1], dtype=np.float32); u8(oetf(squeeze(np.nan_to_num(load(f'{room}-{mood}-near')) * k))).crop(box).save(os.path.join(COPY, f'{room}-{mood}-near{tail}.webp'), quality=q - 10, method=6)
            Image.fromarray((M * 255 + 0.5).astype(np.uint8) * np.array([1, 1, 0], dtype=np.uint8)).crop(box).save(os.path.join(COPY, f'{room}-mask-near{tail}.webp'), lossless=True, method=6)
    json.dump(info, open(os.path.join(COPY, f'{room}.json'), 'w'), separators=(',', ':'))
    for f in sorted(os.listdir(COPY)):
        if f.startswith(room): print(f, round(os.path.getsize(os.path.join(COPY, f)) / 1024), 'KB', Image.open(os.path.join(COPY, f)).size if f.endswith('webp') else '')

# From light to a picture, like the page does it.   python dev.py in.npy out.jpg [exposure] [width] [x0 y0 x1 y1 as parts of the picture]
import sys
import numpy as np
from PIL import Image
def load(p): return np.load(p)[..., :3].astype(np.float32)
def film(c):
    """Straight up to 0.72, then a soft shoulder that keeps the hue."""
    p = c.max(-1, keepdims=True); d = 0.28; q = 1 - d * d / (p + d - 0.72); k = np.where(p > 0.72, q / np.maximum(p, 1e-6), 1); c = c * k; g = 1 - 1 / (0.15 * np.maximum(p - q, 0) + 1); return np.where(p > 0.72, c * (1 - g) + q * g, c)
def oetf(c): c = np.clip(c, 0, 1); return np.where(c <= 0.0031308, 12.92 * c, 1.055 * c ** (1 / 2.4) - 0.055)
def grade(c, contrast=0.10):
    """A little more contrast around the middle, on the finished picture."""
    return c + contrast * (c - c * c) * (2 * c - 1) * 2
if __name__ == '__main__':
    e = [float(v) for v in (sys.argv[3] if len(sys.argv) > 3 else '0').split(',')]; a = load(sys.argv[1]) * 2 ** e[0] * np.array(e[1:] or [1, 1, 1], dtype=np.float32); w = int(sys.argv[4]) if len(sys.argv) > 4 else 0
    if len(sys.argv) > 8: x0, y0, x1, y1 = map(float, sys.argv[5:9]); H, W = a.shape[:2]; a = a[int(y0 * H):int(y1 * H), int(x0 * W):int(x1 * W)]
    print('median', np.round(np.median(a.reshape(-1, 3), 0), 3), '90 %', np.round(np.percentile(a.reshape(-1, 3), 90, 0), 3))
    im = Image.fromarray((np.clip(grade(oetf(film(a))), 0, 1) * 255 + 0.5).astype(np.uint8))
    if w and w != im.width: im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(sys.argv[2], quality=92); print(sys.argv[2], im.size)

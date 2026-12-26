# What the things in the rooms are made of. Every material is worked out from numbers, there are no pictures in it.
from kit import *

@mat
def paint(color='#ffffff', albedo=0.80, rough=1.0):
    """Matt wall paint. Pure soft light and no shine, so that the page can paint the wall in another colour afterwards."""
    g = Graph('paint'); return g.end(g.node('BsdfDiffuse', 0, None, Color=(albedo, albedo, albedo, 1) if color == '#ffffff' else color, Roughness=0.0))
@mat
def lacquer(color='#f2f0ea', rough=0.35, coat=0.0):
    g = Graph('lacquer'); n = g.noise(g.obj(), 60, 2); return g.end(g.pbr(color, rough, 0.45, Normal=g.bump(n, 0.25, 0.0006), Coat_Weight=coat, Coat_Roughness=0.2))
@mat
def oak(light='#cdaa7e', dark='#a07a4e', rough=0.42, own=False, ring=230.0, coat=0.0, pore=1.0, up=False):
    """Oiled oak. The attribute `grain` says where a corner lies in its tree (x along the trunk), `tone` how light its board is."""
    g = Graph('oak'); p = g.obj() if own else g.vec('grain'); p = g.xyz(p.z, p.x + 0.031, p.y + 0.047) if up else p; t = g.rand() if own else g.attr('tone')
    slow = g.noise(g.mul(p, 0.8, 4.5, 4.5), 1.0, 2, 0.5) - 0.5; mid = g.noise(g.mul(p, 2.6, 20, 20), 1.0, 3, 0.55) - 0.5; tiny = g.noise(g.mul(p, 9, 160, 160), 1.0, 2) - 0.5
    y = p.y + slow * 0.055 + mid * 0.008 + tiny * 0.0009; z = p.z + p.x * 0.022 + slow * 0.03; r = g.math('SQRT', y * y + z * z); wide = g.noise(g.xyz(r * 34, 0.0, 0.0), 1.0, 2) - 0.5; f = g.fract(r * ring + wide * 5.0)      # rings, some years wide and some narrow
    late = g.smooth(f, 0.25, 0.92) * (1.0 - g.smooth(f, 0.93, 1.0)); fibre = g.noise(g.mul(p, 5, 620, 620), 1.0, 3, 0.6); streak = g.noise(g.mul(p, 1.6, 70, 70), 1.0, 3, 0.6)
    holes = g.smooth(g.noise(g.mul(p, 26, 1500, 1500), 1.0, 1), 0.60, 0.72) * (1.0 - late * 0.75) * pore; c = g.mix(late * 0.52 + (fibre - 0.5) * 0.55 + (streak - 0.5) * 0.5 + 0.08, light, dark); c = g.mix(holes * 0.55, c, '#6b4a2c'); c = g.mix(0.34 * t, c, g.mix(0.5, dark, '#8b6a45')); c = g.mix(g.math('MULTIPLY', g.fract(t * 7.3), 0.16), c, '#d9c09a')
    return g.end(g.pbr(c, g.range(fibre, 0.2, 0.8, rough - 0.05, rough + 0.09), 0.42, Normal=g.bump(fibre * 0.5 - holes * 1.0 + late * 0.15, 0.45, 0.00022), Coat_Weight=coat, Coat_Roughness=0.25))
def oak_up(light, dark, rough=0.42): return oak(light, dark, rough, own=True, up=True)
@mat
def walnut(rough=0.40): return oak('#8a6243', '#4e3322', rough)
@mat
def black_oak(rough=0.45): return oak('#3a332d', '#191613', rough)
@mat
def fabric(warp='#d8cfc0', weft='#cbbfad', thread=0.0014, fuzz=0.35, slub=0.6, rough=0.92, relief=1.0, mottle=0.10, twill=False, own=False):
    """Woven cloth. The uv of a corner says where it lies on the bolt, in metres."""
    g = Graph('fabric'); uv = g.obj() if own else g.uv(); a = uv.x / thread; b = uv.y / thread; ia = g.math('FLOOR', a); ib = g.math('FLOOR', b); fa = g.fract(a) * 2.0 - 1.0; fb = g.fract(b) * 2.0 - 1.0
    over = g.math('LESS_THAN', g.fract((ia + ib * (1.0 if not twill else 1.0)) * (0.5 if not twill else 0.25)), 0.25 if not twill else 0.5); ha = 1.0 - fa * fa; hb = 1.0 - fb * fb; h = g.lerp(over, ha * (0.6 + 0.4 * hb), hb * (0.6 + 0.4 * ha))
    ra = g.noise(g.xyz(ia * 1.37, uv.y * 55.0, 3.0), 1.0, 2, 0.6); rb = g.noise(g.xyz(uv.x * 55.0, ib * 1.37, 9.0), 1.0, 2, 0.6); big = g.noise(g.xyz(uv.x, uv.y, 0.0), 9.0, 4, 0.6); c = g.mix(over, warp, weft); tone = g.lerp(over, ra, rb)
    c = g.vmath('SCALE', c, 1.0 + (tone - 0.5) * slub * 0.75 + (big - 0.5) * mottle * 3.0)
    c = g.mix((1.0 - h) * 0.30, c, g.mix(0.75, c, (0, 0, 0, 1))); return g.end(g.pbr(c, rough, 0.25, Sheen_Weight=fuzz * 0.35, Sheen_Roughness=0.4, Sheen_Tint=g.mix(0.15, c, (1, 1, 1, 1)), Normal=g.bump(h * 0.8 + tone * 0.9 + big * 1.2, 0.7 * relief, thread * 0.5)))
@mat
def velvet(color='#a4532f', deep='#5b2714'):
    g = Graph('velvet'); uv = g.uv(); n = g.noise(g.xyz(uv.x, uv.y, 0.0), 14, 4, 0.6); f = g.facing(0.35); c = g.mix(n * 0.5 + 0.1, color, deep); return g.end(g.pbr(c, 0.85, 0.15, Sheen_Weight=0.9, Sheen_Roughness=0.32, Sheen_Tint=srgb('#f0b48e'), Normal=g.bump(g.noise(g.xyz(uv.x, uv.y, 0.0), 700, 2), 0.35, 0.0006)))
@mat
def boucle(color='#e7dfd2', dark='#b9ad9b', size=0.0085, deep=0.0035, lines=None, contrast=1.0):
    """Wool with curls. lines: the colour of a thin pattern of large diamonds, as on rugs from the Atlas."""
    g = Graph('boucle'); uv = g.uv(); p = g.xyz(uv.x, uv.y, 0.0); q = g.vmath('ADD', p, g.vmath('SCALE', g.noise(p, 90, 2, out='Color'), 0.006)); d = g.voronoi(q, 1 / size, 'SMOOTH_F1'); e = g.voronoi(q, 2.3 / size, 'F1'); h = 1.0 - d * 0.9 - e * 0.35; top = color if isinstance(color, str) else color; c = g.mix(g.smooth(h, 0.05, 0.75) * contrast + (1.0 - contrast), dark, color)
    if lines:
        w = g.noise(p, 3.2, 3, 0.6) - 0.5; k = g.noise(p, 60, 2) - 0.5; a = g.fract((uv.x / 0.62 + uv.y / 0.92) + w * 0.10); b = g.fract((uv.x / 0.62 - uv.y / 0.92) + w * 0.10 + 0.31); near = g.min(g.min(a, 1.0 - a), g.min(b, 1.0 - b)); on = 1.0 - g.smooth(near + k * 0.02, 0.014, 0.034); c = g.mix(on * 0.62, c, g.mix(g.smooth(h, 0.05, 0.75), g.mix(0.5, lines, (0, 0, 0, 1)), lines))
    return g.end(g.pbr(c, 0.95, 0.15, Sheen_Weight=0.25, Sheen_Roughness=0.5, Normal=g.bump(h, 0.9, deep)))
@mat
def knit(color='#d9d2c4', dark='#a79d8b', stitch=0.011):
    """Thick knitting: rows of small v shapes."""
    g = Graph('knit'); uv = g.uv(); a = uv.x / stitch; f = g.fract(a); s = g.abs(f - 0.5) * 2.0; v = g.fract(uv.y / (stitch * 0.82) + s * 0.62); r = 1.0 - g.abs(v - 0.5) * 2.0; side = 1.0 - g.math('POWER', g.abs(s - 0.5) * 2.0, 2.5); h = g.math('POWER', g.max(r, 0.0), 0.6) * side; ply = g.sin((uv.y * 1.0 + s * stitch * 1.4) * 2800.0) * 0.06; n = g.noise(g.xyz(uv.x, uv.y, 0.0), 420, 3, 0.7); c = g.mix(g.smooth(h, 0.0, 0.75) * 0.85 + n * 0.25, dark, color)
    return g.end(g.pbr(c, 0.95, 0.12, Sheen_Weight=0.55, Sheen_Roughness=0.5, Normal=g.bump(h + ply + n * 0.25, 0.9, stitch * 0.33)))
@mat
def sheer(color='#f4f0e8', through=0.55, thread=0.0011):
    """Linen for curtains: light comes through it."""
    g = Graph('sheer'); uv = g.uv(); a = g.noise(g.xyz(uv.x * 900, uv.y * 14, 0.0), 1, 2, 0.6); b = g.noise(g.xyz(uv.x * 14, uv.y * 900, 5.0), 1, 2, 0.6); c = g.mix((a + b) * 0.5, g.mix(0.16, color, (0, 0, 0, 1)), color); d = g.node('BsdfDiffuse', 0, None, Color=c); t = g.node('BsdfTranslucent', 0, None, Color=c); return g.end(g.blend(through, d, t))
@mat
def clay(color='#e6dfd2', speck='#7b6a55', specks=0.8, rough=0.55, rings=0.5, shade='#d3c7b4', shine=0.35):
    """Stoneware with a matt glaze, small dark specks and the traces of the wheel."""
    g = Graph('clay'); p = g.obj(); n = g.noise(p, 9, 4, 0.6); v = g.voronoi(p, 420, 'F1'); s = g.voronoi(p, 420, 'F1', 'Color'); dot = (1.0 - g.smooth(v, 0.10, 0.22)) * g.math('GREATER_THAN', g.part(s, 0), 1.0 - 0.10 * specks); w = g.sin(p.z * 900.0 + n * 8.0) * g.noise(p, 22, 2); c = g.mix(g.smooth(n, 0.35, 0.7), color, shade); c = g.mix(dot * 0.85, c, speck)
    return g.end(g.pbr(c, g.range(n, 0.3, 0.7, rough - 0.08, rough + 0.1), shine, Normal=g.bump(w * 0.6 * rings + n * 0.6, 0.35, 0.0011)))
@mat
def terracotta(color='#b8694a'):
    g = Graph('terracotta'); p = g.obj(); n = g.noise(p, 14, 6, 0.7); f = g.noise(p, 240, 3, 0.6); c = g.mix(g.smooth(n, 0.3, 0.75), color, '#c98a6c'); c = g.mix(g.smooth(g.noise(p, 5, 4, 0.7), 0.55, 0.8) * 0.4, c, '#d9b7a2'); return g.end(g.pbr(c, 0.88, 0.2, Normal=g.bump(f + n, 0.4, 0.0008)))
@mat
def metal(color='#17181a', rough=0.38, real=False, brush=0.0):
    g = Graph('metal'); n = g.noise(g.mul(g.obj(), 1, 1, 1), 900, 2); return g.end(g.pbr(color, g.range(n, 0.3, 0.7, rough - 0.05, rough + 0.05), 0.5, Metallic=1.0 if real else 0.0, Normal=g.bump(n, 0.12, 0.0003), Anisotropic=brush))
brass = lambda rough=0.30: metal('#b8925a', rough, True, 0.4)
@mat
def leaf(top='#2f5130', rib='#93ab6a', under='#6f8a58', gloss=0.34, through=0.22, veins=11.0, vary=0.5, dust=0.06):
    """A leaf: uv runs along it (0 to 1) and across it (-1 to 1), `tone` is different for every leaf."""
    g = Graph('leaf'); uv = g.uv(); u = uv.x; v = g.abs(uv.y); t = g.attr('tone'); mid = g.math('EXPONENT', -(v * v) / 0.0011); s = g.fract(u * veins - v * 2.1 * (veins / 11.0)); s = g.abs(s - 0.5) * 2.0; vein = g.smooth(s, 0.90, 1.0) * (1.0 - g.smooth(v, 0.75, 1.0)); n = g.noise(g.xyz(uv.x * 3.0, uv.y * 1.2, t * 40.0), 2.0, 5, 0.65)
    c = g.mix(n * 0.6 + (t - 0.5) * vary, top, g.mix(0.6, top, '#6d8a3a')); c = g.mix(vein * 0.30, c, rib); c = g.mix(mid * 0.85, c, rib); low = g.mix(vein * 0.3 + mid * 0.6, under, g.mix(0.5, under, '#c5cf9f')); b = g.back(); c = g.mix(b, c, low); c = g.mix(dust, c, '#c9c6b8')
    s1 = g.pbr(c, g.lerp(b, gloss + n * 0.12, 0.62), 0.45, Normal=g.bump(-vein * 0.5 - mid * 1.0 + (1.0 - s) * 0.35 + n * 0.3, 0.5, 0.0018)); return g.end(g.blend(through, s1, g.node('BsdfTranslucent', 0, None, Color=g.mix(0.5, c, '#9fbf4a'))))
@mat
def bark(color='#7a6654', dark='#4b3c30'):
    g = Graph('bark'); p = g.obj(); n = g.noise(g.mul(p, 60, 60, 14), 1.0, 5, 0.65); return g.end(g.pbr(g.mix(g.smooth(n, 0.3, 0.7), dark, color), 0.9, 0.2, Normal=g.bump(n, 0.8, 0.002)))
@mat
def soil():
    g = Graph('soil'); p = g.obj(); n = g.noise(p, 130, 5, 0.75); return g.end(g.pbr(g.mix(n, '#241a13', '#57443a'), 0.95, 0.15, Normal=g.bump(n, 1.0, 0.006)))
@mat
def pages(color='#ece4d2'):
    g = Graph('pages'); p = g.obj(); n = g.noise(g.mul(p, 5, 5, 2600), 1.0, 1); w = g.noise(g.mul(p, 9, 9, 160), 1.0, 2); return g.end(g.pbr(g.mix(n * 0.45 + w * 0.2, color, '#b9ab8f'), 0.9, 0.15, Normal=g.bump(n, 0.4, 0.0004)))
@mat
def cover(color='#7d3b2a', rough=0.72, weave=True):
    g = Graph('cover'); p = g.obj(); n = g.noise(p, 1500, 1); m = g.noise(p, 12, 4, 0.6); return g.end(g.pbr(g.mix(m * 0.35, color, g.mix(0.35, color, (1, 1, 1, 1))), rough, 0.35, Normal=g.bump(n, 0.5 if weave else 0.08, 0.0006)))
@mat
def paper(color='#f1ece1', rough=0.8):
    g = Graph('paper'); return g.end(g.pbr(color, rough, 0.25, Normal=g.bump(g.noise(g.obj(), 700, 2), 0.15, 0.0003)))
@mat
def coffee(): g = Graph('coffee'); return g.end(g.pbr('#2a160b', 0.08, 0.5))
@mat
def glow(color=(1, 0.8, 0.55), power=10.0): g = Graph('glow'); return g.end(g.node('Emission', 0, None, Color=(*color[:3], 1), Strength=power))
@mat
def shade(color='#efe6d4', through=0.62, thread=0.0016):
    """The cloth of a lamp shade."""
    g = Graph('shade'); uv = g.uv(); a = g.noise(g.xyz(uv.x * 620, uv.y * 12, 0.0), 1, 2, 0.6); b = g.noise(g.xyz(uv.x * 12, uv.y * 620, 5.0), 1, 2, 0.6); w = (a + b) * 0.5; c = g.mix(g.smooth(w, 0.3, 0.7), g.mix(0.25, color, '#9b8a6c'), color); return g.end(g.blend(through, g.node('BsdfDiffuse', 0, None, Color=c, Normal=g.bump(w, 0.4, 0.0008)), g.node('BsdfTranslucent', 0, None, Color=c)))
@mat
def rubber(color='#1c1c1e', rough=0.7): g = Graph('rubber'); return g.end(g.pbr(color, rough, 0.35, Normal=g.bump(g.noise(g.obj(), 900, 2), 0.2, 0.0004)))
@mat
def chart(paper_='#f3eee0'):
    """A printed hiking map: contour lines, woods, a stream and a red trail, all from noise. uv in metres."""
    g = Graph('chart'); uv = g.uv(); p = g.xyz(uv.x, uv.y, 0.0); h = g.noise(p, 4.2, 5, 0.52) * 26.0; f = g.fract(h); thin = 1.0 - g.smooth(g.min(f, 1.0 - f), 0.03, 0.10); k = g.fract(h / 5.0); bold = 1.0 - g.smooth(g.min(k, 1.0 - k), 0.012, 0.035); wood = g.smooth(g.noise(p, 6.5, 4, 0.55), 0.49, 0.53); c = g.mix(wood, paper_, '#cfdcb4'); c = g.mix(thin * 0.42, c, '#b98a5c'); c = g.mix(bold * 0.6, c, '#a06f42')
    r = g.abs(g.noise(p, 2.7, 3, 0.5, dist=0.3) - 0.5); c = g.mix(1.0 - g.smooth(r, 0.0022, 0.0040), c, '#5b9bc4'); t = g.abs(g.noise(g.xyz(uv.x + 3.1, uv.y, 4.0), 2.2, 3, 0.45) - 0.47); c = g.mix(1.0 - g.smooth(t, 0.0022, 0.0036), c, '#c5372c'); e = g.fract(uv.x / 0.105); q = g.fract(uv.y / 0.148); crease = g.max(1.0 - g.smooth(g.min(e, 1.0 - e), 0.0, 0.02), 1.0 - g.smooth(g.min(q, 1.0 - q), 0.0, 0.014)); c = g.mix(crease * 0.10, c, '#8c8168')
    return g.end(g.pbr(c, 0.62, 0.3, Normal=g.bump(crease, -0.5, 0.0012)))
@mat
def pencil_paint(color='#c8452f'): g = Graph('pencil'); return g.end(g.pbr(color, 0.28, 0.5, Coat_Weight=0.4, Coat_Roughness=0.15))
@mat
def raw_wood(): g = Graph('raw wood'); n = g.noise(g.mul(g.obj(), 300, 300, 20), 1.0, 3); return g.end(g.pbr(g.mix(n, '#e6c79a', '#cfa873'), 0.7, 0.3))

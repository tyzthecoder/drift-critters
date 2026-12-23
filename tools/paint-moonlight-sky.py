# Paints the night of Moonlight Tavern: the moon with the stone face (eyes open and shut) and the sky all around.
#   python3 tools/paint-moonlight-sky.py        needs numpy and Pillow. Writes models/sky/moon.webp and models/sky/night.webp
import numpy as np
from PIL import Image
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / 'models' / 'sky'
rng = np.random.default_rng(7)
MOON = np.array([0.2, 0.40, 1.0]); MOON /= np.linalg.norm(MOON)          # where it hangs: must match look.moon in js/moonlight-track.js
VORTEX = np.array([-0.85, 0.62, -0.55]); VORTEX /= np.linalg.norm(VORTEX)

def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
lattice = rng.random((64, 64, 64))
def noise(p):  # soft noise in space
    i = np.floor(p).astype(int); f = p - i; f = f * f * (3 - 2 * f); out = 0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (f[..., 0] if dx else 1 - f[..., 0]) * (f[..., 1] if dy else 1 - f[..., 1]) * (f[..., 2] if dz else 1 - f[..., 2])
                out = out + w * lattice[(i[..., 0] + dx) % 64, (i[..., 1] + dy) % 64, (i[..., 2] + dz) % 64]
    return out
def fbm(p, layers=5):
    total, part, whole = 0, 0.5, 0
    for k in range(layers):
        total = total + noise(p * 2 ** k + 17.3 * k) * part; whole += part; part *= 0.52
    return total / whole
def hexes(*names): return np.array([[int(n[i:i + 2], 16) / 255 for i in (1, 3, 5)] for n in names])
def ramp(colors, t):
    k = np.clip(t, 0, 0.9999) * (len(colors) - 1); i = k.astype(int); f = (k - i)[..., None]
    return colors[i] * (1 - f) + colors[i + 1] * f
def blur(a, r):
    k = np.exp(-(np.arange(-int(r * 3), int(r * 3) + 1) / r) ** 2 / 2); k /= k.sum(); wide = len(k) // 2
    for axis in (0, 1): a = np.apply_along_axis(lambda line: np.convolve(np.pad(line, wide, 'edge'), k, 'valid'), axis, a)
    return a

# ---------------------------------------------------------------- the moon
def moon(shut, n=1024):
    y, x = np.mgrid[1:-1:n * 1j, -1:1:n * 1j]; x = x * 1.02; y = y * 1.02; r = np.hypot(x, y); ball = np.sqrt(np.clip(1 - r ** 2, 0, 1)); ax = np.abs(x)
    bump = lambda cx, cy, sx, sy, turn=0.0: np.exp(-((((ax - cx) * np.cos(turn) + (y - cy) * np.sin(turn)) / sx) ** 2 + ((-(ax - cx) * np.sin(turn) + (y - cy) * np.cos(turn)) / sy) ** 2))
    groove = lambda line, wide: np.exp(-(line / wide) ** 2)
    p = np.stack([x * 3 + 9, y * 3 + 9, ball * 3], -1); grain = fbm(p * 5, 5) - 0.5; big = fbm(p, 4) - 0.5
    h = big * 0.10 + grain * 0.022
    # brow, heavy and drawn together over the nose; a long straight nose; cheekbones, folds, a mouth that has been shut for ages, a chin
    h += 0.17 * bump(0.29, 0.255, 0.23, 0.055, 0.30) + 0.05 * bump(0.09, 0.19, 0.06, 0.08) + 0.05 * bump(0.0, 0.55, 0.45, 0.2)
    h -= 0.26 * bump(0.29, 0.10, 0.165, 0.095, 0.12)
    width = 0.052 + 0.05 * smooth(-y, -0.15, 0.2); nose = np.exp(-(ax / width) ** 2) * smooth(y, -0.27, -0.2) * (1 - smooth(y, 0.12, 0.3))
    h += nose * (0.13 + 0.12 * smooth(-y, -0.2, 0.2)) + 0.07 * bump(0.075, -0.185, 0.045, 0.04) - 0.10 * bump(0.045, -0.245, 0.028, 0.018)
    h += 0.10 * bump(0.44, -0.07, 0.16, 0.08, -0.35) - 0.09 * bump(0.43, -0.33, 0.13, 0.15)
    fold = ax - (0.13 + 0.17 * smooth(-y, 0.12, 0.5)); h -= 0.05 * groove(fold, 0.022) * smooth(-y, 0.12, 0.22) * (1 - smooth(-y, 0.42, 0.56))
    lip = y + 0.445 + 0.55 * ax ** 2; open_ = 1 - smooth(ax, 0.17, 0.27)
    h += (0.065 * np.exp(-((lip - 0.045) / 0.036) ** 2) + 0.085 * np.exp(-((lip + 0.055) / 0.042) ** 2)) * open_ - 0.11 * np.exp(-(lip / 0.015) ** 2) * (1 - smooth(ax, 0.22, 0.30))
    h += 0.10 * bump(0, -0.70, 0.15, 0.09) - 0.05 * bump(0, -0.575, 0.13, 0.03)
    for k, yy in enumerate((0.44, 0.53, 0.61)): h -= 0.022 * groove(y - yy - 0.03 * np.cos(ax * 8 + k), 0.011) * (1 - smooth(ax, 0.2, 0.4))
    h -= 0.045 * groove(ax - 0.045 - 0.15 * np.abs(y - 0.24), 0.012) * smooth(y, 0.14, 0.2) * (1 - smooth(y, 0.33, 0.42))
    # the eyes: a stone ball between two heavy lids
    ex, ey = (ax - 0.29) / 0.135, (y - 0.105 - 0.10 * (ax - 0.29)) / 0.062; eye = ex ** 2 + ey ** 2
    h += 0.10 * np.exp(-(eye / 1.1) ** 2); lids = np.exp(-((np.sqrt(eye) - 1.12) / 0.17) ** 2); h += lids * np.where(ey > 0, 0.055, 0.035)
    if shut: h -= 0.06 * np.exp(-((ey + 0.45 - 0.35 * ex ** 2) / 0.13) ** 2) * (np.abs(ex) < 1.02)
    # craters, thinner over the face so it stays readable
    random = np.random.default_rng(21)
    for _ in range(150):
        a, d = random.random() * 6.283, np.sqrt(random.random()) * 0.97; cx, cy = np.cos(a) * d, np.sin(a) * d; size = 0.012 + 0.075 * random.random() ** 3.2
        if abs(cx) < 0.5 and -0.62 < cy < 0.36 and size > 0.022: continue
        q = np.hypot((x - cx), (y - cy)) / size
        if size > 0.02: q = q / (0.75 + 0.25 * np.sqrt(max(0.05, 1 - d * d)))
        h += size * 0.55 * (np.exp(-((q - 1.05) / 0.22) ** 2) - 0.95 * np.exp(-(q / 0.78) ** 4))
    full = ball * 0.62 + h * smooth(1 - r, 0, 0.12)
    gy, gx = np.gradient(full, 2.04 / n); nx, ny, nz = -gx, gy, np.ones_like(gx); long = np.sqrt(nx ** 2 + ny ** 2 + nz ** 2)
    light = np.array([-0.42, 0.62, 0.66]); light /= np.linalg.norm(light); lit = np.clip((nx * light[0] + ny * light[1] + nz * light[2]) / long, 0, 1)
    hollow = np.clip((full - blur(full, n / 45)) * 9 + (full - blur(full, n / 130)) * 9, -1, 0.6)
    tone = 0.16 + lit * 0.78 + hollow * 0.42 + grain * 0.18 + big * 0.22
    color = ramp(hexes('#2b2358', '#5a4f94', '#9c97cf', '#d9d8f2', '#fbf8ff', '#ffffff'), tone)
    if not shut: # cold light far back in the sockets
        inside = smooth(-eye, -0.98, -0.72); pupil = np.exp(-((ax - 0.275) ** 2 + (y - 0.098) ** 2) / 0.00095)
        glow = np.exp(-eye * 0.85)
        color = color * (1 - inside[..., None]) + inside[..., None] * (hexes('#3b3f9a')[0] + (0.25 + 0.55 * smooth(1 - eye, 0, 1))[..., None] * hexes('#9fc4ff')[0])
        color = color + pupil[..., None] * hexes('#e9fbff')[0] * 0.9 + (glow * 0.16)[..., None] * hexes('#9ec2ff')[0]
    alpha = 1 - smooth(r, 0.982, 1.0); return np.dstack([np.clip(color, 0, 1), alpha])

both = np.hstack([moon(False), moon(True)]); Image.fromarray((both * 255).astype(np.uint8), 'RGBA').resize((1024, 512), Image.LANCZOS).save(OUT / 'moon.webp', quality=88, method=6)

# ---------------------------------------------------------------- the sky
W, H = 2048, 1024
v, u = np.mgrid[0.5 / H:1 - 0.5 / H:H * 1j, 0.5 / W:1 - 0.5 / W:W * 1j]; theta, phi = v * np.pi, u * 2 * np.pi
d = np.stack([-np.cos(phi) * np.sin(theta), np.cos(theta), np.sin(phi) * np.sin(theta)], -1); up = d[..., 1]
moonward = d @ MOON; far = np.arccos(np.clip(moonward, -1, 1))
q = d * np.array([2.2, 6.5, 2.2]) + 30; q = q + 0.9 * np.stack([fbm(d * 2.2 + 5, 3), fbm(d * 2.2 + 11, 3), fbm(d * 2.2 + 23, 3)], -1)  # long torn streaks
streak, veil, patch = fbm(q, 6), fbm(q * 2.1 + 9, 5), fbm(d * 1.7 + 40, 4)
base = ramp(hexes('#3a2f86', '#2a2478', '#1c1a62', '#11114a', '#0a0b34', '#070726'), smooth(up, -0.05, 0.95) ** 0.8)
sky = base + (0.10 * (1 - smooth(far, 0.2, 1.5)))[..., None] * hexes('#5a62d8')[0]
cloud = smooth(streak * 0.72 + veil * 0.28, 0.45, 0.66) * smooth(up, -0.12, 0.08)
tint = ramp(hexes('#1d1a5c', '#352a8e', '#5a35b0', '#8a3fb6', '#b65cc0'), smooth(patch, 0.32, 0.68) * 0.72 + veil * 0.3)
edge = np.clip(streak - fbm(q + d * 0 + MOON * 0.16, 6), -0.12, 0.12) / 0.12  # the side that looks at the moon
sky = sky * (1 - 0.72 * cloud[..., None]) + tint * (cloud * (0.62 + 0.25 * edge + 0.75 * np.exp(-far * 1.9)))[..., None]
sky += (np.exp(-((far - 0.21).clip(0) / 0.13)) * 0.30 + np.exp(-far * 2.4) * 0.16)[..., None] * hexes('#a79cf0')[0]  # its halo
rose = smooth(fbm(d * 2.6 + 70, 5), 0.52, 0.74) * smooth(up, 0.05, 0.4); sky += rose[..., None] * hexes('#6b2a86')[0] * 0.38
teal = smooth(fbm(d * 2.0 + 90, 4), 0.55, 0.74) * smooth(up, 0, 0.3); sky += teal[..., None] * hexes('#0f5a78')[0] * 0.30
# far away, something turns: a violet whirl round a black heart
side = np.cross(VORTEX, [0, 1, 0]); side /= np.linalg.norm(side); over = np.cross(side, VORTEX); vx, vy = d @ side, (d @ over) * 1.7; vr = np.hypot(vx, vy); va = np.arctan2(vy, vx)
front = smooth(d @ VORTEX, 0.2, 0.6); arms = 0.5 + 0.5 * np.sin(va * 3 - np.log(vr + 0.012) * 5.2 + fbm(d * 9 + 3, 4) * 4)
whirl = front * np.exp(-((vr - 0.10) / 0.10) ** 2) * (0.25 + 0.75 * arms); sky = sky * (1 - 0.85 * front * np.exp(-(vr / 0.045) ** 2))[..., None] + whirl[..., None] * hexes('#8a4be0')[0] * 0.62
sky += (front * np.exp(-((vr - 0.055) / 0.012) ** 2))[..., None] * hexes('#e2b8ff')[0] * 0.5
# stars: thousands of faint ones, thicker in a band, hidden by cloud
clear = (1 - cloud * 0.92) * smooth(up, -0.02, 0.15) * (1 - np.exp(-far * 3.4)); band = np.exp(-((d @ np.array([0.62, 0.55, -0.56])) / 0.22) ** 2)
random = rng.random((H, W)); rate = (0.0024 + 0.0075 * band) * np.sin(theta); star = (random < rate) * rng.random((H, W)) ** 3
hue = ramp(hexes('#ffd9b0', '#ffffff', '#cfd8ff', '#b8b0ff'), rng.random((H, W))); sky += (star * 1.15 * clear)[..., None] * hue + (band * 0.05 * clear * fbm(d * 7 + 5, 5))[..., None] * hexes('#a99cff')[0]
sky = np.clip(sky, 0, 1) ** 1.04; levels = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - 0.5  # a little dither: no bands
sky += (np.tile(levels, (H // 4, W // 4)) / 110)[..., None]
Image.fromarray((np.clip(sky, 0, 1) * 255).astype(np.uint8)).save(OUT / 'night.webp', quality=86, method=6)

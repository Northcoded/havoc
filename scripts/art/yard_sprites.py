"""Pixel-art sprites for the construction yard demo (public/sites/yard/*.png).

Drawn here from simple shapes so the art is Havoc's own (MIT, like the rest of the repo) and anyone can change it:
edit a sprite below and run  python3 scripts/art/yard_sprites.py  to redraw them all.
Each sprite is drawn small, given a dark outline, and saved at its pixel size; the page scales it up with crisp pixels.
"""
from PIL import Image, ImageDraw
import os

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'sites', 'yard')

# the palette: a few warm site colours, each with a light and a dark step
C = {
    'ink': (28, 26, 30), 'shadow': (52, 48, 54),
    'y': (246, 190, 46), 'y_hi': (255, 226, 120), 'y_lo': (204, 136, 22),
    'o': (240, 112, 40), 'o_hi': (255, 160, 90), 'o_lo': (186, 70, 26),
    'r': (214, 54, 48), 'w': (246, 244, 236), 'w_lo': (206, 204, 196),
    'g': (124, 128, 136), 'g_hi': (172, 178, 186), 'g_lo': (84, 86, 94), 'g_dk': (56, 58, 66),
    'glass': (150, 210, 236), 'glass_hi': (214, 240, 250),
    'blue': (64, 124, 210), 'blue_lo': (40, 82, 156), 'green': (70, 170, 96),
    'wood': (178, 122, 70), 'wood_lo': (130, 84, 46), 'conc': (190, 186, 176), 'conc_lo': (150, 146, 138),
}


def sprite(w, h):
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def outline(im, colour=C['ink']):
    """A one-pixel dark outline round everything drawn, the classic pixel-art edge."""
    w, h = im.size
    src = im.load()
    out = im.copy()
    px = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and src[nx, ny][3] and src[nx, ny][:3] != colour:
                    px[x, y] = colour + (255,)
                    break
    return out


def pad(im, n=1):
    w, h = im.size
    out = Image.new('RGBA', (w + 2 * n, h + 2 * n), (0, 0, 0, 0))
    out.paste(im, (n, n))
    return out


def wheel(d, cx, cy, r):
    d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=C['g_dk'])
    d.ellipse((cx - r + 2, cy - r + 2, cx + r - 2, cy + r - 2), fill=C['g'])
    d.point((cx, cy), fill=C['g_hi'])


def excavator():
    im, d = sprite(44, 30)
    # tracks
    d.rounded_rectangle((2, 22, 30, 29), 3, fill=C['g_dk'])
    for x in range(5, 29, 5):
        d.ellipse((x - 2, 23, x + 2, 27), fill=C['g'])
    d.line((4, 22, 28, 22), fill=C['g_lo'])
    # body and counterweight
    d.rectangle((4, 15, 26, 21), fill=C['y'])
    d.rectangle((4, 15, 26, 16), fill=C['y_hi'])
    d.rectangle((2, 17, 6, 21), fill=C['y_lo'])
    # cab
    d.rectangle((16, 7, 26, 15), fill=C['y'])
    d.rectangle((18, 9, 25, 13), fill=C['glass'])
    d.line((18, 9, 21, 9), fill=C['glass_hi'])
    d.rectangle((16, 7, 26, 7), fill=C['y_hi'])
    # boom, stick and bucket
    d.line((25, 15, 33, 4), fill=C['y_lo'], width=4)
    d.line((25, 14, 33, 3), fill=C['y'], width=2)
    d.line((33, 4, 39, 14), fill=C['y_lo'], width=3)
    d.line((33, 3, 38, 12), fill=C['y'], width=1)
    d.polygon([(36, 13), (43, 13), (42, 19), (37, 19)], fill=C['g'])
    d.line((37, 19, 42, 19), fill=C['g_hi'])
    d.line((29, 10, 34, 9), fill=C['g_hi'], width=1)   # hydraulic ram
    return outline(pad(im))


def crane():
    im, d = sprite(58, 70)
    # tower: a yellow lattice
    d.rectangle((14, 12, 21, 66), fill=C['y_lo'])
    d.rectangle((15, 12, 20, 66), fill=C['y'])
    for y in range(14, 66, 6):
        d.line((15, y, 20, y + 5), fill=C['y_lo'])
        d.line((20, y, 15, y + 5), fill=C['y_lo'])
    # base block
    d.rectangle((9, 64, 26, 69), fill=C['conc'])
    d.line((9, 64, 26, 64), fill=C['w_lo'])
    # jib and counter-jib
    d.rectangle((2, 8, 57, 12), fill=C['y_lo'])
    d.rectangle((2, 8, 57, 9), fill=C['y'])
    for x in range(4, 56, 5):
        d.line((x, 9, x + 4, 12), fill=C['y_lo'])
    d.rectangle((3, 12, 10, 18), fill=C['conc'])            # counterweight
    d.line((3, 12, 10, 12), fill=C['w_lo'])
    # tip of the tower and the ties
    d.polygon([(15, 8), (20, 8), (17, 1)], fill=C['y'])
    d.line((17, 1, 54, 8), fill=C['g_lo'])
    d.line((17, 1, 4, 8), fill=C['g_lo'])
    # cab
    d.rectangle((21, 12, 27, 18), fill=C['y'])
    d.rectangle((22, 13, 26, 16), fill=C['glass'])
    # trolley, cable and hook block
    d.rectangle((42, 12, 46, 14), fill=C['g'])
    d.line((44, 14, 44, 40), fill=C['g_lo'])
    d.rectangle((41, 40, 47, 45), fill=C['o'])
    d.line((41, 40, 47, 40), fill=C['o_hi'])
    d.arc((42, 45, 46, 50), 0, 270, fill=C['g_dk'])
    return outline(pad(im))


def dump_truck():
    im, d = sprite(46, 28)
    # chassis
    d.rectangle((3, 18, 44, 21), fill=C['g_dk'])
    # tipping bed
    d.polygon([(2, 8), (30, 8), (30, 18), (6, 18)], fill=C['o'])
    d.line((2, 8, 30, 8), fill=C['o_hi'])
    for x in (10, 18, 26):
        d.line((x, 9, x, 17), fill=C['o_lo'])
    d.polygon([(4, 7), (28, 7), (26, 4), (8, 5)], fill=C['wood_lo'])   # a load of dirt
    # cab
    d.rectangle((31, 6, 43, 18), fill=C['y'])
    d.rectangle((33, 8, 41, 12), fill=C['glass'])
    d.line((33, 8, 36, 8), fill=C['glass_hi'])
    d.rectangle((31, 6, 43, 6), fill=C['y_hi'])
    d.rectangle((42, 14, 44, 16), fill=C['w'])   # lamp
    wheel(d, 10, 22, 5)
    wheel(d, 21, 22, 5)
    wheel(d, 37, 22, 5)
    return outline(pad(im))


def cement_mixer():
    im, d = sprite(32, 26)
    d.rectangle((4, 18, 28, 20), fill=C['g_dk'])
    d.polygon([(6, 6), (20, 2), (25, 12), (14, 18)], fill=C['o'])     # drum
    d.line((6, 6, 20, 2), fill=C['o_hi'])
    for k in range(3):
        d.line((9 + 4 * k, 5 - k, 15 + 4 * k, 16 - k), fill=C['o_lo'])
    d.ellipse((19, 1, 26, 8), fill=C['g_lo'])
    d.ellipse((21, 3, 24, 6), fill=C['g_dk'])
    d.line((14, 18, 18, 18), fill=C['g'], width=2)
    d.line((24, 12, 29, 18), fill=C['g'], width=2)
    wheel(d, 7, 21, 4)
    wheel(d, 25, 21, 4)
    return outline(pad(im))


def wheelbarrow():
    im, d = sprite(26, 16)
    d.polygon([(2, 3), (16, 3), (13, 9), (5, 9)], fill=C['blue'])
    d.line((2, 3, 16, 3), fill=C['glass_hi'])
    d.line((5, 9, 13, 9), fill=C['blue_lo'])
    d.line((15, 6, 25, 4), fill=C['wood'], width=2)
    d.line((9, 9, 7, 13), fill=C['g_lo'])
    wheel(d, 5, 12, 3)
    return outline(pad(im))


def cone():
    im, d = sprite(14, 18)
    d.polygon([(7, 0), (11, 14), (3, 14)], fill=C['o'])
    d.polygon([(5, 6), (9, 6), (10, 9), (4, 9)], fill=C['w'])
    d.line((7, 1, 9, 13), fill=C['o_hi'])
    d.rectangle((0, 14, 13, 16), fill=C['o_lo'])
    return outline(pad(im))


def barrier():
    im, d = sprite(28, 18)
    d.rectangle((1, 2, 26, 8), fill=C['w'])
    for x in range(-6, 28, 6):
        d.polygon([(x, 8), (x + 3, 8), (x + 9, 2), (x + 6, 2)], fill=C['r'])
    d.rectangle((0, 1, 27, 9), outline=C['g_lo'])
    for x in (4, 22):
        d.rectangle((x, 10, x + 2, 15), fill=C['g'])
        d.rectangle((x - 2, 15, x + 4, 17), fill=C['g_dk'])
    return outline(pad(im))


def road_sign():
    im, d = sprite(22, 24)
    d.polygon([(10, 0), (20, 10), (10, 20), (0, 10)], fill=C['o'])
    d.polygon([(10, 2), (18, 10), (10, 18), (2, 10)], outline=C['ink'])
    d.rectangle((9, 5, 11, 12), fill=C['ink'])     # !
    d.rectangle((9, 14, 11, 15), fill=C['ink'])
    d.rectangle((9, 20, 11, 23), fill=C['g'])
    return outline(pad(im))


def hard_hat():
    im, d = sprite(16, 10)
    d.pieslice((2, 1, 14, 15), 180, 360, fill=C['y'])
    d.line((5, 3, 9, 2), fill=C['y_hi'])
    d.line((8, 1, 8, 7), fill=C['y_lo'])
    d.rectangle((0, 7, 15, 8), fill=C['y_lo'])
    return outline(pad(im))


def generator():
    im, d = sprite(24, 18)
    d.rectangle((1, 2, 22, 13), fill=C['y'])
    d.rectangle((1, 2, 22, 3), fill=C['y_hi'])
    d.rectangle((3, 5, 11, 11), fill=C['g_dk'])
    for y in (6, 8, 10):
        d.line((4, y, 10, y), fill=C['g'])
    d.rectangle((14, 5, 20, 9), fill=C['ink'])
    d.line((15, 8, 16, 6), fill=C['green']); d.line((16, 6, 18, 8), fill=C['green']); d.line((18, 8, 19, 6), fill=C['green'])
    d.rectangle((19, 11, 20, 12), fill=C['r'])
    wheel(d, 5, 15, 2)
    wheel(d, 18, 15, 2)
    return outline(pad(im))


def steel_beam():
    im, d = sprite(22, 12)
    d.rectangle((0, 0, 21, 2), fill=C['g_hi'])
    d.rectangle((8, 3, 13, 8), fill=C['g'])
    d.rectangle((0, 9, 21, 11), fill=C['g_lo'])
    d.line((0, 0, 21, 0), fill=C['w_lo'])
    return outline(pad(im))


def toilet():
    im, d = sprite(16, 30)
    d.rectangle((1, 3, 14, 29), fill=C['blue'])
    d.rectangle((1, 1, 14, 3), fill=C['blue_lo'])
    d.rectangle((3, 6, 12, 27), outline=C['blue_lo'])
    d.rectangle((5, 8, 10, 10), fill=C['glass'])
    d.rectangle((10, 16, 11, 18), fill=C['w'])
    return outline(pad(im))


SPRITES = {
    'excavator': excavator, 'crane': crane, 'dump_truck': dump_truck, 'cement_mixer': cement_mixer,
    'wheelbarrow': wheelbarrow, 'cone': cone, 'barrier': barrier, 'road_sign': road_sign,
    'hard_hat': hard_hat, 'generator': generator, 'steel_beam': steel_beam, 'site_toilet': toilet,
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in SPRITES.items():
        fn().save(os.path.join(OUT, name + '.png'))
    print('drew', len(SPRITES), 'sprites in', os.path.normpath(OUT))

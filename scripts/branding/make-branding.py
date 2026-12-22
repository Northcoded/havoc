#!/usr/bin/env python3
"""Builds Havoc's brand artwork as plain SVG: logo, banner, Northcoded marks.

Text is converted to outlines (Inter, DejaVu Sans Mono) so it renders the same on GitHub everywhere.
Run from the repository root:  python3 scripts/branding/make-branding.py
"""
import random, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen

OUT = 'docs/assets/branding'
FONTS = {
  'black': '/usr/share/fonts/opentype/inter/Inter-Black.otf',
  'xbold': '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf',
  'medium': '/usr/share/fonts/opentype/inter/Inter-Medium.otf',
  'mono': '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf',
}
# Havoc's own palette (public/index.html), plus Northcoded's publisher colours
BG, INK, MUTED, LIME = '#151716', '#eae9df', '#9a9e95', '#d9ee9d'
EVERGREEN, MINT, IVORY = '#07372F', '#73F2BD', '#FFF5E4'
PHOTO = ['#e0743c', '#c0452a', '#f2c96b', '#7aa6c9', '#5d7f99', '#d9ee9d', '#eae9df']
_fonts = {}

def text(s, font, size, x, y, fill, spacing=0.0, anchor='start'):
    """Outline a line of text; y is the baseline. Returns (svg, width)."""
    f = _fonts.setdefault(font, TTFont(FONTS[font]))
    gs, cmap, upm = f.getGlyphSet(), f.getBestCmap(), f['head'].unitsPerEm
    k = size / upm
    width = sum(gs[cmap.get(ord(c), cmap[ord(' ')])].width for c in s) * k + spacing * size * (len(s) - 1)
    pen_x = x - (width if anchor == 'end' else width / 2 if anchor == 'middle' else 0)
    parts = []
    for c in s:
        g = gs[cmap.get(ord(c), cmap[ord(' ')])]
        p = SVGPathPen(gs)
        g.draw(TransformPen(p, (k, 0, 0, -k, pen_x, y)))
        if p.getCommands(): parts.append(p.getCommands())
        pen_x += g.width * k + spacing * size
    return f'<path fill="{fill}" d="{" ".join(parts)}"/>', width

GLYPHS = {
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
}

def cells(word, x0, y0, c):
    """Cell positions of a word in Havoc's 5x7 pixel letters."""
    out = []
    for n, ch in enumerate(word):
        for r, row in enumerate(GLYPHS[ch]):
            for col, bit in enumerate(row):
                if bit == '1': out.append((n, x0 + (n * 6 + col) * c, y0 + r * c))
    return out

def crumbling_word(word, x0, y0, c, floor, rnd, letter_from):
    """The word in cells; letters from `letter_from` on come apart and fall into a pile on `floor`."""
    svg, falling = [], []
    for n, x, y in cells(word, x0, y0, c):
        # the right-hand letters lose cells, more of them further right and lower down
        row, col = (y - y0) // c, (x - x0) // c - n * 6
        lose = n >= letter_from and ((row == 5 and col == 4) or (row == 6 and col == 3))   # the last letter's corner comes away; it still reads
        if lose: falling.append((x, y)); continue
        svg.append(f'<rect x="{x}" y="{y}" width="{c}" height="{c}" fill="{INK}"/>')
    # cells on their way down: tumbling, taking the colours of the picture they came from
    for x, y in falling:
        drop = rnd.uniform(0.25, 1.0) * (floor - y - c * 2)
        dx = rnd.uniform(-0.3, 1.2) * c
        a = rnd.uniform(-35, 35)
        s = c * rnd.choice([1, 1, 0.75, 0.5])
        col = rnd.choice([INK, INK] + PHOTO)
        svg.append(f'<rect x="{x + dx:.1f}" y="{y + drop:.1f}" width="{s:.1f}" height="{s:.1f}" fill="{col}" transform="rotate({a:.0f} {x + dx + s / 2:.1f} {y + drop + s / 2:.1f})"/>')
    return svg, falling

def pile(cx, floor, c, rnd, n=34, spread=7):
    """A heap of fallen cells and crumbs, settled on the floor."""
    out = []
    heights = {}
    for _ in range(n):
        col = int(rnd.gauss(0, spread / 2.2))
        if abs(col) > spread: continue
        h = heights.get(col, 0)
        if h > max(0, spread - abs(col)) // 3: continue
        heights[col] = h + 1
        s = c * rnd.choice([1, 0.5, 0.5])
        x, y = cx + col * c * 0.55, floor - (h + 1) * s
        out.append(f'<rect x="{x:.1f}" y="{y:.1f}" width="{s:.1f}" height="{s:.1f}" fill="{rnd.choice(PHOTO + [INK])}"/>')
    return out

def embers(x, y, c, rnd, n=9):
    """A little of Havoc's creeping fire along an edge."""
    out = []
    for k in range(n):
        s = c * rnd.choice([0.5, 0.35, 0.25])
        out.append(f'<rect x="{x + rnd.uniform(-.3, .9) * c:.1f}" y="{y - rnd.uniform(0, 1.6) * c:.1f}" width="{s:.1f}" height="{s:.1f}" fill="{rnd.choice(["#ffd36b", "#ff9a3d", "#ff6a2a"])}"/>')
    return out

def grid(w, h, c, opacity=0.045):
    lines = [f'M{x} 0V{h}' for x in range(0, w + 1, c)] + [f'M0 {y}H{w}' for y in range(0, h + 1, c)]
    return f'<path d="{"".join(lines)}" stroke="{INK}" stroke-width="1" opacity="{opacity}"/>'

def north(x, y, s, fill):
    """Northcoded's mark: a north-pointing arrowhead built from cells."""
    rows = ['00100', '01110', '11111', '11011', '10001']
    return ''.join(f'<rect x="{x + c * s}" y="{y + r * s}" width="{s}" height="{s}" fill="{fill}"/>' for r, row in enumerate(rows) for c, b in enumerate(row) if b == '1')

def write(name, w, h, body, title):
    with open(os.path.join(OUT, name), 'w') as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" aria-label="{title}"><title>{title}</title>{body}</svg>\n')

def banner():
    rnd = random.Random(7)
    W, H, c = 1600, 500, 22
    floor = 430
    body = [f'<rect width="{W}" height="{H}" fill="{BG}"/>', grid(W, H, c)]
    x0, y0 = 110, 118
    word, falling = crumbling_word('HAVOC', x0, y0, c, floor, rnd, letter_from=4)
    body += word
    body += pile(x0 + 27.5 * c, floor, c, rnd, n=30, spread=8)
    body += embers(x0 + 28.2 * c, y0 + 0.6 * c, c, rnd)
    body.append(f'<rect x="0" y="{floor}" width="{W}" height="2" fill="{INK}" opacity=".12"/>')
    tx = 880
    body.append(text('A PHYSICAL WEBPAGE LABORATORY', 'mono', 17, tx, 168, LIME, spacing=0.12)[0])
    body.append(text('Make a mess.', 'black', 78, tx, 258, INK, spacing=-0.03)[0])
    body.append(text('Letters fall, glass breaks, water pools.', 'medium', 25, tx, 312, MUTED)[0])
    body.append(text('Press Escape and the page comes back.', 'medium', 25, tx, 346, MUTED)[0])
    body.append(north(W - 250, H - 44, 4, MINT))
    body.append(text('by Northcoded', 'mono', 15, W - 222, H - 27, MINT, spacing=0.06)[0])
    write('banner.svg', W, H, ''.join(body), 'Havoc: a physical webpage laboratory. Make a mess, then press Escape.')

def logo():
    rnd = random.Random(3)
    S, c = 512, 44
    body = [f'<rect width="{S}" height="{S}" rx="104" fill="{BG}"/>']
    x0, y0 = (S - 5 * c) // 2, 70
    for r, row in enumerate(GLYPHS['H']):
        for col, b in enumerate(row):
            if b != '1': continue
            x, y = x0 + col * c, y0 + r * c
            if col == 4 and r >= 4:   # the bottom of the right leg has come away
                dy = (r - 3) * c * 0.38 + rnd.uniform(0, 8)
                body.append(f'<rect x="{x + 10}" y="{y + dy:.0f}" width="{c}" height="{c}" fill="{[LIME, "#e0743c", INK][r - 4]}" transform="rotate({rnd.uniform(-25, 25):.0f} {x + 10 + c / 2} {y + dy + c / 2:.0f})"/>')
            else:
                body.append(f'<rect x="{x}" y="{y}" width="{c}" height="{c}" fill="{INK}"/>')
    for k, (dx, s, col) in enumerate([(0, 22, '#e0743c'), (24, 22, LIME), (12, 22, INK), (48, 14, '#7aa6c9'), (-16, 14, '#f2c96b')]):
        body.append(f'<rect x="{x0 + 4 * c + dx}" y="{438 - s - (22 if k == 2 else 0)}" width="{s}" height="{s}" fill="{col}"/>')
    write('logo.svg', S, S, ''.join(body), 'Havoc logo: a pixel H coming apart')

def northcoded(name, ink):
    body = [north(0, 4, 8, MINT), text('northcoded', 'xbold', 38, 56, 40, ink, spacing=-0.02)[0]]
    w = 56 + text('northcoded', 'xbold', 38, 0, 0, ink, spacing=-0.02)[1] + 4
    write(name, int(w), 48, ''.join(body), 'Northcoded')

os.makedirs(OUT, exist_ok=True)
banner(); logo()
northcoded('northcoded.svg', IVORY)          # for dark backgrounds
northcoded('northcoded-dark.svg', EVERGREEN) # for light backgrounds
print('wrote', sorted(os.listdir(OUT)))

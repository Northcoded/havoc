/* The Well's lettering. Names and icons are drawn once into small pictures that the stone, the glass and the lens over the shaft
   then read as shapes: cut into the surface, lit, reflected in and cracked with it. Red holds the words, green the icon and
   anything in the tool's colour, blue whatever is switched off. The typeface's cut corners match the broken edges round it. */
import { FACE } from './well-font.mjs';

const NAME = 'Havoc Well';
export const ready = Promise.all(Object.entries(FACE).map(([w, d]) => new FontFace(NAME, Uint8Array.from(atob(d), c => c.charCodeAt(0)).buffer, { weight: w }).load().then(f => document.fonts.add(f)))).catch(() => {});
const TAU = Math.PI * 2, font = (w, px) => `${w} ${px}px "${NAME}", "Arial Narrow", system-ui, sans-serif`;
const RED = '#f00', GREEN = '#0f0', BLUE = '#00f';

function sheet(w, h, q) {
  const c = document.createElement('canvas'); c.width = Math.ceil(w * q); c.height = Math.ceil(h * q);
  const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter';
  g.setTransform(c.width / w, 0, 0, c.height / h, c.width / 2, c.height / 2); g.textBaseline = 'alphabetic'; return [c, g];
}
// icons are cut with the same tool as the letters: square ends, sharp corners
function icon(g, ic, x, y, size, turn, colour, weight = 2.2) {
  g.save(); g.translate(x, y); g.rotate(turn); g.scale(size / 24, size / 24); g.translate(-12, -12);
  g.lineWidth = weight; g.lineCap = 'butt'; g.lineJoin = 'miter'; g.miterLimit = 3; g.strokeStyle = g.fillStyle = colour;
  if (ic.f) { g.globalAlpha = .13; g.fill(new Path2D(ic.f)); g.globalAlpha = 1; }
  g.stroke(new Path2D(ic.s)); g.restore();
}
const width = (g, s, gap) => [...s].reduce((w, c) => w + g.measureText(c).width + gap, -gap);
// letters set apart by track (a share of their size), shrunk to fit max
function fit(g, s, weight, px, max, track, least = 0) {
  g.font = font(weight, px); const w = width(g, s, px * track);
  if (w > max) { px = Math.max(least, px * max / w); g.font = font(weight, px); } return px;
}
function line(g, s, y, weight, px, max, track, least, x = 0) {
  px = fit(g, s, weight, px, max, track, least); const gap = px * track; let at = x - width(g, s, gap) / 2;
  g.textAlign = 'left'; for (const c of s) { g.fillText(c, at, y); at += g.measureText(c).width + gap; }
}
// words bent round a circle: over the top they read clockwise, under it they turn to stay upright
function bent(g, s, r, a, px, track, under) {
  const gap = px * track; let at = -width(g, s, gap) / 2; g.textAlign = 'center';
  for (const c of s) { const k = g.measureText(c).width, b = (at + k / 2) / r; g.save(); g.rotate(under ? a - b : a + b); g.translate(r, 0); g.rotate(under ? -Math.PI / 2 : Math.PI / 2); g.fillText(c, 0, 0); g.restore(); at += k + gap; }
}

// one tool, for the glass of its tile
export function tileInk({ name, icon: ic }, w, h, F, max, q, x = 0) {
  const [c, g] = sheet(w, h, q); icon(g, ic, x * .5, -10 * F, 29 * F, 0, GREEN);
  g.fillStyle = RED; line(g, name.toUpperCase(), 20.5 * F, 700, 13.6 * F, max, .04, 6.6, x); return c;
}
// all six groups, carved round the ring
export function ringInk(groups, half, R0, R1, F, q) {
  const [c, g] = sheet(half * 2, half * 2, q), mid = (R0 + R1) / 2, th = R1 - R0;
  for (const { name, icon: ic, c: a } of groups) {
    const under = Math.sin(a) > .1, rt = under ? mid + th * .30 : mid - th * .30, ri = under ? mid - th * .17 : mid + th * .17, s = name.toUpperCase();
    g.fillStyle = RED; const px = fit(g, s, 700, 15.4 * F, rt * TAU / 6 * .78, .085); bent(g, s, rt, a, px, .085, under);
    icon(g, ic, Math.cos(a) * ri, Math.sin(a) * ri, 32 * F, a + (under ? -Math.PI / 2 : Math.PI / 2), GREEN, 2.1);
  }
  return c;
}
// what you point at, for the lens over the shaft, with the brush size as marks round its rim
export function hubInk({ name, icon: ic, desc, group, brush }, half, F, q) {
  const [c, g] = sheet(half * 2, half * 2, q); icon(g, ic, 0, -half * .50, 30 * F, 0, GREEN, 2.1);
  g.fillStyle = BLUE; line(g, group.toUpperCase(), -half * .185, 600, 9.8 * F, half * 1.1, .22);
  g.fillStyle = RED; line(g, name.toUpperCase(), half * .085, 700, 25 * F, half * 1.6, .03); line(g, desc || '', half * .285, 600, 12.8 * F, half * 1.64, .02);
  g.fillStyle = GREEN; line(g, 'SIZE ' + brush, half * .50, 700, 10.6 * F, half, .14);
  g.lineCap = 'butt'; g.lineWidth = half * .018;
  for (let k = 0; k < 48; k++) { const a = -Math.PI / 2 + k / 48 * TAU, r = half * (k % 3 ? .885 : .855); g.strokeStyle = k < brush * 3 ? GREEN : BLUE; g.beginPath(); g.moveTo(Math.cos(a) * r, Math.sin(a) * r); g.lineTo(Math.cos(a) * half * .925, Math.sin(a) * half * .925); g.stroke(); }
  return c;
}

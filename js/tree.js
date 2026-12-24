// Home: a willow at dusk. Every finished book is a leaf, every book in progress a bud.
// The picture is drawn in a fixed 390 x 752 space anchored to the bottom of the screen;
// other screen shapes simply see a little more sky or shore around it.
import { store } from './store.js';
import { h, sheet, hash } from './ui.js';
import { openBook, addBook } from './books.js';
import { openNote, hasUnseenNote } from './notes.js';
import { openSettings } from './settings.js';

const TREE_X = 178, HORIZON = 500, SHORE = 588, BOTTOM = 752;
const MOON = { x: 276, y: 196, r: 50 };
const n1 = n => Math.round(n * 10) / 10;
const lerp = (a, b, t) => a + (b - a) * t;

/** Repeatable random numbers, so the tree is the same tree every day. */
function dice(seed) {
  return () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/* ---------- shapes ---------- */

function curve([ax, ay, bx, by, cx, cy, dx, dy], steps = 26) {
  const pts = [];
  let len = 0;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, m = 1 - t;
    const x = m * m * m * ax + 3 * m * m * t * bx + 3 * m * t * t * cx + t * t * t * dx;
    const y = m * m * m * ay + 3 * m * m * t * by + 3 * m * t * t * cy + t * t * t * dy;
    if (i) len += Math.hypot(x - pts[i - 1].x, y - pts[i - 1].y);
    pts.push({ x, y, len });
  }
  return pts;
}
/** Point and direction at a distance along a curve. */
function along(pts, d) {
  let i = 1;
  while (i < pts.length - 1 && pts[i].len < d) i++;
  const a = pts[i - 1], b = pts[i], t = Math.min(1, (d - a.len) / (b.len - a.len));
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), angle: Math.atan2(b.y - a.y, b.x - a.x) };
}
const line = pts => 'M' + pts.map(p => n1(p.x) + ' ' + n1(p.y)).join('L');
/** A branch: a curve that narrows from one width to another. */
function limb(c, from, to) {
  const pts = curve(c, 18), left = [], right = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
    const d = Math.hypot(b.x - a.x, b.y - a.y), w = lerp(from, to, i / (pts.length - 1)) / 2;
    const nx = -(b.y - a.y) / d * w, ny = (b.x - a.x) / d * w;
    left.push({ x: p.x + nx, y: p.y + ny });
    right.unshift({ x: p.x - nx, y: p.y - ny });
  });
  return line([...left, ...right]) + 'Z';
}
/** One slim leaf as path text. */
function blade(x, y, angle, len, wide) {
  const c = Math.cos(angle), s = Math.sin(angle), mx = x + c * len * .42, my = y + s * len * .42;
  return `M${n1(x)} ${n1(y)}Q${n1(mx - s * wide)} ${n1(my + c * wide)} ${n1(x + c * len)} ${n1(y + s * len)}Q${n1(mx + s * wide)} ${n1(my - c * wide)} ${n1(x)} ${n1(y)}`;
}

/* ---------- the tree itself (never changes shape, only fills in) ---------- */

const LIMBS = [
  [[178, 418, 172, 350, 128, 300, 84, 262], 17, 1.4],
  [[178, 420, 182, 340, 160, 270, 138, 208], 17, 1.4],
  [[182, 418, 188, 340, 204, 270, 214, 204], 17, 1.4],
  [[183, 420, 196, 352, 238, 306, 282, 262], 16, 1.4],
  [[150, 326, 120, 304, 86, 304, 56, 300], 8, 1],
  [[214, 336, 244, 312, 278, 312, 310, 302], 8, 1],
  [[156, 260, 140, 232, 116, 216, 100, 212], 6, .8],
  [[203, 262, 220, 232, 242, 216, 260, 214], 6, .8],
  [[178, 410, 174, 330, 180, 250, 176, 204], 12, .8],
];
/** A curtain of fronds that rise a touch, spill over and fall. */
function curtain(seed, count, { reach, lift, low, inner }) {
  const r = dice(seed), out = [];
  for (let i = 0; i < count; i++) {
    const u = (i + .5) / count * 2 - 1 + (r() - .5) * (1.6 / count), side = u < 0 ? -1 : 1, a = Math.abs(u);
    const tier = r(); // where on its limb this frond starts
    const x = TREE_X + u * reach * lerp(.45, .74, r());
    const y = 178 + lift + 88 * a * a + tier * 62;
    const fallX = TREE_X + u * reach + (r() - .5) * 10;
    const fall = lerp(inner, low, Math.min(1, a * 1.7)) + (r() - .5) * 74 - (a > .86 ? 26 : 0);
    const pts = curve([x, y, x + side * a * reach * .22, y - 26 - 10 * r(), fallX + side * 7, y + 40, fallX + (r() - .5) * 14, fall]);
    out.push({ pts, len: pts[pts.length - 1].len, rank: r(), seed: Math.floor(r() * 1e9), x: fallX });
  }
  return out;
}
const BACK = curtain(11, 40, { reach: 150, lift: -6, low: 520, inner: 440 });
const MID = curtain(29, 36, { reach: 160, lift: -2, low: 545, inner: 420 });
const FRONT = curtain(47, 42, { reach: 163, lift: 4, low: 550, inner: 392 });
const BANDS = 4;
const bandOf = f => Math.max(0, Math.min(BANDS - 1, Math.floor((f.x - 10) / (340 / BANDS))));

/** Every place a book can grow: spread out along the front fronds. */
const SLOTS = (() => {
  const all = [], r = dice(5);
  FRONT.forEach((f, i) => {
    for (let d = 34 + r() * 14; d < f.len - 4; d += 9) all.push({ frond: i, d, side: r() < .5 ? -1 : 1, order: r() });
  });
  const kept = [];
  for (const s of all.sort((a, b) => a.order - b.order)) {
    const p = along(FRONT[s.frond].pts, s.d);
    if (p.x < 18 || p.x > 352 || p.y < 186) continue;
    if (kept.every(k => Math.hypot(k.x - p.x, k.y - p.y) > 12.5)) kept.push({ ...s, ...p, side: p.x < 42 ? -1 : p.x > 330 ? 1 : s.side });
  }
  return kept;
})();

/* ---------- which book grows where ---------- */

// A book keeps its place for good. This small note of places can always be worked
// out again from the books, so it is kept apart from her real data.
const PLACES = 'willow.places';
let places = {};
try { places = JSON.parse(localStorage.getItem(PLACES)) || {}; } catch (e) { /* worked out again below */ }

function settle(books) {
  const next = {}, load = new Array(SLOTS.length).fill(0), spots = [];
  const take = (id, i) => { next[id] = i; load[i]++; spots.push(SLOTS[i]); };
  const fresh = [];
  for (const b of books) SLOTS[places[b.id]] ? take(b.id, places[b.id]) : fresh.push(b);
  for (const b of fresh) {
    // Of a few places picked by the book's id, the one with the most air around it.
    let best = -1, bestAir = -Infinity;
    for (let k = 0; k < 14; k++) {
      const i = hash(b.id + ':' + k) % SLOTS.length, s = SLOTS[i];
      let air = 60;
      for (const o of spots) air = Math.min(air, Math.hypot(o.x - s.x, o.y - s.y));
      air -= load[i] * 100;
      if (air > bestAir) { best = i; bestAir = air; }
    }
    if (load[best]) { // crowded: walk on to the emptiest place
      const min = Math.min(...load);
      while (load[best] > min) best = (best + 1) % SLOTS.length;
    }
    take(b.id, best);
  }
  if (fresh.length || Object.keys(places).length !== books.length) {
    places = next;
    try { localStorage.setItem(PLACES, JSON.stringify(places)); } catch (e) { /* places still hold until she closes the app */ }
  }
  return next;
}

/* ---------- drawing ---------- */

const path = (d, props) => h('path', { d, ...props });
const stops = list => list.map(([offset, color, o = 1]) => h('stop', { offset, 'stop-color': color, 'stop-opacity': o }));

/** Decorative foliage for a curtain, as two paths: stems and leaves. */
function foliage(fronds, full, { shown, gap, size, needs }) {
  let stems = '', shade = '', lit = '', young = '';
  fronds.forEach((f, i) => {
    if (f.rank > shown && !(needs && needs.has(i))) return;
    const r = dice(f.seed);
    stems += line(f.pts);
    // Leaves come in between the old ones as the tree fills out.
    for (let d = 16 + r() * 8, n = 0; d < f.len; d += 5.4, n++) {
      const pick = r(), wob = r(), big = r();
      if (pick > gap) {
        // places where a leaf has yet to come carry a small bud on a young tree
        if (pick > .93 - .05 * (1 - full) && full < .75) { const p = along(f.pts, d); young += blade(p.x, p.y, p.angle + (n % 2 ? .5 : -.5), 5.5, 2.4); }
        continue;
      }
      const p = along(f.pts, d), side = n % 2 ? 1 : -1, ease = Math.min(1, (f.len - d) / 60 + .5);
      const leaf = blade(p.x, p.y, p.angle + side * lerp(.32, .75, wob), size * lerp(.75, 1.25, big) * ease, size * .17);
      if (big > .5) lit += leaf; else shade += leaf;
    }
    const tip = f.pts[f.pts.length - 1];
    lit += blade(tip.x, tip.y, Math.PI / 2, size * .8, size * .15);
  });
  return { stems, shade, lit, young };
}

const TINTS = [['#d3e6a6', '#8fbb78'], ['#c0dc9c', '#7bac70'], ['#e6ecb4', '#a5c27a'], ['#b5d8a8', '#6fa57b']];
const BLUSH = ['#f8cfc0', '#e39a92'];

function bookLeaf(book, slot, scale, fresh) {
  const n = hash(book.id), loved = book.rating >= 5;
  const [light, dark] = loved ? BLUSH : TINTS[n % TINTS.length];
  // Lean out from the frond but always mostly downwards.
  const angle = (slot.angle * 180 / Math.PI) + slot.side * (30 + n % 17);
  const g = h('g', { class: 'tree-book' + (fresh ? ' tree-wait' : ''), 'data-id': book.id },
    path('M0 0C5 3 9 10 7 18 6 23 3 27 0 31 0 20 0 10 0 0Z', { fill: light }),
    path('M0 0C-5 3-9 10-7 18-6 23-3 27 0 31 0 20 0 10 0 0Z', { fill: dark }),
    path('M0-3L0 27M0 9L4 12.5M0 15L4 18.5M0 9L-4 12.5M0 15L-4 18.5', { stroke: '#f8f5dd', 'stroke-width': .9, 'stroke-opacity': .65, fill: 'none', 'stroke-linecap': 'round' }));
  return h('g', { transform: `translate(${n1(slot.x)} ${n1(slot.y)}) rotate(${n1(angle - 90)}) scale(${n1(scale * 10) / 10})` },
    h('ellipse', { cx: 0, cy: 15, rx: 17, ry: 23, fill: `url(#tree-aura${loved ? '-rose' : ''})` }), g);
}
function bookBud(slot, scale) {
  const angle = slot.angle * 180 / Math.PI - 90 + slot.side * 20;
  return h('g', { transform: `translate(${n1(slot.x)} ${n1(slot.y)}) rotate(${n1(angle)}) scale(${n1(scale * 10) / 10})` },
    h('circle', { cx: 0, cy: 10, r: 19, fill: 'url(#tree-aura-rose)' }),
    path('M0 0C6 5 6 13 0 22-6 13-6 5 0 0Z', { fill: '#f3c2b2' }),
    path('M0 0C2 7 2 14 0 22 6 13 6 5 0 0Z', { fill: '#fbe3d0' }),
    path('M0-3C-6 0-6 7-3 10-2 6-1 5 0 4 1 5 2 6 3 10 6 7 6 0 0-3Z', { fill: '#86b077' }));
}

function gradients() {
  const user = { gradientUnits: 'userSpaceOnUse' };
  const vertical = (id, y1, y2, list) => h('linearGradient', { id, ...user, x1: 0, x2: 0, y1, y2 }, stops(list));
  // Leaves are lit by the moon: bright beside it, falling away into dusk.
  const moonlit = (id, r, list) => h('radialGradient', { id, ...user, cx: MOON.x - 20, cy: MOON.y + 20, r }, stops(list));
  const glow = (id, color, o) => h('radialGradient', { id }, stops([[0, color, o], [.45, color, o * .4], [1, color, 0]]));
  return h('defs', {},
    vertical('tree-sky', 0, HORIZON, [[0, '#10262c'], [.38, '#1c4047'], [.66, '#3f6264'], [.84, '#8a8580'], [.95, '#cf9f8c'], [1, '#e8bd9c']]),
    vertical('tree-water', HORIZON, BOTTOM, [[0, '#d3a690'], [.09, '#977f79'], [.3, '#44605f'], [.62, '#1d4043'], [1, '#0f2529']]),
    vertical('tree-far', 440, HORIZON, [[0, '#4d6a69'], [1, '#7c7b74']]),
    vertical('tree-near', 462, HORIZON + 4, [[0, '#2c4f4e'], [1, '#3a5551']]),
    vertical('tree-bank', 566, 616, [[0, '#4e7152'], [.35, '#2c5045'], [1, '#132d2f']]),
    vertical('tree-path', HORIZON, 690, [[0, '#fff0cf', .85], [1, '#f6eed6', .12]]),
    h('linearGradient', { id: 'tree-bark', ...user, x1: 150, x2: 212, y1: 0, y2: 0 }, stops([[0, '#1f2e2c'], [.5, '#39433a'], [1, '#6a6852']])),
    moonlit('tree-l-back', 330, [[0, '#5b8a72'], [.5, '#325f54'], [1, '#1f4544']]),
    moonlit('tree-l-mid', 350, [[0, '#8db584'], [.45, '#4f8267'], [1, '#2a5a50']]),
    moonlit('tree-l-shade', 360, [[0, '#9cc088'], [.45, '#5f9470'], [1, '#38705c']]),
    moonlit('tree-l-lit', 370, [[0, '#e0e8b6'], [.4, '#a0c588'], [1, '#5a9170']]),
    h('radialGradient', { id: 'tree-halo' }, stops([[0, '#fbeecb', .6], [.27, '#fbeecb', .5], [.4, '#f3e2bd', .26], [.6, '#ecd9b6', .11], [.8, '#e6d3b4', .03], [1, '#e6d3b4', 0]])), glow('tree-aura', '#e9f2b8', .34), glow('tree-aura-rose', '#f6bfb0', .42),
    glow('tree-warm', '#f0b79c', .5),
    h('radialGradient', { id: 'tree-moon', cx: .42, cy: .38 }, stops([[0, '#fffaf0'], [.7, '#f8edcd'], [1, '#ecd9ae']])));
}

function scenery(box, leaves) {
  const r = dice(83), stars = [], ripples = [], glints = [], right = box.x + box.w;
  for (let i = 0; i < box.w / 7; i++) {
    const x = box.x + r() * box.w, y = box.y + Math.pow(r(), 1.3) * (400 - box.y), size = r();
    if (Math.hypot(x - MOON.x, y - MOON.y) < 74) continue;
    stars.push(h('circle', { cx: n1(x), cy: n1(y), r: n1(.5 + size * size * 1.2), fill: '#fbf3dc', opacity: n1(lerp(.85, .2, (y - box.y) / (430 - box.y))) }));
  }
  const sparkle = (x, y, s) => path(`M${x} ${y - s}Q${x} ${y} ${x + s} ${y}Q${x} ${y} ${x} ${y + s}Q${x} ${y} ${x - s} ${y}Q${x} ${y} ${x} ${y - s}Z`, { fill: '#fdf6e0' });
  for (let i = 0; i < 46; i++) {
    const t = Math.pow(i / 46, 1.5), y = HORIZON + 5 + t * 240, w = lerp(16, 80, t) * lerp(.5, 1.2, r()), x = box.x + r() * box.w;
    ripples.push(`M${n1(x - w)} ${n1(y)}q${n1(w / 2)} ${n1(1 + t * 2)} ${n1(w)} 0t${n1(w)} 0`);
  }
  for (let i = 0; i < 26; i++) {
    const t = i / 26, y = HORIZON + 3 + t * 176, w = lerp(24, 15, t) * lerp(.35, 1.15, r()), x = MOON.x + (r() - .5) * lerp(12, 34, t);
    glints.push(`M${n1(x - w)} ${n1(y)}Q${n1(x)} ${n1(y - 1.7)} ${n1(x + w)} ${n1(y)}Q${n1(x)} ${n1(y + 1.7 + t)} ${n1(x - w)} ${n1(y)}Z`);
  }
  const hill = (base, bumps, seed) => {
    const k = dice(seed);
    let d = `M${n1(box.x - 20)} ${HORIZON + 2}L${n1(box.x - 20)} ${base}`;
    const step = (box.w + 40) / bumps;
    for (let i = 0; i < bumps; i++) d += `q${n1(step / 2)} ${n1(-10 - k() * 22)} ${n1(step)} ${n1((k() - .5) * 10)}`;
    return d + `L${n1(right + 40)} ${HORIZON + 2}Z`;
  };
  const pad = (x, y, w, turn = 0) => h('g', { transform: `translate(${x} ${y}) scale(${w} ${n1(w * 3.6) / 10})` },
    path('M0 0L.9-.45A1 1 0 1 0 1 .1Z', { fill: '#2f6351', transform: `rotate(${turn})` }),
    path('M-.85-.4A.95.95 0 0 1 .5-.82', { fill: 'none', stroke: '#8fb98a', 'stroke-width': .09, 'stroke-opacity': .6 }));
  const petal = (a, len, fill) => path(blade(0, 0, a * Math.PI / 180, len, len * .36), { fill });
  const lily = (x, y, s) => h('g', { transform: `translate(${x} ${y}) scale(${s})` },
    [-168, -146, -12, -34].map(a => petal(a, 13, '#d98f8b')), [-122, -58, -90].map(a => petal(a, 14, '#efb3a8')),
    [-140, -40].map(a => petal(a, 11, '#f7cdbf')), petal(-106, 10, '#fbe2d4'), petal(-74, 10, '#fbe2d4'), h('circle', { cx: 0, cy: -2.5, r: 2, fill: '#f6e2a4' }));
  const reeds = (x, y, seed, count, flip) => {
    const k = dice(seed);
    let blades = '', stalks = '', heads = '';
    for (let i = 0; i < count; i++) {
      const bx = x + (k() - .5) * 56, len = 44 + k() * 74, lean = (k() - .3) * 26 * flip;
      blades += `M${n1(bx - 2)} ${y}Q${n1(bx)} ${n1(y - len * .6)} ${n1(bx + lean)} ${n1(y - len)}Q${n1(bx + 4)} ${n1(y - len * .5)} ${n1(bx + 2.5)} ${y}Z`;
      if (i % 4 === 0) {
        const tx = bx + lean * .3, ty = y - len - 16;
        stalks += `M${n1(bx)} ${y}Q${n1(bx)} ${n1(ty + 40)} ${n1(tx)} ${n1(ty)}`;
        heads += `M${n1(tx)} ${n1(ty + 2)}L${n1(tx - lean * .03)} ${n1(ty + 19)}`;
      }
    }
    return h('g', {}, path(blades, { fill: '#0f2a2b' }), path(stalks, { stroke: '#0f2a2b', 'stroke-width': 1.5, fill: 'none' }), path(heads, { stroke: '#3a332b', 'stroke-width': 5, 'stroke-linecap': 'round' }));
  };
  const book = (x, y, w, tall, color, turn = 0) => h('g', { transform: `translate(${x} ${y}) rotate(${turn})` },
    h('rect', { x: 0, y: -tall, width: w, height: tall, rx: 1.2, fill: color }),
    h('rect', { x: w - 3, y: -tall + 1.3, width: 3.2, height: tall - 2.6, fill: '#efe3c4' }),
    h('rect', { x: 4, y: -tall, width: 1.5, height: tall, fill: '#f6eed6', opacity: .5 }));

  const trunk = 'M144 592C160 582 166 566 167 540 169 500 160 470 167 436 169 422 170 414 171 400L192 400C191 418 193 430 196 446 201 474 192 502 194 538 195 564 202 580 222 592 204 589 196 592 186 594 172 596 158 591 144 592Z';
  const wood = () => [LIMBS.map(([c, a, b]) => path(limb(c, a, b), { fill: 'url(#tree-bark)' })), path(trunk, { fill: 'url(#tree-bark)' })];

  return [
    h('rect', { x: box.x, y: box.y, width: box.w, height: HORIZON - box.y + 1, fill: 'url(#tree-sky)' }),
    stars, sparkle(58, 172, 4.5), sparkle(214, 118, 3.5), sparkle(352, 268, 3.5), sparkle(22, 266, 3),
    h('ellipse', { cx: 250, cy: HORIZON, rx: 330, ry: 74, fill: 'url(#tree-warm)' }),
    h('circle', { cx: MOON.x, cy: MOON.y, r: 200, fill: 'url(#tree-halo)' }),
    h('circle', { cx: MOON.x, cy: MOON.y, r: MOON.r, fill: 'url(#tree-moon)' }),
    h('g', { fill: '#dcc79d', opacity: .32 }, h('circle', { cx: MOON.x - 15, cy: MOON.y - 9, r: 10 }), h('circle', { cx: MOON.x + 9, cy: MOON.y - 20, r: 6 }), h('ellipse', { cx: MOON.x + 14, cy: MOON.y + 12, rx: 13, ry: 10 }), h('circle', { cx: MOON.x - 13, cy: MOON.y + 20, r: 5 })),
    path(`M${box.x} 396q60-9 130 0t140-2 150 4v5q-90 3-170-1t-250 2ZM${box.x + 90} 426q70-7 150 0t190-1v4q-110 4-200 1t-140 0Z`, { fill: '#e9b9a4', opacity: .16 }),
    path(hill(478, 5, 3), { fill: 'url(#tree-far)' }), path(hill(491, 9, 8), { fill: 'url(#tree-near)' }),
    h('rect', { x: box.x, y: HORIZON, width: box.w, height: BOTTOM - HORIZON, fill: 'url(#tree-water)' }),
    // the reflection: the same tree, upside down and hazy
    h('g', { transform: `translate(0 ${SHORE + SHORE * .43}) scale(1 -.43)`, opacity: .3 },
      path(trunk, { fill: '#12292b' }), LIMBS.map(([c, a, b]) => path(limb(c, a, b), { fill: '#12292b' })),
      leaves.map(l => [path(l.stems, { stroke: '#234f48', 'stroke-width': 1.5, fill: 'none' }), path(l.shade + l.lit, { fill: '#2f6656' })])),
    path(ripples.join(''), { stroke: '#e9d3bb', 'stroke-opacity': .17, 'stroke-width': 1.1, fill: 'none', 'stroke-linecap': 'round' }),
    path(glints.join(''), { fill: 'url(#tree-path)' }),
    // the little bank the willow stands on
    path('M18 600C44 582 104 580 142 576 176 572 226 573 262 580 300 586 330 590 344 599 318 610 262 613 190 613 112 613 44 612 18 600Z', { fill: 'url(#tree-bank)' }),
    path('M20 602Q100 616 190 615T342 601', { fill: 'none', stroke: '#e5cdb0', 'stroke-opacity': .35, 'stroke-width': 1.2 }),
    (() => { const k = dice(17); let d = ''; for (let i = 0; i < 90; i++) { const x = 34 + k() * 296, y = 583 + Math.abs(x - 185) * .06 + k() * 14, l = 5 + k() * 8; d += `M${n1(x)} ${n1(y)}q${n1((k() - .5) * 3)} ${n1(-l * .6)} ${n1((k() - .5) * 7)} ${n1(-l)}`; } return path(d, { stroke: '#86a873', 'stroke-opacity': .55, 'stroke-width': 1.1, fill: 'none', 'stroke-linecap': 'round' }); })(),
    leaves.slice(0, 1).map(l => [path(l.stems, { stroke: '#2a544c', 'stroke-width': 1, fill: 'none' }), path(l.shade + l.lit, { fill: 'url(#tree-l-back)' })]),
    wood(),
    path('M191 404C190 424 197 440 197 460 197 490 191 510 193 540 194 562 202 580 216 590', { fill: 'none', stroke: '#e9d9ae', 'stroke-opacity': .5, 'stroke-width': 1.6, 'stroke-linecap': 'round' }),
    path('M176 412C172 444 180 470 176 500S180 560 170 582M184 424C182 452 190 474 185 506S190 560 192 578M170 478q5 8 3 20M181 520q4 6 1 14', { fill: 'none', stroke: '#141f1e', 'stroke-opacity': .5, 'stroke-width': 1.3, 'stroke-linecap': 'round' }),
    // someone left a few books here
    book(222, 593, 30, 6, '#a9645f'), book(225, 587, 26, 5, '#d9b36c', 0), book(221, 582, 27, 6, '#517f78', 0),
    pad(66, 646, 21), pad(98, 658, 15, 40), pad(40, 664, 14, 80), pad(352, 676, 17, 200), lily(64, 645, .95), lily(350, 674, .62),
    reeds(box.x + 10, BOTTOM + 6, 4, 13, 1), reeds(right - 12, BOTTOM + 6, 9, 13, -1),
  ];
}

/** A separate layer the phone can sway on its own, without redrawing anything. */
function layer(cls, [x, y, w, hh], kids, box, delay) {
  return h('svg', {
    class: cls, viewBox: `${x} ${y} ${w} ${hh}`, 'aria-hidden': 'true',
    style: `left:${(x - box.x) * box.s}px;top:${(y - box.y) * box.s}px;width:${w * box.s}px;height:${hh * box.s}px;animation-delay:${delay}s`,
  }, kids);
}

/* ---------- words ---------- */

function words(leaves, buds) {
  if (leaves === 1) return 'Your first leaf has opened';
  if (leaves) return `${leaves} leaves so far`;
  if (buds) return buds === 1 ? 'One bud, nearly ready' : `${buds} buds, nearly ready`;
  return 'Waiting for its first leaf';
}

function openList() {
  const all = store.get().books;
  const done = all.filter(b => b.status === 'finished').sort((a, b) => String(b.finishedOn || '').localeCompare(String(a.finishedOn || '')));
  const now = all.filter(b => b.status === 'reading');
  let s;
  const row = b => h('li', {}, h('button', { class: 'tree-row', onclick: () => { s.close(); openBook(b.id); } },
    h('svg', { viewBox: '-10 -3 20 36', 'aria-hidden': 'true' }, b.status === 'reading'
      ? path('M0 2C7 8 7 18 0 29-7 18-7 8 0 2Z', { fill: '#f3c2b2' })
      : path('M0 0C9 5 10 18 0 31-10 18-9 5 0 0Z', { fill: b.rating >= 5 ? BLUSH[1] : TINTS[hash(b.id) % TINTS.length][1] })),
    h('span', {}, b.title || 'Untitled', b.author ? h('small', {}, b.author) : null)));
  s = sheet({ title: 'On your willow', body: [
    now.length ? [h('h3', { class: 'tree-kind' }, 'Still in bud'), h('ul', { class: 'tree-list' }, now.map(row))] : [],
    done.length ? [h('h3', { class: 'tree-kind' }, 'Leaves'), done.some(b => b.rating >= 5) ? h('p', { class: 'dim tree-tip' }, 'Five star books blush.') : null, h('ul', { class: 'tree-list' }, done.map(row))] : [],
  ].flat().filter(Boolean) });
}

/* ---------- the view ---------- */

const doneIds = () => new Set(store.get().books.filter(b => b.status === 'finished').map(b => b.id));
let greeted = doneIds(); // finished books whose leaf has already opened on screen

export function mount(el) {
  let box, spots = [], drawnFor = '', timer = 0;
  const art = h('div', { class: 'tree-art' });
  const line1 = h('div', { class: 'tree-count' });
  const flyHint = h('span', { class: 'tree-hint' });
  const fly = h('button', { class: 'tree-fly', onclick: () => { openNote(); note(); } }, h('i', {}), flyHint);
  const scene = h('div', { class: 'tree-scene' }, art,
    h('header', { class: 'tree-top' },
      h('div', {}, h('h1', {}, 'Willow'), line1),
      h('button', { class: 'tree-set', 'aria-label': 'Settings', onclick: () => openSettings() },
        h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, path('M4 7h9M19 7h1M4 17h1M11 17h9'), h('circle', { cx: 16, cy: 7, r: 2.7 }), h('circle', { cx: 8, cy: 17, r: 2.7 })))),
    fly,
    h('button', { class: 'btn tree-add', onclick: () => addBook() }, 'Add a book'));
  el.append(scene);

  function note() {
    const fresh = hasUnseenNote();
    fly.classList.toggle('tree-bright', !!fresh);
    flyHint.textContent = fresh ? 'a note for you' : 'today\u2019s note';
    fly.setAttribute('aria-label', fresh ? 'A firefly with a new note for you' : 'A firefly with today\u2019s note');
  }

  function measure() {
    const w = scene.clientWidth, hh = scene.clientHeight;
    if (!w || !hh) return false;
    const s = Math.min(w / 390, hh / 700);
    box = { s, w: w / s, h: hh / s, x: 195 - w / s / 2, y: BOTTOM - hh / s };
    fly.style.left = (300 - box.x) * s + 'px';
    fly.style.top = (628 - box.y) * s + 'px';
    return true;
  }

  function draw(force) {
    const books = store.get().books.filter(b => b.status === 'finished' || b.status === 'reading');
    const key = books.map(b => b.id + b.status + (b.rating >= 5)).join();
    if (!force && key === drawnFor) return;
    if (!box && !measure()) return;
    drawnFor = key;
    const done = books.filter(b => b.status === 'finished'), buds = books.length - done.length;
    const where = settle(books);
    const full = 1 - Math.exp(-done.length / 26);
    const scale = lerp(1.08, .6, Math.min(1, Math.max(0, done.length - 14) / 170));
    const needs = new Set(books.map(b => SLOTS[where[b.id]].frond));

    const back = foliage(BACK, full, { shown: lerp(.45, 1, full), gap: lerp(.2, .95, full), size: lerp(7.5, 13, full) });
    const mid = foliage(MID, full, { shown: lerp(.5, 1, full), gap: lerp(.2, .9, full), size: lerp(8, 13, full) });
    const front = Array.from({ length: BANDS }, (_, b) => {
      const mine = FRONT.map((f, i) => ({ f, i })).filter(o => bandOf(o.f) === b);
      return foliage(mine.map(o => o.f), full, { shown: lerp(.6, 1, full), gap: lerp(.2, .72, full), size: lerp(8.5, 12.5, full), needs: new Set(mine.map((o, k) => needs.has(o.i) ? k : -1)) });
    });

    const grow = Array.from({ length: BANDS }, () => []);
    spots = [];
    const used = {};
    for (const b of books) {
      const i = where[b.id], again = used[i] = (used[i] || 0) + 1, s = { ...SLOTS[i] };
      if (again > 1) { s.side = again % 2 ? s.side : -s.side; s.y += (again - 1) * 7; } // more books than places
      const lean = s.angle + s.side * .55;
      spots.push({ id: b.id, x: s.x + Math.cos(lean) * 15 * scale, y: s.y + Math.sin(lean) * 15 * scale });
      grow[bandOf(FRONT[s.frond])].push(b.status === 'reading' ? bookBud(s, Math.max(.85, scale * 1.15)) : bookLeaf(b, s, scale, !greeted.has(b.id)));
    }

    const green = (l, stem, fillA, fillB) => [path(l.stems, { stroke: stem, 'stroke-width': 1.1, fill: 'none' }), path(l.shade, { fill: `url(#${fillA})` }), path(l.lit, { fill: `url(#${fillB})` }), path(l.young, { fill: '#e7d5a4', opacity: .85 })];
    const flies = [[62, 528], [120, 610], [246, 560], [352, 548], [30, 424], [276, 640]];
    art.replaceChildren(
      h('svg', { class: 'tree-back', viewBox: `${box.x} ${box.y} ${box.w} ${box.h}`, 'aria-hidden': 'true' }, gradients(), scenery(box, [back, mid, ...front])),
      h('div', { class: 'tree-koi', style: `left:${(176 - box.x) * box.s}px;top:${(652 - box.y) * box.s}px`, 'aria-hidden': 'true' }, koi()),
      layer('tree-sway', [0, 140, 370, 470], green(mid, '#3b6b58', 'tree-l-mid', 'tree-l-mid'), box, -3),
      ...front.map((l, b) => layer('tree-sway tree-front', [Math.max(-10, -40 + b * 85), 140, 180, 480], [green(l, '#6b9a70', 'tree-l-shade', 'tree-l-lit'), grow[b]], box, -b * 1.9)));
    flies.forEach(([x, y], i) => art.append(h('i', { class: 'tree-spark', 'aria-hidden': 'true', style: `left:${(x - box.x) * box.s}px;top:${(y - box.y) * box.s}px;animation-delay:${-i * 2.3}s;animation-duration:${9 + i * 1.3}s` })));

    const text = words(done.length, buds);
    line1.replaceChildren(books.length ? h('button', { onclick: openList, 'aria-label': text + '. See them as a list' }, text, h('svg', { viewBox: '0 0 12 12', 'aria-hidden': 'true' }, path('M4 2.5L7.5 6 4 9.5'))) : h('p', {}, text));
    unfurl();
  }

  /** Open new leaves once any sheet has been put away, so she sees it happen. */
  function unfurl() {
    clearTimeout(timer);
    const fresh = [...art.querySelectorAll('.tree-wait')];
    if (!fresh.length) { greeted = doneIds(); return; }
    if (document.querySelector('.shade')) { timer = setTimeout(unfurl, 200); return; }
    timer = setTimeout(() => {
      greeted = doneIds();
      fresh.forEach((g, i) => {
        g.style.animationDelay = Math.min(i, 12) * .14 + 's';
        g.classList.replace('tree-wait', 'tree-open');
      });
    }, 350);
  }

  art.addEventListener('click', e => {
    const r = art.getBoundingClientRect(), x = (e.clientX - r.left) / box.s + box.x, y = (e.clientY - r.top) / box.s + box.y;
    let near = null, far = 30 / box.s; // a generous fingertip
    for (const s of spots) { const d = Math.hypot(s.x - x, s.y - y); if (d < far) { near = s; far = d; } }
    if (near) openBook(near.id);
  });

  measure(); note(); draw(true);
  const stop = store.subscribe(() => { draw(); note(); });
  const onResize = () => { const was = box && box.w + ':' + box.h + ':' + box.s; if (measure() && was !== box.w + ':' + box.h + ':' + box.s) draw(true); };
  const watch = new ResizeObserver(onResize);
  watch.observe(scene);
  document.addEventListener('visibilitychange', note); // a new day may bring a new note
  return () => { stop(); watch.disconnect(); clearTimeout(timer); document.removeEventListener('visibilitychange', note); };
}

/** Two fish, forever circling. */
function koi() {
  const fish = (turn, body, patch) => h('g', { transform: `rotate(${turn}) translate(0 -17)` },
    path('M17 0C12-6 0-6-9-1.5-13-4-18-7-22-6-19-3-19 1-22 5-17 5-13 3-9 1.5 0 6 12 6 17 0Z', { fill: body }),
    path('M4-4.5L0-10-4-4ZM4 4.5L0 10-4 4Z', { fill: body, opacity: .7 }),
    path('M9-3.5C5-5 1-3 2 0S8 4 10 2Z', { fill: patch }));
  return h('svg', { viewBox: '-34 -34 68 68' }, fish(0, '#f3ddc4', '#e39a86'), fish(180, '#e39a86', '#f7e8d2'));
}

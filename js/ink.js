// The pens, washes and papers Willow is drawn with. Seeded, so a drawing is the same every time.
// Nothing here knows about books or screens. How to use it is in CONTRACT.md.
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, atan2, floor, ceil, round, exp, PI } = Math;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
/** Colours. INK is the line everywhere; the rest are [r,g,b] for wash(). */
export const INK = '#1b120c';
export const C = {
  cream: [243, 231, 198], paper: [235, 222, 188], tan: [204, 182, 136], leaf: [120, 146, 88], willow: [84, 122, 88], moss: [44, 80, 66],
  teal: [52, 96, 98], dusk: [28, 60, 67], night: [18, 42, 49], rose: [196, 104, 104], blush: [232, 172, 156], wine: [116, 44, 52],
  brass: [200, 158, 82], gold: [240, 206, 128], plum: [112, 84, 124], bark: [92, 66, 44], slate: [92, 112, 122],
};

/** A seeded pencil case: r() 0..1, r.in(a,b), r.pm(a) clustered about zero, r.pick(list). */
export function dice(seed) {
  const r = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  r.in = (a, b) => a + (b - a) * r();
  r.pm = a => (r() - r()) * a;
  r.pick = a => a[floor(r() * a.length)];
  return r;
}

/* ---------- pigment noise ---------- */
const NS = 256;
let NF = null, NG = null;
function makeNoise() {
  const r = dice(77);
  NF = new Float32Array(NS * NS); NG = new Float32Array(NS * NS);
  let amp = 1, tot = 0;
  for (let p = 4; p <= 128; p *= 2) {
    const L = new Float32Array(p * p).map(() => r()), c = NS / p;
    for (let y = 0; y < NS; y++) {
      const gy = y / c, y0 = floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), a = y0 * p, b = (y0 + 1) % p * p;
      for (let x = 0; x < NS; x++) {
        const gx = x / c, x0 = floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx), x1 = (x0 + 1) % p;
        const t = L[a + x0] + (L[a + x1] - L[a + x0]) * sx, u = L[b + x0] + (L[b + x1] - L[b + x0]) * sx;
        NF[y * NS + x] += (t + (u - t) * sy) * amp;
      }
    }
    tot += amp; amp *= .55;
  }
  for (let i = 0; i < NF.length; i++) { NF[i] = clamp((NF[i] / tot - .5) * 1.9 + .5); NG[i] = r(); }
}
makeNoise();
/** Smooth cloudy noise, 0..1, repeating every 256. */
export function N(x, y) {
  x += 25600; y += 25600;
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi;
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = NF[y0 + x0], b = NF[y0 + x1], c = NF[y1 + x0], d = NF[y1 + x1];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
export const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** ramp([0,'#...'],[1,'#...']) returns t => [r,g,b]. */
export function ramp(...stops) {
  const out = [], s = stops.map(([t, c]) => [t, hex(c)]);
  for (let i = 0; i <= 255; i++) {
    const t = i / 255; let k = 1;
    while (k < s.length - 1 && s[k][0] < t) k++;
    out.push(mix(s[k - 1][1], s[k][1], clamp((t - s[k - 1][0]) / (s[k][0] - s[k - 1][0]))));
  }
  return t => out[clamp(t) * 255 | 0];
}
/** Willow greens from deep shade (0) to moonlit (1). */
export const LEAF = ramp([0, '#14302f'], [.2, '#214740'], [.4, '#3b6650'], [.58, '#648a5a'], [.76, '#9bb070'], [.9, '#cdd396'], [1, '#f2ecbd']);

/* ---------- the pen ---------- */
/** Smooth curve through points, sampled about every `step`. */
export function spline(P, step = 3) {
  const out = [], n = P.length, D = P[0].length;
  for (let i = 0; i < n - 1; i++) {
    const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(n - 1, i + 2)];
    const k = max(1, ceil(hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < k; j++) {
      const t = j / k, t2 = t * t, t3 = t2 * t, q = [];
      for (let m = 0; m < D; m++) q.push(.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t2 + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t3));
      out.push(q);
    }
  }
  out.push(P[n - 1].slice());
  return out;
}
/** Adds a line that swells and thins like a dip pen to the current path. */
export function pen(c, P, w, o = 0, from = .25, to = .1) {
  const n = P.length; if (n < 2) return;
  const L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = hypot(dx, dy) || 1, t = i / (n - 1);
    const swell = t < .5 ? lerp(from, 1, min(1, t * 3)) : lerp(to, 1, min(1, (1 - t) * 3));
    const h = w * .5 * swell * (.55 + .9 * N(P[i][0] * 5 + o * 9, P[i][1] * 5));
    L.push(P[i][0] - dy / l * h, P[i][1] + dx / l * h); R.push(P[i][0] + dy / l * h, P[i][1] - dx / l * h);
  }
  c.moveTo(L[0], L[1]);
  for (let i = 1; i < n; i++) c.lineTo(L[i * 2], L[i * 2 + 1]);
  for (let i = n - 1; i >= 0; i--) c.lineTo(R[i * 2], R[i * 2 + 1]);
  c.closePath();
}
/** One pen stroke. from and to are how full the line is at each end (0 to 1). */
export function ink(c, P, w = 1, col = INK, from, to) { c.fillStyle = col; c.beginPath(); pen(c, P.length > 2 ? spline(P, 2) : P, w, P[0][0], from, to); c.fill(); }
/** A long ruled line that wavers, thins and lifts off the paper now and then. */
export function line(c, r, a, b, w = 1, col = INK, waver = 1, gaps = .5) {
  const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = r() * 200;
  const at = d => { const k = (N(d * .9 + s, s * 3) - .5) * waver * 2.4; return [a[0] + u[0] * d - u[1] * k, a[1] + u[1] * d + u[0] * k]; };
  let d = 0; c.fillStyle = col; c.beginPath();
  while (d < l - 1) {
    let e = d + r.in(40, 150); if (l - e < 18) e = l;
    const P = []; for (let x = d; x < e; x += 3) P.push(at(x)); P.push(at(min(e, l))); pen(c, P, w * r.in(.75, 1.25), d, .55, .45);
    if (e >= l && !gaps) break; // with no gaps it would never end
    d = e + (r() < gaps ? r.in(.6, 2.6) : -r.in(1, 5));
  }
  c.fill();
}
/** A closed shape through points, with a slightly unsteady edge. Leaves the path ready to fill or clip. */
export function blob(c, P, wob = 0) {
  let a = 1e9, b = -1e9, e = 1e9, d = -1e9; for (const p of P) { a = min(a, p[0]); b = max(b, p[0]); e = min(e, p[1]); d = max(d, p[1]); }
  const all = spline([P[P.length - 1], ...P, P[0], P[1]], clamp((b - a + d - e) / 22, .35, 2.5)); let S = all;
  { const same = (u, v) => abs(u[0] - v[0]) < 1e-9 && abs(u[1] - v[1]) < 1e-9; let i = 0, j = all.length - 1; while (i < j && !same(all[i], P[0])) i++; while (j > i && !same(all[j], P[0])) j--; if (j > i) S = all.slice(i, j); }
  c.beginPath();
  S.forEach((p, i) => { const x = p[0] + (N(p[0] * 7, p[1] * 7) - .5) * wob, y = p[1] + (N(p[1] * 7 + 90, p[0] * 7) - .5) * wob; i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.closePath(); return S;
}
/** Straight sided shape through points: cut paper, book boards. */
export function poly(c, P) { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); }
/** Layered glazes: the same shape laid down a few times, never quite in register, pooling at the edge. */
export function wash(c, P, col, a = .5, n = 3, slip = 1.4, r = dice(P[0][0] * 31 + P[0][1] | 0)) {
  for (let i = 0; i < n; i++) {
    blob(c, P.map(p => [p[0] + (r() - .5) * slip * 2, p[1] + (r() - .5) * slip * 2]), slip * 2);
    c.fillStyle = rgb(col, a / n * 1.4); c.fill();
  }
  c.strokeStyle = rgb(mix(col, [12, 18, 20], .5), a * .5); c.lineWidth = .5; c.stroke();
}
/** Wash plus an ink outline: the ordinary way to draw a thing. */
export function shape(c, r, P, col, w = 1, a = 1) { wash(c, P, col, a, 2, w * .3, r); ink(c, [...P, P[0]], w, INK, .7, .7); }
/** Points round an ellipse. Give r and j so it is not a perfect one. */
export const ring = (x, y, rx, ry = rx, n = 9, rot = 0, r = null, j = 0) => Array.from({ length: n }, (_, i) => {
  const a = i / n * TAU, k = 1 + (r ? r.pm(j) : 0), X = cos(a) * rx * k, Y = sin(a) * ry * k;
  return [x + X * cos(rot) - Y * sin(rot), y + X * sin(rot) + Y * cos(rot)];
});
/** n short strokes scattered in a box, in the current fillStyle. ang in radians. */
export function hatch(c, r, x, y, w, h, n, ang, len, thick, inside = () => true) {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = x + r() * w, b = y + r() * h; if (!inside(a, b)) continue;
    const l = len * r.in(.5, 1.3), g = ang + r.pm(.25);
    pen(c, [[a, b], [a + cos(g) * l * .5 + r.pm(.6), b + sin(g) * l * .5 + r.pm(.6)], [a + cos(g) * l, b + sin(g) * l]], thick * r.in(.6, 1.4), i);
  }
  c.fill();
}
/** Soft uneven puddles of colour over a box. Clip first. */
export function blooms(c, r, x, y, w, h, cols, n = 20, a = .18) {
  for (let i = 0; i < n; i++) {
    const u = x + r() * w, v = y + r() * h, s = r.in(.4, 1.3), sx = clamp(w * .16, 8, 60) * s, sy = clamp(h * .2, 4, 34) * s;
    wash(c, ring(u, v, sx, sy, 7, r.pm(.4), r, .5), r.pick(cols), a, 2, 3, r);
  }
}
/** A willow stem with n leaves along the points P. size is the leaf length. */
export function sprig(c, r, P, n, size, { col = () => LEAF(r.in(.4, .75)), line: ln = INK } = {}) {
  const S = spline(P, 1.5); ink(c, S, max(.8, size * .1), ln, .9, .2);
  for (let i = 0; i < n; i++) {
    const k = clamp(floor((i + .6 + r.pm(.3)) / n * (S.length - 2)), 0, S.length - 2), p = S[k], d = S[k + 1];
    const a = atan2(d[1] - p[1], d[0] - p[0]) + (i % 2 ? 1 : -1) * r.in(.3, .85), l = size * r.in(.7, 1.25) * (1 - i / n * .4), w = l * r.in(.11, .16), b = r.pm(l * .16), u = [cos(a), sin(a)];
    const at = (t, s) => [p[0] + u[0] * l * t - u[1] * s, p[1] + u[1] * l * t + u[0] * s], T = at(1, b), A = at(.36, w + b * .5), B = at(.42, -w + b * .5);
    blob(c, [p, A, T, B], .3); c.fillStyle = rgb(col(i)); c.fill();
    if (l > 11) { ink(c, [at(.1, -.3), at(.45, -w * .55 + b * .5), at(.85, b * .8)], w * .8, rgb(mix(col(i), [246, 238, 196], .45), .6)); ink(c, [p, at(.45, b * .45), at(.86, b * .9)], .4, ln); }
    ink(c, [p, A, T], clamp(l * .055, .5, 1.2), ln, .8, .5); ink(c, [p, B, T], clamp(l * .035, .32, .8), ln, .8, .5);
  }
}
/** A cord or bar with dark edges, body colour and a lit side: keys, twigs, stems. */
export function tube(c, P, w, col, line = INK) {
  ink(c, P, w + max(1.3, w * .4), line, .9, .9); ink(c, P, w, rgb(col), .9, .9);
  ink(c, P.map(p => [p[0] - w * .16, p[1] - w * .18]), w * .3, rgb(mix(col, [255, 246, 214], .6), .85), .6, .4);
}

/* ---------- paper ---------- */
let GRAIN = null;
/** Paper tooth: specks and fibres laid only where there is paint. Call it last. */
export function grain(c, a = 1) {
  if (!GRAIN) {
    GRAIN = document.createElement('canvas'); GRAIN.width = GRAIN.height = 512;
    const g = GRAIN.getContext('2d'), im = g.createImageData(512, 512), D = im.data;
    for (let y = 0, k = 0; y < 512; y++) for (let x = 0; x < 512; x++, k += 4) {
      const h = N(x * .5, y * .5) * .66 + NG[((y >> 1 & 255) << 8) + (x >> 1 & 255)] * .24 + NG[((y & 255) << 8) + (x * 3 & 255)] * .1, v = h - (N(x * .5 - .8, y * .5 - .8) - .5) * .5 - .5;
      const t = v > 0 ? 255 : 0; D[k] = t; D[k + 1] = t ? 240 : 10; D[k + 2] = t ? 210 : 14; D[k + 3] = min(34, abs(v) * 78);
    }
    g.putImageData(im, 0, 0);
  }
  c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.globalAlpha = a;
  c.fillStyle = c.createPattern(GRAIN, 'repeat'); c.fillRect(0, 0, c.canvas.width, c.canvas.height); c.restore();
}
let TILE = null;
/** The storybook's own paper, 512 square and seamless: old rag, tea coloured in places. */
function paperTile() {
  if (TILE) return TILE;
  TILE = document.createElement('canvas'); TILE.width = TILE.height = 512;
  const c = TILE.getContext('2d'), im = c.createImageData(512, 512), D = im.data, B = C.paper;
  for (let y = 0, k = 0; y < 512; y++) for (let x = 0; x < 512; x++, k += 4) {
    const n = N(x * .5 + 9, y * .5 + 70), m = N(x + n * 40, y + 30), e = n - .6, d = .36 - m;
    let t = (n - .5) * .13 + (m - .5) * .07; if (e > 0) t += .02 + exp(-e * 70) * .035;
    let q = d > 0 ? .1 + exp(-d * 60) * .07 : 0; const s = 1 - t + (NG[(y & 255) << 8 | x & 255] - .5) * .035;
    if (NG[((y >> 1) * 7 & 255) << 8 | (x >> 1) & 255] < .0008) q += .4;           // a fleck of straw
    D[k] = lerp(B[0], 196, q) * s; D[k + 1] = lerp(B[1], 160, q) * s; D[k + 2] = lerp(B[2], 108, q) * s * (1 - t * .5); D[k + 3] = 255;
  }
  c.putImageData(im, 0, 0); return TILE;
}
/** Fills the current clip or shape's box with real paper. tint is an optional [r,g,b,a]. */
export function layPaper(c, x, y, w, h, tint, seed = 0) {
  c.save(); c.translate(-seed * 97 % 512, -seed * 61 % 512); c.fillStyle = c.createPattern(paperTile(), 'repeat');
  c.fillRect(x + seed * 97 % 512, y + seed * 61 % 512, w, h); c.restore();
  if (tint) { c.fillStyle = rgb(tint, tint[3] ?? .5); c.fillRect(x, y, w, h); }
}
/** Points along one edge of a sheet, from a to b. kind: 'cut' nearly straight, 'worn' soft, 'torn' ragged. */
export function edge(r, a, b, kind = 'cut') {
  const l = hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = r() * 250, [big, small, st] = { cut: [1.3, .3, 9], worn: [3, 1.1, 4], torn: [8, 3.4, 2.5] }[kind], out = [];
  for (let d = 0; d < l; d += st) { const f = min(1, d / 12, (l - d) / 12), k = ((N(d * 1.1 + s, s) - .5) * big + (N(d * 7 + s, 60) - .5) * small) * f; out.push([a[0] + u[0] * d - u[1] * k, a[1] + u[1] * d + u[0] * k]); }
  return out;
}
/**
 * A piece of paper lying in the box x, y, w, h (keep about 5 clear all round for its shadow). Returns its outline, for clipping.
 * o: { edges:'cut' or [top,right,bottom,left], tint:[r,g,b,a], shadow:1, outline:.8, seed }
 */
export function sheetOfPaper(c, r, x, y, w, h, o = {}) {
  const E = Array.isArray(o.edges) ? o.edges : Array(4).fill(o.edges || 'cut'), j = () => r.pm(1.4);
  const K = [[x + j(), y + j()], [x + w + j(), y + j()], [x + w + j(), y + h + j()], [x + j(), y + h + j()]], sides = E.map((k, i) => edge(r, K[i], K[(i + 1) % 4], k)), P = sides.flat(), sh = o.shadow ?? 1;
  if (sh) { c.fillStyle = `rgba(6,18,20,${.13 * sh})`; for (const [dx, dy] of [[.5, 1], [1, 2.2], [1.4, 3.4], [2, 4.6]]) { c.save(); c.translate(dx, dy); poly(c, P); c.fill(); c.restore(); } }
  c.save(); poly(c, P); c.clip(); layPaper(c, x - 8, y - 8, w + 16, h + 16, o.tint, o.seed ?? floor(r() * 9));
  // the torn sides show the pale core of the sheet; the others have darkened with handling
  sides.forEach((S, i) => {
    if (E[i] === 'torn') { ink(c, S, 5, 'rgba(252,245,222,.75)', 1, 1); c.fillStyle = 'rgba(96,72,44,.45)'; c.beginPath(); const q = [[0, 1], [-1, 0], [0, -1], [1, 0]][i]; pen(c, S.map(p => [p[0] + q[0] * 3, p[1] + q[1] * 3]), .5, 3); c.fill(); }
    else for (let k = 0; k < 3; k++) { c.fillStyle = 'rgba(130,92,46,.07)'; c.beginPath(); pen(c, S, r.in(5, 16), k * 5, .8, .8); c.fill(); }
  });
  c.restore();
  if (o.outline !== 0) sides.forEach((S, i) => { c.fillStyle = E[i] === 'torn' ? 'rgba(60,40,24,.55)' : INK; c.beginPath(); pen(c, [...S, sides[(i + 1) % 4][0]], (o.outline ?? .8) * (i === 1 || i === 2 ? 1.35 : .85), i * 7, .7, .7); c.fill(); });
  return P;
}
/** Two pen lines round a box, not quite parallel, with a leaf in the corners if there is room. */
export function frame(c, r, x, y, w, h, { col = INK, gap = 4, w1 = 1, w2 = .5, corners = false } = {}) {
  for (const [g, t] of [[0, w1], [gap, w2]]) { const K = [[x + g, y + g], [x + w - g, y + g], [x + w - g, y + h - g], [x + g, y + h - g]]; K.forEach((p, i) => { const q = K[(i + 1) % 4], o = g ? 0 : r.in(0, 1.6), l = i % 2 ? [0, 1] : [1, 0], s = i < 2 ? 1 : -1; line(c, r, [p[0] - l[0] * o * s, p[1] - l[1] * o * s], [q[0] + l[0] * o * s, q[1] + l[1] * o * s], t, col, .7); }); }
  if (corners) for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const X = sx > 0 ? x + gap : x + w - gap, Y = sy > 0 ? y + gap : y + h - gap, k = r.in(.85, 1.15); sprig(c, r, [[X + sx * 2, Y + sy * 20 * k], [X + sx * 5, Y + sy * 8], [X + sx * 11, Y + sy * 4], [X + sx * 24 * k, Y + sy * 2]], 6, 7, { line: col }); }
}

/* ---------- small drawings, each made in a space 100 across ---------- */
const arc = (x, y, R, a, b, n = 12, k = 1, r = null, j = 0) => Array.from({ length: n + 1 }, (_, i) => { const t = lerp(a, b, i / n), d = R + (r ? r.pm(j) : 0); return [x + cos(t) * d, y + sin(t) * d * k]; });
const clipTo = (c, P, fn) => { c.save(); blob(c, P); c.clip(); fn(); c.restore(); };
export const DRAW = {
  sprig(c, r) {
    sprig(c, r, [[12, 88], [30, 62], [52, 40], [88, 14]], 13, 27); sprig(c, r, [[36, 57], [52, 60], [68, 70], [76, 88]], 9, 20);
    ink(c, [[9, 92], [16, 83], [24, 71]], 2.6, INK, 1, .3);
  },
  quill(c, r) {
    const L = [[34, 66], [31, 50], [40, 30], [60, 13], [90, 5]], R = [[90, 5], [87, 24], [80, 33], [82, 36], [68, 48], [69, 52], [54, 62], [41, 67]], S = [[90, 5], [66, 27], [46, 50], [30, 74], [17, 93]];
    shape(c, r, [...L, ...R.slice(1)], C.cream, 1.5);
    clipTo(c, [...L, ...R.slice(1)], () => { wash(c, [[90, 5], [66, 27], [46, 50], [36, 68], [60, 66], [92, 36]], C.teal, .6, 3, 2, r); wash(c, [[30, 60], [38, 32], [58, 14], [46, 40]], C.tan, .35, 2, 2, r); });
    const at = t => S[0].map((_, m) => { const i = min(3, t * 4 | 0), f = t * 4 - i; return lerp(S[i][m], S[i + 1][m], f); });
    c.fillStyle = INK; c.beginPath();
    for (let i = 0; i < 34; i++) { const t = .04 + i / 34 * .64, p = at(t), g = 10 * min(1, t * 5) * r.in(.5, 1.15); pen(c, spline([p, [p[0] - g * .7, p[1] - g * .1], [p[0] - g * .8, p[1] - g * .75]], 2), .6, i); if (r() < .85) pen(c, spline([p, [p[0] + g * .75, p[1] + g * .35], [p[0] + g * 1.3, p[1] - g * .1]], 2), .65, i); }
    c.fill(); tube(c, S, 1.5, C.cream); ink(c, [[20, 87], [17, 93], [14.5, 97]], 2, INK, .8, .1);
    wash(c, ring(27, 95, 6, 1.8, 7, 0, r, .3), [30, 34, 48], .8, 2, .5, r); ink(c, [[14, 97], [30, 97.6], [46, 94], [60, 97], [72, 95]], 1.1);
  },
  book(c, r) {
    for (const k of [-1, 1]) { const X = v => 50 + k * v; shape(c, r, [[50, 34], [X(20), 22], [X(47), 30], [X(48), 78], [X(22), 72], [50, 85]], C.wine, 1.4); }
    for (const k of [-1, 1]) {
      const X = v => 50 + k * v, P = [[50, 30], [X(9), 21], [X(24), 18], [X(43), 25], [X(44), 72], [X(24), 66], [X(8), 70], [50, 79]];
      shape(c, r, P, C.cream, 1.4); clipTo(c, P, () => { wash(c, [[50, 24], [X(9), 20], [X(13), 48], [X(7), 72], [50, 82]], k < 0 ? C.tan : C.blush, .5, 3, 2, r); });
      for (let i = 1; i < 4; i++) ink(c, [[50, 79 + i * 1.3], [X(9), 70 + i * 1.7], [X(24), 66 + i * 1.8], [X(44), 72 + i * 1.6]], .55);
      for (let i = 0; i < 9; i++) if (!(k > 0 && i < 4)) ink(c, [[X(9), 32 + i * 4.2], [X(22), 27.5 + i * 4.2], [X(i === 8 ? 24 : r.in(33, 39)), 31.5 + i * 4.2]], .75, 'rgba(27,18,12,.8)');
    }
    sprig(c, r, [[60, 43], [68, 38], [78, 39], [88, 34]], 7, 8); ink(c, [[50, 29], [50.8, 52], [50, 80]], 1.8);
    ink(c, [[52, 30], [57, 52], [55, 72], [60, 92]], 4.4, INK, .9, .9); ink(c, [[52, 30], [57, 52], [55, 72], [60, 91]], 3, rgb(C.rose), .9, .9);
  },
  moon(c, r) {
    const O = arc(50, 50, 40, -1.1, -4.98, 16, 1, r, .6), I = arc(76.6, 52.7, 39.3, 2.08, 4.4, 11, 1, r, .5), P = [...O, ...I];
    wash(c, P, C.gold, 1, 2, .8, r); clipTo(c, P, () => { wash(c, arc(50, 50, 41, 1.2, 4.3, 10).concat(arc(54, 48, 34, 4.3, 1.2, 10)), [176, 120, 62], .45, 3, 2, r); blooms(c, r, 8, 10, 50, 80, [[255, 244, 206], [214, 166, 90]], 10, .35); });
    c.fillStyle = 'rgba(70,44,22,.8)'; c.beginPath(); for (let i = 0; i < 42; i++) { const a = 1.3 + i * .073, d = 38.6; pen(c, [[50 + cos(a) * d, 50 + sin(a) * d], [50 + cos(a + .1) * (d - 4), 50 + sin(a + .1) * (d - 4)], [50 + cos(a + .16) * (d - r.in(6, 13)), 50 + sin(a + .16) * (d - r.in(6, 13))]], .8, i); } c.fill();
    for (const [x, y, s] of [[20, 44, 3], [27, 66, 3.6], [44, 80, 2.4], [28, 28, 2.2]]) ink(c, arc(x, y, s, 2, 6, 8, .85), .9, 'rgba(70,44,22,.8)');
    ink(c, [...P, P[0]], 1.5, INK, .8, .8);
    for (const [x, y, s] of [[74, 38, 9], [88, 18, 5], [84, 62, 4]]) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .14; ink(c, [[x, y], [x + cos(a) * s * .5, y + sin(a) * s * .5], [x + cos(a) * s, y + sin(a) * s]], s * .34, rgb(C.gold), 1, .05); }
  },
  key(c, r) {
    c.translate(50, 50); c.rotate(-.72); c.translate(-50, -50);
    for (const [x, y] of [[50, 13], [39, 27], [61, 27]]) { const P = ring(x, y, 8, 8.6, 9, r(), r, .06); tube(c, [...P, P[0]], 3, C.brass); }
    tube(c, [[50, 35], [50.6, 60], [50, 95]], 4.6, C.brass); for (const y of [37, 42, 76]) tube(c, [[44, y], [50, y + .6], [56, y]], 2.6, C.brass);
    shape(c, r, [[52, 80], [60, 79.4], [66, 80], [66, 85], [61, 85], [61, 88], [67, 88], [67, 94], [59, 94.4], [52, 94]], C.brass, 1.4); shape(c, r, ring(50, 23, 3.4, 3.6, 7, 0, r, .1), C.rose, 1);
    c.fillStyle = INK; hatch(c, r, 51, 44, 1.4, 46, 30, 0, 2.4, .6);
  },
  moth(c, r) {
    for (const k of [-1, 1]) {
      const X = v => 50 + k * v, H = [[X(3), 48], [X(18), 47], [X(31), 56], [X(29), 72], [X(18), 81], [X(8), 72]], F = [[X(2), 38], [X(18), 23], [X(37), 15], [X(48), 17], [X(43), 32], [X(36), 48], [X(20), 53], [X(4), 50]];
      shape(c, r, H, C.blush, 1.3); clipTo(c, H, () => { wash(c, [[X(4), 46], [X(16), 50], [X(16), 66], [X(8), 74]], C.wine, .5, 2, 2, r); ink(c, [[X(32), 60], [X(22), 70], [X(8), 76]], 3, rgb(C.bark, .7), 1, 1); });
      for (let i = 0; i < 6; i++) ink(c, [[X(4), 50], [X(12 + i * 1.5), 54 + i * 2.6], [X(29 - i * 3.6), 58 + i * 4.2]], .55);
      shape(c, r, F, C.tan, 1.5); clipTo(c, F, () => { wash(c, [[X(2), 38], [X(17), 23], [X(19), 40], [X(14), 54], [X(2), 52]], C.bark, .6, 3, 2, r); for (const [d, w, q] of [[0, 3.4, C.bark], [6, 1.6, C.cream], [12, 2.4, C.wine]]) ink(c, [[X(26 + d), 10], [X(24 + d), 30], [X(26 + d * .7), 56]], w, rgb(q, .75), 1, 1); });
      for (let i = 0; i < 7; i++) ink(c, [[X(4), 42 + i * .8], [X(20), 31 + i * 3], [X(45 - i * 2.6), 19 + i * 5]], .5);
      wash(c, ring(X(23), 34, 4.6, 4.2, 8, 0, r, .12), C.gold, 1, 2, .4, r); ink(c, [...ring(X(23), 34, 4.6, 4.2, 8, .4, r, .1), [X(27), 36]], 1); wash(c, ring(X(23.4), 34, 1.9, 1.9, 7, 0, r, .2), [24, 20, 26], 1, 2, .2, r);
      const A = [[X(1.4), 31], [X(6), 20], [X(15), 13]]; ink(c, A, 1.1); for (let i = 1; i < 8; i++) { const t = i / 8, x = lerp(3, 15, t), y = 28 - 15 * t; ink(c, [[X(x), y], [X(x - 2.6), y - 3]], .5); ink(c, [[X(x), y], [X(x + 3.4), y + .6]], .5); }
    }
    const B = [[50, 30], [54.6, 36], [54.4, 48], [53, 62], [50, 73], [47, 62], [45.6, 48], [45.4, 36]]; shape(c, r, B, C.bark, 1.3); clipTo(c, B, () => { for (let i = 0; i < 6; i++) ink(c, [[44, 50 + i * 3.6], [50, 51.6 + i * 3.6], [56, 50 + i * 3.6]], 1.4, rgb(i % 2 ? C.tan : C.wine), 1, 1); }); c.fillStyle = rgb(C.cream, .9); hatch(c, r, 46, 33, 7, 12, 26, 1.5, 4, .6);
    c.fillStyle = '#120c08'; c.beginPath(); for (const k of [-1.9, 1.9]) c.ellipse(50 + k, 34, 1, 1.2, 0, 0, TAU); c.fill();
  },
  raven(c, r) {
    tube(c, [[4, 84], [30, 80], [62, 83], [97, 76]], 4, C.bark); tube(c, [[70, 82], [80, 88], [90, 89]], 2, C.bark); sprig(c, r, [[84, 78], [90, 70], [97, 66]], 4, 9);
    const P = [[4, 78], [12, 66], [22, 54], [32, 38], [44, 26], [54, 17], [64, 13], [73, 15], [78, 21], [96, 28], [79, 29.5], [75, 37], [72, 52], [62, 66], [48, 72], [30, 72], [16, 77]];
    wash(c, P, [20, 24, 32], 1.4, 3, .5, r); ink(c, [...P, P[0]], 1.3, '#0b0d12', .8, .8);
    clipTo(c, P, () => { wash(c, [[24, 54], [40, 34], [58, 30], [62, 46], [44, 62], [18, 74]], [62, 88, 104], .5, 3, 2, r); });
    c.fillStyle = 'rgba(142,176,184,.85)'; c.beginPath();
    for (let j = 0; j < 4; j++) for (let i = 0; i < 6 - j; i++) { if (r() < .16) continue; const x = 57 - i * 6.4 - j * 5 + r.pm(1.6), y = 33 + i * 4.6 + j * 9 + r.pm(1.6), l = r.in(.6, 1.25) * (1 + j * .18); pen(c, spline([[x, y], [x - 3 * l, y + 5.4 * l], [x - 9.5 * l, y + 8.4 * l]], 2), r.in(.6, 1.3), i + j); }
    for (let i = 0; i < 10; i++) { const x = r.in(60, 71), y = r.in(28, 52); pen(c, [[x, y], [x - 1.4, y + 3.6]], .8, i); }
    pen(c, spline([[80, 24.6], [88, 26.6], [94, 28]], 2), .8); c.fill();
    c.fillStyle = '#f0c867'; blob(c, ring(71.6, 20.4, 1.9, 1.8, 7, 0, r, .1)); c.fill(); c.fillStyle = '#0b0d12'; blob(c, ring(72, 20.4, .9, .9, 6)); c.fill();
    for (const x of [48, 56]) { ink(c, [[x, 69], [x + 2, 80]], 2, '#0b0d12', 1, 1); for (const d of [-3, 1, 5]) ink(c, [[x + 2, 79], [x + 2 + d, 81], [x + 2 + d * 1.2, 85]], 1.3, '#0b0d12'); }
  },
  fish(c, r) {
    ink(c, [[18, 34], [4, 48], [20, 60], [48, 50], [76, 40], [96, 52], [84, 68]], 1.6, rgb(C.brass), .7, .7);
    for (const [x, y, a, A, B] of [[52, 27, -.14, C.cream, C.rose], [50, 74, PI - .12, C.blush, C.cream]]) {
      c.save(); c.translate(x, y); c.rotate(a); c.scale(1.5, 1.5);
      const top = [[-17, 0], [-8, -4.4], [4, -6.4], [15, -4], [20.6, .4]], bot = [[-17, 0], [-8, 3.2], [4, 5.6], [15, 4.4], [20.6, .4]], F = [[[-15, 0], [-22, -7], [-31, -9], [-26, -2], [-32, 5], [-22, 3.4]], [[4, -5], [0, -11.6], [-7, -11], [-4, -4.6]], [[6, 4.6], [2, 10], [-5, 10.5], [-1, 4.8]]];
      for (const P of F) { wash(c, P, A, .95, 2, .4, r); wash(c, P, B, .3, 2, .6, r); ink(c, [...P, P[0]], .8, INK, .6, .6); for (let i = 0; i < 5; i++) ink(c, [P[0], [lerp(P[1][0], P[3][0], i / 5), lerp(P[1][1], P[3][1], i / 5)]], .4); }
      const Q = [...top, ...bot.slice(1, 4).reverse()]; wash(c, Q, A, 1.1, 2, .3, r);
      clipTo(c, Q, () => { for (const [u, v, s] of [[9, -3, 5], [-3, 1, 5.4], [-11, -1, 3.4]]) wash(c, ring(u, v, s, s * .7, 7, 0, r, .5), B, .8, 2, .8, r); for (let u = -13; u < 10; u += 2.6) for (let v = -5; v < 6; v += 2.4) ink(c, arc(u + (v * 2 & 1), v, 1.5, -1.2, 1.2, 4), .42, 'rgba(58,30,22,.75)'); });
      ink(c, top, 1.1, INK, .5, .6); ink(c, bot, 1.5, INK, .5, .6); ink(c, [[12, -4.6], [10, 0], [12, 4.6]], .8); c.fillStyle = INK; blob(c, ring(16, -1.2, 1.1, 1, 6)); c.fill(); c.restore();
    }
  },
  candle(c, r) {
    wash(c, ring(50, 25, 19, 20, 10, 0, r, .12), C.gold, .2, 3, 1.4, r); wash(c, ring(50, 24, 11, 14, 9, 0, r, .12), [250, 224, 150], .32, 2, 1.5, r);
    tube(c, [[72, 82], [84, 76], [90, 83], [84, 91], [73, 88]], 3, C.brass); shape(c, r, [[24, 81], [50, 78], [76, 81], [71, 91], [50, 94], [29, 91]], C.brass, 1.5); wash(c, [[26, 84], [50, 88], [74, 84], [70, 91], [50, 94], [30, 91]], C.bark, .55, 3, 1, r); shape(c, r, ring(50, 81, 21, 4.4, 10, 0, r, .04), mix(C.brass, C.cream, .3), 1.2);
    const P = [[39, 47], [44, 43], [50, 44.6], [57, 42.6], [61, 47], [61.6, 58], [61, 80], [50, 82], [39, 80], [38.4, 62]]; shape(c, r, P, C.cream, 1.5); clipTo(c, P, () => wash(c, [[53, 40], [64, 42], [64, 84], [54, 84]], C.tan, .7, 3, 1.4, r));
    for (const [x, y, l] of [[41, 47, 15], [47, 46, 8], [57, 46, 21], [60, 48, 10]]) { ink(c, [[x, y], [x + .4, y + l * .6], [x, y + l]], 3.4, INK, .7, 1); ink(c, [[x, y], [x + .4, y + l * .6], [x, y + l - .4]], 2.2, rgb(C.cream), .7, 1); }
    c.fillStyle = INK; hatch(c, r, 54, 56, 6, 24, 26, .1, 5, .6); ink(c, [[50, 45], [50.6, 40], [49.6, 34]], 1.8, INK, 1, .7);
    shape(c, r, [[50, 38], [45, 31], [46.6, 22], [51.4, 8], [55, 22], [55.4, 32]], [238, 164, 74], 1); wash(c, [[50.4, 36], [47.4, 31], [49, 24], [51.4, 17], [53, 26], [53, 32]], [255, 244, 196], 1, 2, .3, r);
  },
  lily(c, r) {
    const pads = [[24, 70, 22, 8], [76, 72, 21, 7.6], [50, 80, 27, 9]];
    for (const [x, y, w, h] of pads) {
      const n = r() * TAU, P = arc(x, y, w, n + .2, n + TAU - .2, 15, h / w, r, 1); P.push([x, y]);
      wash(c, P, [r.in(66, 90), r.in(112, 130), r.in(80, 92)], 1.1, 2, .6, r); clipTo(c, P, () => { wash(c, ring(x + w * .3, y - h * .3, w * .6, h * .6, 7, .1, r, .3), [184, 202, 140], .6, 2, 1, r); for (let k = 0; k < 10; k++) { const a = n + .3 + k * .62; ink(c, [[x, y], [x + cos(a) * w * .5, y + sin(a) * h * .54], [x + cos(a) * w * .9, y + sin(a) * h * .9]], .7, 'rgba(14,30,26,.8)'); } }); ink(c, [...P, P[0]], 1.3, INK, .8, .8);
    }
    const y = 70, petal = (a, l, w, col) => { const at = (t, q) => [50 + cos(a) * l * t - sin(a) * w * q, y + sin(a) * l * t * .92 + cos(a) * w * q], P = [at(0, 0), at(.4, 1), at(.78, .72), at(1, 0), at(.78, -.72), at(.4, -1)]; wash(c, P, col, 1.1, 2, .4, r); ink(c, [...P, P[0]], 1, '#4d2026', .7, .7); for (const q of [-.4, 0, .4]) ink(c, [at(.15, q * .6), at(.5, q), at(r.in(.7, .85), q * .7)], .45, '#7a3a42'); };
    for (const [n, l, w, cols] of [[8, 40, 7.4, [[196, 108, 116], [212, 130, 130]]], [7, 34, 7, [[232, 162, 150], [240, 180, 164]]], [5, 27, 6.4, [[250, 218, 200], [255, 236, 218]]]]) for (const i of [...Array(n).keys()].sort((p, q) => abs(q - n / 2 + .5) - abs(p - n / 2 + .5))) petal(-PI * (.05 + .9 * (i + .5 + r.pm(.25)) / n), l * r.in(.9, 1.1), w, r.pick(cols));
    c.fillStyle = rgb(C.brass); for (let i = 0; i < 9; i++) { blob(c, ring(50 + r.pm(8), y - 6 + r.pm(5), 1.2, 1.4, 6, 0, r, .3)); c.fill(); }
  },
  bat(c, r) {
    for (const k of [-1, 1]) { const X = v => 50 + k * v, P = [[X(3), 40], [X(14), 30], [X(24), 20], [X(38), 28], [X(49), 46], [X(40), 45], [X(35), 56], [X(27), 51], [X(20), 62], [X(12), 55], [X(4), 60]]; wash(c, P, C.plum, 1.1, 3, .6, r); clipTo(c, P, () => wash(c, [[X(2), 40], [X(20), 36], [X(22), 60], [X(2), 62]], [28, 24, 40], .7, 3, 2, r)); ink(c, [...P, P[0]], 1.4, INK, .8, .8); for (const q of [[49, 46], [35, 56], [20, 62]]) ink(c, [[X(24), 20], [X((24 + q[0]) / 2 + 1), (20 + q[1]) / 2 - 2], [X(q[0]), q[1]]], 1); }
    shape(c, r, [[50, 36], [54, 40], [55, 50], [52, 62], [50, 66], [48, 62], [45, 50], [46, 40]], [52, 42, 54], 1.3); shape(c, r, [[44, 27], [47, 31], [53, 31], [56, 27], [56, 36], [50, 41], [44, 36]], [52, 42, 54], 1.2); c.fillStyle = rgb(C.gold); for (const x of [47.6, 52.4]) { blob(c, ring(x, 34.6, .9, 1, 6)); c.fill(); } c.fillStyle = rgb(C.tan, .7); hatch(c, r, 47, 42, 5, 14, 18, 1.5, 4, .6);
  },
  fox(c, r) {
    const F = [186, 98, 52], T = [[40, 88], [22, 90], [8, 80], [6, 62], [14, 50], [22, 62], [30, 74], [44, 78]], B = [[52, 40], [42, 52], [35, 70], [36, 88], [50, 91], [70, 91], [72, 86], [66, 82], [67, 64], [70, 48]];
    shape(c, r, T, F, 1.5); clipTo(c, T, () => wash(c, [[2, 72], [16, 66], [22, 58], [14, 44], [0, 56]], C.cream, 1, 3, 1.4, r)); shape(c, r, B, F, 1.5);
    clipTo(c, B, () => { wash(c, [[62, 44], [72, 46], [69, 66], [62, 72], [58, 58]], C.cream, .95, 3, 1.4, r); wash(c, [[34, 60], [46, 62], [52, 80], [48, 94], [32, 92]], [120, 56, 36], .4, 3, 2, r); }); ink(c, [[44, 68], [54, 70], [56, 80], [50, 90]], 1.1); ink(c, [[61, 72], [62, 82], [66, 89]], 1.1);
    const H = [[52, 34], [50, 24], [48, 9], [57, 16], [66, 17], [73, 8], [75, 22], [78, 31], [91, 38], [90, 42], [78, 45], [64, 47], [55, 43]]; shape(c, r, H, F, 1.5); clipTo(c, H, () => { wash(c, [[62, 40], [76, 35], [92, 40], [90, 46], [64, 49]], C.cream, 1, 3, .8, r); wash(c, [[49, 10], [55, 18], [53, 24]], INKY, .8, 2, .5, r); }); ink(c, [[70, 12], [69.4, 18], [72, 21]], .9);
    c.fillStyle = INK; blob(c, ring(90.6, 39, 1.9, 1.5, 7, 0, r, .1)); c.fill(); ink(c, [[70, 30], [73, 28.4], [76, 31]], 2, INK, .5, .5); for (const [x, y, w, h, n, a] of [[38, 54, 16, 30, 50, 1.9], [10, 66, 24, 20, 30, .7], [52, 20, 16, 14, 18, 1.2]]) { c.fillStyle = 'rgba(54,24,14,.75)'; hatch(c, r, x, y, w, h, n, a, 5, .8); }
    ink(c, [[22, 94], [46, 92.6], [66, 94], [86, 92]], 1); for (const x of [30, 78, 83]) ink(c, [[x, 93], [x + 1, 88], [x + r.pm(6), 83]], 1, rgb(C.moss));
  },
  guineapig(c, r) {
    const P = [[10, 78], [8, 60], [20, 44], [42, 36], [64, 38], [82, 46], [92, 60], [88, 74], [74, 80], [40, 82]]; shape(c, r, P, [190, 134, 84], 1.5);
    clipTo(c, P, () => { wash(c, [[40, 30], [62, 32], [66, 60], [60, 86], [38, 86], [44, 60]], C.cream, 1.1, 3, 1.6, r); wash(c, [[4, 70], [40, 74], [90, 72], [90, 90], [4, 90]], C.bark, .4, 3, 2, r); });
    shape(c, r, [[62, 42], [62, 34], [70, 32], [75, 38], [70, 45]], [128, 78, 56], 1.2); c.fillStyle = 'rgba(54,30,18,.7)'; hatch(c, r, 10, 42, 74, 36, 130, 2.6, 6, .7, (x, y) => ((x - 49) / 38) ** 2 + ((y - 60) / 19) ** 2 < 1);
    c.fillStyle = INK; blob(c, ring(79, 54, 2.4, 2.6, 7, 0, r, .08)); c.fill(); c.fillStyle = '#fff6dc'; blob(c, ring(79.7, 53.2, .7, .7, 5)); c.fill(); ink(c, [[90, 62], [88, 66], [84, 67]], 1.2); for (const x of [26, 70]) ink(c, [[x - 4, 82], [x, 80], [x + 5, 84], [x - 1, 85], [x - 4, 82]], 1.4, rgb([150, 84, 72]), 1, 1);
  },
};
const INKY = [40, 26, 22];
/** Draws one of DRAW with its box's top left at x, y. a turns it. */
export function drawSpot(c, name, x, y, size, { seed = 1, a = 0, flip = false } = {}) {
  c.save(); c.translate(x + size / 2, y + size / 2); c.rotate(a); c.scale(flip ? -size / 100 : size / 100, size / 100); c.translate(-50, -50); DRAW[name](c, dice(seed * 977 + name.length)); c.restore();
}

/* ---------- when to paint ---------- */
// Painting takes the page's only pair of hands. Whatever can wait does so until no finger is down and nothing has
// scrolled, slid or opened for a moment, and then goes on a few milliseconds at a time.
const QUIET = 300, clock = () => performance.now(), queue = [];
let fingers = 0, touchedAt = 0, quietAt = 0, slideEnd = 0, pending = 0;
/** Something is moving on the page, for ms more: nothing that can wait should begin. */
export const stir = (ms = 0) => { quietAt = max(quietAt, clock() + ms + QUIET); };
/** A slide or an opening sheet, for ms more: now nothing at all is painted. */
export const gliding = ms => { slideEnd = max(slideEnd, clock() + ms); stir(ms); };
export const isGliding = () => clock() < slideEnd;
export const isCalm = () => clock() >= quietAt && !(fingers && clock() - touchedAt < 1500); // the end of a touch can go missing
if (typeof document !== 'undefined') {
  for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) document.addEventListener(t, e => { fingers = e.touches.length; touchedAt = clock(); stir(); }, { capture: true, passive: true });
  for (const t of ['scroll', 'wheel', 'input']) document.addEventListener(t, () => stir(), { capture: true, passive: true });
}
function sitting() {
  pending = 0; if (!isCalm()) return again(clamp(quietAt - clock(), 40, 400));
  for (const start = clock(); queue.length && clock() - start < 6;) {
    const j = queue[0]; let over = true; try { over = j.go(); } catch (e) { console.error(e); }
    if (over && queue.includes(j)) queue.splice(queue.indexOf(j), 1); if (j.alone) break;
  }
  if (queue.length) again(8);
}
const again = ms => { pending = pending || setTimeout(sitting, ms); };
/** Resolves once all is calm: await it before painting something ahead of time. */
export const calmNow = () => new Promise(ok => { queue.push({ alone: true, go: () => { ok(); return true; } }); again(0); });
/** Works through a generator whenever it is calm, a few milliseconds at a time. Returns a function that calls it off. */
export function unhurried(g) {
  const j = { go: () => g.next().done }; queue.push(j); again(0);
  return () => { const i = queue.indexOf(j); if (i >= 0) queue.splice(i, 1); };
}
/** Something she may be looking at: while urgent() says so it goes on whatever she does, only not during a slide. */
export function patient(g, urgent) {
  let over = false, t = 0; const step = () => { try { over = g.next().done; } catch (e) { console.error(e); over = true; } return over; };
  const go = () => { const now = urgent(); if (isGliding() || !now && !isCalm()) { t = setTimeout(go, 80); return; } for (const start = clock(); clock() - start < 7;) if (step()) return; t = setTimeout(go, 9); };
  t = setTimeout(go, 9);
  return { finish() { clearTimeout(t); while (!over) step(); }, stop() { clearTimeout(t); over = true; g.return(); } };
}
/** The same as a promise, for a list of things to do one after the other. */
export const inPeace = g => new Promise(ok => { unhurried((function* () { try { yield* g; } finally { ok(); } })()); });
/** Runs a generator to its end at once. */
export const drain = g => { let v; do v = g.next(); while (!v.done); return v.value; };

/* ---------- finished pictures, kept and shared ---------- */
const kept = new Map(), heavy = new Map(); // addresses, and the bytes of the big ones, least lately used first
const ROOM = 24e6;
/** Lets go of big backgrounds nothing on the page is wearing, once they take up too much room. */
function tidy() {
  let sum = 0; for (const n of heavy.values()) sum += n; if (sum < ROOM) return;
  const worn = [...document.querySelectorAll('[style*="blob:"]')].map(e => e.getAttribute('style')).join();
  for (const [id, n] of heavy) { if (sum < ROOM) return; if (worn.includes(kept.get(id))) continue; URL.revokeObjectURL(kept.get(id)); kept.delete(id); heavy.delete(id); sum -= n; }
}
export const ratio = (w, h, most = 1.7e6) => min(devicePixelRatio || 1, 3, Math.sqrt(most / (w * h)));
/** A canvas w by h CSS pixels, scaled and ready to draw on. */
export function canvas(w, h, q = ratio(w, h)) {
  const e = document.createElement('canvas'); e.width = max(1, round(w * q)); e.height = max(1, round(h * q));
  e.style.width = w + 'px'; e.style.height = h + 'px'; e.setAttribute('aria-hidden', 'true');
  const c = e.getContext('2d'); c.setTransform(q, 0, 0, q, 0, 0); return [e, c];
}
const CRC = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
/**
 * A canvas as a PNG file, not compressed. Squeezing it was nine tenths of the wait whenever a sheet opened in
 * Safari, and paper grain hardly shrinks anyway. It rests now and then, for whoever is not in a hurry.
 */
function* png(e, c) {
  const w = e.width, h = e.height, D = c.getImageData(0, 0, w, h).data; yield;
  const row = w * 4 + 1, raw = row * h, blocks = ceil(raw / 65535), size = 2 + blocks * 5 + raw + 4, REST = 262144;
  const out = new Uint8Array(33 + 12 + size + 12), v = new DataView(out.buffer), lines = new Uint8Array(raw);
  const chunk = function* (at, name, n) { v.setUint32(at, n); for (let i = 0; i < 4; i++) out[at + 4 + i] = name.charCodeAt(i); let k = -1; for (let i = at + 4, z = at + 8 + n; i < z;) { for (const y = min(z, i + REST); i < y; i++) k = CRC[(k ^ out[i]) & 255] ^ (k >>> 8); if (i < z) yield; } v.setUint32(at + 8 + n, ~k); return at + 12 + n; };
  for (let y = 0; y < h; y++) lines.set(D.subarray(y * w * 4, (y + 1) * w * 4), y * row + 1); // each line begins with a 0: no filter
  yield;
  out.set([137, 80, 78, 71, 13, 10, 26, 10]); v.setUint32(16, w); v.setUint32(20, h); out[24] = 8; out[25] = 6; let at = yield* chunk(8, 'IHDR', 13), p = at + 8;
  out[p++] = 0x78; out[p++] = 1;
  for (let i = 0; i < raw; i += 65535) { const n = min(65535, raw - i); out[p] = i + n === raw ? 1 : 0; v.setUint16(p + 1, n, true); v.setUint16(p + 3, ~n, true); out.set(lines.subarray(i, i + n), p + 5); p += 5 + n; }
  yield;
  let A = 1, B = 0, rest = REST; for (let i = 0; i < raw;) { for (const z = min(raw, i + 3800); i < z; i++) { A += lines[i]; B += A; } A %= 65521; B %= 65521; if (i > rest) { rest += REST; yield; } }
  v.setUint32(p, (B << 16 | A) >>> 0); at = yield* chunk(at, 'IDAT', size); yield* chunk(at, 'IEND', 0);
  return out;
}
const NONE = 'data:,', idOf = (key, w, h, seed) => `${key}|${w}x${h}|${seed}`;
/** The same as picture(), resting now and then. draw may be a generator too. */
export function* pictureSlowly(key, w, h, draw, seed = 1) {
  const id = idOf(key, w, h, seed); let k = kept.get(id);
  if (!k) try {
    const [e, c] = canvas(w, h, ratio(w, h, 1.15e6)), g = draw(c, w, h, dice(seed * 7919 + w * 3 + h)); if (g && g.next) yield* g; yield;
    const file = yield* png(e, c); e.width = e.height = 0; k = kept.get(id); if (k) return k; // somebody was quicker
    k = URL.createObjectURL(new Blob([file], { type: 'image/png' })); kept.set(id, k);
    if (file.length > 4e5 && /^(ui|own):/.test(id)) { tidy(); heavy.set(id, file.length); }
  } catch (err) { console.error(err); return NONE; } // short of memory: an undrawn thing must not cost her the screen
  else if (heavy.has(id)) { const n = heavy.get(id); heavy.delete(id); heavy.set(id, n); }
  return k;
}
/** Draws once per key and size, then hands back the same blob address. draw(c, w, h, r). The canvas is let go at once. */
export const picture = (key, w, h, draw, seed) => drain(pictureSlowly(key, w, h, draw, seed));
/** Is it drawn already? */
export const pictured = (key, w, h, seed = 1) => kept.has(idOf(key, w, h, seed));
/** Forgets every picture whose key starts with prefix. Call it when a view with many pictures closes. */
export function forget(prefix) { for (const [id, k] of kept) if (id.startsWith(prefix)) { URL.revokeObjectURL(k); kept.delete(id); heavy.delete(id); } }
/** A small drawing as an element, hidden from screen readers. */
export function spot(name, size = 64, { seed = 1, flip = false, cls = '' } = {}) {
  const e = document.createElement('span'); e.className = 'spot ' + cls; e.setAttribute('aria-hidden', 'true');
  e.style.cssText = `width:${size}px;height:${size}px;background-image:url(${drain(spotSlowly(name, size, { seed, flip }))})`; return e;
}
/** Paints that drawing ahead of time. */
export const spotSlowly = (name, size, { seed = 1, flip = false } = {}) => pictureSlowly(`spot:${name}${flip ? 'f' : ''}`, size, size, c => { drawSpot(c, name, 0, 0, size, { seed, flip }); grain(c, .7); }, seed);

/* Backgrounds that fit their element. Each is (c, w, h, r, line) where line is the ink that shows on this ground. */
function label(col, tones, o = {}) {
  return (c, w, h, r) => {
    const H = h - 4, side = (k, y0) => Array.from({ length: 15 }, (_, i) => [12 + (w - 24) * i / 14, y0 + k * (1.5 * sin(i / 14 * PI) + r.pm(.5))]);
    const S = [...side(-1, 3), [w - 7, 7], [w - 10, 11], [w - 2.5, H * .5 + r.pm(2)], [w - 10, H - 11], [w - 7, H - 6], ...side(1, H - 2.5).reverse(), [7, H - 6], [10, H - 11], [2.5, H * .5 + r.pm(2)], [10, 11], [7, 7]];
    c.fillStyle = 'rgba(6,18,20,.2)'; for (let i = 1; i < 4; i++) { c.save(); c.translate(.6, i * 1.2); blob(c, S, 1); c.fill(); c.restore(); }
    blob(c, S, .8); c.fillStyle = rgb(col); c.fill(); c.save(); blob(c, S, .8); c.clip(); blooms(c, r, 0, 0, w, h, tones, 22, .22);
    c.fillStyle = rgb(o.foot || [96, 112, 56], .3); for (const k of [0, 1]) { blob(c, [[0, H - 7 + k * 3], [w * .3, H - 5 + k * 3], [w * .7, H - 6 + k * 3], [w, H - 9 + k * 3], [w, h + 6], [0, h + 6]], 2); c.fill(); }
    c.fillStyle = 'rgba(50,46,26,.7)'; hatch(c, r, 12, H - 8, w - 28, 4, w / 4, .9, 4, .4); c.restore();
    ink(c, [...S, S[0]], 1.5, o.line || INK, .7, .7); const I = S.map(p => [w / 2 + (p[0] - w / 2) * (1 - 9 / w), H / 2 + (p[1] - H / 2) * .83]); ink(c, [...I, I[0]], .55, o.line || INK, .7, .7);
    if (o.leaves) for (const k of [0, 1]) { const X = v => k ? w - v : v; sprig(c, r, [[X(33), H * .66], [X(26), H * .58], [X(19), H * .45], [X(14), H * .35]], 7, 8, { col: () => LEAF(r.in(.3, .6)) }); }
    grain(c, .8);
  };
}
const CREAMS = [[246, 236, 204], [212, 192, 146], [226, 208, 164], [198, 196, 158]];
export const ART = {
  'label-leaf': label([222, 218, 170], [[178, 188, 128], [246, 236, 200], [206, 204, 142]], { leaves: true }),
  label: label([222, 218, 170], [[178, 188, 128], [246, 236, 200], [206, 204, 142]]),
  'label-soft': label([232, 219, 184], CREAMS, { foot: [150, 116, 72] }),
  'label-danger': label([234, 212, 184], [[226, 160, 144], [246, 230, 200], [222, 186, 156]], { foot: [160, 70, 66], line: '#5e1f26' }),
  /** Where she writes: a pale slip, pressed into the page. */
  field(c, w, h, r) {
    const P = [edge(r, [2, 3], [w - 2, 2.4]), edge(r, [w - 2, 2.4], [w - 2.6, h - 3]), edge(r, [w - 2.6, h - 3], [2.4, h - 2.4]), edge(r, [2.4, h - 2.4], [2, 3])].flat();
    c.save(); poly(c, P); c.clip(); layPaper(c, 0, 0, w, h, [252, 245, 224, .72], 3); c.fillStyle = 'rgba(110,84,48,.13)'; for (const k of [4, 7]) { c.beginPath(); pen(c, edge(r, [0, 2], [w, 2], 'worn'), k * 1.8, k, 1, 1); pen(c, edge(r, [2, 0], [2, h], 'worn'), k, k, 1, 1); c.fill(); } c.restore();
    line(c, r, [1, 3], [w - 2, 2.4], 1.3); line(c, r, [w - 2, 1.6], [w - 2.6, h - 2], .7); line(c, r, [w - 1, h - 3], [2, h - 2.4], .8); line(c, r, [2.4, h - 1], [2, 2], 1.2); grain(c, .7);
  },
  select(c, w, h, r) { ART.field(c, w, h, r); const x = w - 21, y = h / 2; ink(c, [[x - 6, y - 3], [x - 2, y + 1.6], [x, y + 3.4]], 1.7, INK, .5, .9); ink(c, [[x, y + 3.6], [x + 2.6, y + .6], [x + 6.4, y - 3.4]], 1.5, INK, .9, .3); },
  slip(c, w, h, r) { sheetOfPaper(c, r, 4, 3, w - 9, h - 10, { edges: ['cut', 'torn', 'cut', 'torn'], tint: [250, 242, 218, .4] }); grain(c, .8); },
  /** A loose sheet with a torn foot. */
  paper(c, w, h, r) { sheetOfPaper(c, r, 4, 3, w - 9, h - 11, { edges: ['worn', 'cut', 'torn', 'cut'] }); grain(c, .8); },
  card(c, w, h, r) { sheetOfPaper(c, r, 4, 3, w - 9, h - 10, { edges: 'worn' }); grain(c, .8); },
  /** The same, with a drawn border and leaves in the corners. */
  panel(c, w, h, r) { sheetOfPaper(c, r, 4, 3, w - 9, h - 10, { edges: 'worn' }); frame(c, r, 11, 10, w - 23, h - 24, { corners: w > 150 && h > 110 }); grain(c, .8); },
  /** A night coloured panel with a pale pen line: for light text. */
  night(c, w, h, r) {
    const P = [edge(r, [3, 3], [w - 3, 3], 'worn'), edge(r, [w - 3, 3], [w - 3, h - 4], 'worn'), edge(r, [w - 3, h - 4], [3, h - 4], 'worn'), edge(r, [3, h - 4], [3, 3], 'worn')].flat();
    poly(c, P); c.fillStyle = '#16343b'; c.fill(); c.save(); poly(c, P); c.clip(); blooms(c, r, 0, 0, w, h, [[36, 78, 78], [14, 38, 46], [48, 84, 76], [22, 50, 60]], 24, .3); c.restore(); ink(c, [...P, P[0]], 1.6, '#0c1c20', .8, .8); frame(c, r, 9, 9, w - 18, h - 19, { col: 'rgba(233,218,172,.75)', gap: 3.5, w1: .8, w2: .4 }); grain(c, 1);
  },
  rule(c, w, h, r, ln) { line(c, r, [1, h / 2], [w - 1, h / 2 + r.pm(1)], 1, ln, 1.2, .8); if (w > 90) { const x = w * r.in(.44, .56); line(c, r, [x - 26, h / 2 + 2.4], [x + 30, h / 2 + 2], .6, ln, 1); } },
  /** A rule that turns into a sprig in the middle. */
  'rule-sprig'(c, w, h, r, ln) {
    const y = h / 2, m = w / 2 + r.pm(8), L = min(46, w * .3); line(c, r, [2, y], [m - L - 5, y + r.pm(1)], 1, ln, 1.1); line(c, r, [m + L + 5, y], [w - 2, y + r.pm(1)], 1, ln, 1.1);
    for (const k of [-1, 1]) sprig(c, r, [[m + k * 2, y + 1], [m + k * L * .35, y - 2.4], [m + k * L * .7, y + 1.4], [m + k * L, y - .6]], 9, 9, { line: ln }); shape(c, r, ring(m, y, 2.6, 2.8, 7, 0, r, .12), C.rose, .8);
  },
  under(c, w, h, r, ln) { line(c, r, [0, h - 4], [w, h - 3.4], 1.1, ln, 1.2, .7); line(c, r, [w * .06, h - 1.6], [w * .62, h - 1.4], .5, ln, .8); },
  cross(c, w, h, r, ln) { const x = w / 2, y = h / 2; ink(c, [[x - 8, y - 7.6], [x - 1, y - .4], [x + 8, y + 7.4]], 2.4, ln, .5, .3); ink(c, [[x + 7.6, y - 8.4], [x + .6, y + .4], [x - 7.4, y + 8]], 2, ln, .4, .6); },
};
/* ---------- dressing elements ---------- */
const dressed = new WeakMap();
let watch = null;
/** Painting takes a while: whatever is out of sight, and big sheets low on the screen, wait their turn as plain paper. */
const BIG = 9e4, waiting = new Set();
let turn = 0, brush = null; // brush: the one being painted now, as { e, g }
const below = e => e.getBoundingClientRect().top > innerHeight;
/** What she can already see comes first, as soon as nothing slides. The rest waits for calm. */
function nextSheet() {
  turn = 0; if (isGliding()) { turn = setTimeout(nextSheet, 60); return; }
  for (const start = clock(); clock() - start < 8;) {
    if (!brush) {
      let e = null; for (const x of waiting) { if (!x.isConnected) waiting.delete(x); else if (!x.closest('.aside,.panel[aria-hidden]') && !below(x)) { e = x; break; } }
      if (!e) { if (!waiting.size) return; if (!isCalm()) { turn = setTimeout(nextSheet, 80); return; } [e] = waiting; }
      waiting.delete(e); brush = { e, g: fitting(e, true) };
    }
    if (brush.g.next().done) brush = null;
  }
  if ((brush || waiting.size) && !turn) turn = setTimeout(nextSheet, 10);
}
const fit = e => drain(fitting(e));
/** A few small things may be painted the moment they appear. Once that adds up, the rest follow in their turn. */
const ALLOWANCE = 30; let spent = 0, spentAt = 0;
const tooMuch = area => { if (clock() - spentAt > 40) spent = 0; return spent > ALLOWANCE || area > BIG; };
function* fitting(e, now = false) {
  const o = dressed.get(e); let w = e.offsetWidth, h = e.offsetHeight; if (!o || !w || !h) return;
  const s = o.step || (e.tagName === 'TEXTAREA' ? 24 : 4); w = max(s, round(w / s) * s); h = max(2, round(h / 2) * 2); if (s > 4) h = round(h / s) * s;
  const ln = (getComputedStyle(e).getPropertyValue('--line-ink') || INK).trim(), name = typeof o.art === 'function' ? o.art(e) : o.art, id = `${name}|${w}|${h}|${ln}|${o.seed}`;
  if (id === o.id) return;
  const lined = ['rule', 'rule-sprig', 'under', 'cross'].includes(name), key = (o.key || 'ui:') + name + (lined ? ln : '');
  if (!now && !o.id && !pictured(key, w, h, o.seed) && (e.closest('.aside,.panel[aria-hidden]') || tooMuch(w * h) || below(e))) { if (e.matches('.on-paper') || !lined && !e.closest('.sheet-page,.on-night')) e.style.backgroundColor = 'var(--paper)'; waiting.add(e); if (e.closest('.shade') && !below(e)) { clearTimeout(turn); turn = setTimeout(nextSheet, 0); } turn = turn || setTimeout(nextSheet, 120); return; }
  waiting.delete(e); o.id = id; const start = clock(), had = pictured(key, w, h, o.seed);
  const art = yield* pictureSlowly(key, w, h, (c, a, b, r) => (o.draw || ART[name])(c, a, b, r, ln), o.seed);
  if (!now && !had) { spentAt = clock(); spent += spentAt - start; }
  if (o.id !== id) return; // it changed meanwhile, and has been seen to
  e.style.backgroundColor = '';
  if (art === NONE) { if (!lined && !e.matches('.on-night')) e.style.backgroundColor = 'var(--paper)'; } else e.style.backgroundImage = `url(${art})`;
}
/** Paints at once whatever inside box is on the screen and still waiting. */
export function hurry(box) {
  if (brush && box.contains(brush.e)) { drain(brush.g); brush = null; }
  for (const e of [...waiting]) if (box.contains(e) && !below(e)) { waiting.delete(e); drain(fitting(e, true)); }
}
/** Is anything inside box still waiting for its paint? */
export const unpainted = box => !!brush && box.contains(brush.e) || [...waiting].some(e => box.contains(e));
/**
 * Paints an element's background to its real size, and again if that changes. art is a name in ART, or your own
 * (c, w, h, r, line) with a key. Same art, size and seed share one picture, so give few seeds (say 1 to 4) in long lists.
 */
export function dress(e, art, { seed = 1, key, step } = {}) {
  const own = typeof art === 'function';
  if (own && !key) throw new Error('dress: your own drawing needs a key');
  return put(e, { art: own ? key : art, draw: own ? art : null, key: own ? 'own:' : null, seed, step });
}
function put(e, o) {
  if (!watch) watch = new ResizeObserver(L => { for (const x of L) fit(x.target); });
  dressed.set(e, o); e.classList.add('drawn'); watch.observe(e); fit(e); return e;
}
/** Is there room for leaves either side of her words? */
function roomy(e) { const g = document.createRange(); g.selectNodeContents(e); return e.offsetWidth - g.getBoundingClientRect().width > 78; }
let nth = 0;
/** For ui.js: shared controls dress themselves. */
export function dressControl(e) {
  const t = e.tagName, L = e.classList, kind = x => x.classList.contains('danger') ? 'label-danger' : x.classList.contains('soft') ? 'label-soft' : roomy(x) ? 'label-leaf' : 'label';
  let art = null;
  if (L.contains('btn')) art = kind; else if (L.contains('x')) art = 'cross';
  else if (t === 'TEXTAREA' || t === 'INPUT' && !/^(checkbox|radio|range|file|hidden)$/.test(e.type)) art = 'field'; else if (t === 'SELECT') art = 'select'; else if (t === 'HR') art = L.contains('sprig') ? 'rule-sprig' : 'rule';
  if (!art || e.hasAttribute('data-plain')) return;
put(e, { art, seed: 1 + (e.textContent.length || nth++) % 3 });
}

/* ---------- the book itself: paper, ground and tab strip ---------- */
/** Lays the shared paper into CSS as --paper-art, and the torn head of a sheet as --tear-art. */
export function layShared() {
  const root = document.documentElement.style;
  if (!root.getPropertyValue('--focus-art')) { // these two are the same at every size of screen
    const [e, c] = canvas(512, 512, 2);
    c.drawImage(paperTile(), 0, 0, 512, 512); grain(c, .8);
    e.toBlob(b => { if (b) root.setProperty('--paper-art', `url(${URL.createObjectURL(b)})`); e.width = e.height = 0; }, 'image/jpeg', .86);
    root.setProperty('--focus-art', focusFrame());
  }
  const w = min(620, max(320, innerWidth));
  for (const k of [0, 1]) root.setProperty(k ? '--tear-art-2' : '--tear-art', `url(${picture('ui:tear' + k, w, 22, (c, w, h) => { // two, for a sheet on a sheet
    const E = []; for (let x = -4; x <= w + 4; x += 2.5) E.push([x, 9 + (N(x * 1.1, 12 + k * 80) - .5) * 11 + (N(x * 7, 60 + k * 9) - .5) * 3]);
    const under = dy => poly(c, [[-4, h + 4], ...E.map(p => [p[0], p[1] + dy + (N(p[0] * 3, dy * 30 + 50) - .5) * 3]), [w + 4, h + 4]]);
    c.fillStyle = 'rgba(6,18,20,.3)'; under(-3); c.fill(); c.fillStyle = '#a99f7c'; under(-1); c.fill(); c.fillStyle = '#f7efd6'; under(.6); c.fill(); c.save(); under(3.4); c.clip(); layPaper(c, 0, -512 + h, w, 512); c.restore();
    c.fillStyle = 'rgba(60,40,24,.6)'; c.beginPath(); pen(c, spline(E.filter((_, i) => i % 3 === 0).map(p => [p[0], p[1] + 3.6]), 3), .7, 3); c.fill(); grain(c, .8);
  })})`);
}
/** A rough pen frame for whatever has the focus, stretched round it as a border image. */
function focusFrame() {
  const [e, c] = canvas(96, 96, 2), r = dice(4), col = '#c4515a';
  for (const [g, w] of [[4, 2.4], [8, 1]]) { const K = [[g, g], [96 - g, g], [96 - g, 96 - g], [g, 96 - g]]; K.forEach((p, i) => { const q = K[(i + 1) % 4]; c.fillStyle = col; c.beginPath(); pen(c, edge(r, p, q, 'cut'), w, i * 9, .8, .8); c.fill(); }); }
  return `url(${e.toDataURL()})`;
}
const NIGHT = ramp([0, '#122b33'], [.25, '#18383f'], [.55, '#22494b'], [.78, '#2b5350'], [.92, '#4a5350'], [1, '#5a4d4f']);
let duskWork = null;
/** The dusk behind the inside screens, painted once on one still canvas: when all is calm, or at once if now is set. */
export function ground(host, now = false) {
  if (!duskWork || !now) { // the size may have changed: begin again
    if (duskWork) duskWork.stop(); const heard = duskWork ? duskWork.heard : [];
    duskWork = patient((function* () { yield* duskGround(host); duskWork = null; heard.forEach(f => f()); })(), () => false); duskWork.heard = heard;
  }
  const job = duskWork, done = new Promise(ok => job.heard.push(ok)); if (now) job.finish(); return done;
}
function* duskGround(host) {
  const w = max(320, innerWidth), h = max(480, innerHeight), old = host.firstChild; if (old && +old.dataset.w === w && abs(old.dataset.h - h) < 130) return;
  const low = document.createElement('canvas'), f = min(1, Math.sqrt(4.2e5 / (w * h))), W = low.width = ceil(w * f), H = low.height = ceil(h * f), l = low.getContext('2d'), im = l.createImageData(W, H), D = im.data, r = dice(1911);
  const hill = x => h * .86 + (N(x * .5 + 60, 30) - .5) * 60, pool = [[.16, .3, 60], [.86, .2, 48], [.6, .58, 80], [.1, .74, 50], [.92, .7, 40]].map(b => [b[0] * w, b[1] * h, b[2]]);
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    const x = i / f, y = j / f, n = N(x * .62 + 11, y * .62), m = N(x * .7 + 150, y * .7 + 90), A = NIGHT((y + (n - .5) * 110) / h); let R = A[0], G = A[1], B = A[2], v = 1;
    const a = N(x * .5 + n * 34 + y * .3, y * .8 + 70) * .8 + N(x * 1.3 + 9, y * 1.3 + m * 20) * .2 - .56, b = N(x * .45 + 90 + m * 34, y * .75 + 20) - .57;
    if (a > 0) { const t = .1 + exp(-a * 130) * .1; R += (108 - R) * t; G += (142 - G) * t; B += (128 - B) * t; }
    if (b > 0) { const t = .13 + exp(-b * 120) * .13; R += (12 - R) * t; G += (34 - G) * t; B += (42 - B) * t; }
    for (const p of pool) { const dx = x - p[0], dy = y - p[1], d = Math.sqrt(dx * dx * .7 + dy * dy * 1.3) - p[2] * (m * 1.5 + (N(x * 1.9 + 33, y * 1.9) - .5) * .9); if (d < 0) { const t = .04 + exp(d / 2.6) * .11; R += (120 - R) * t; G += (156 - G) * t; B += (142 - B) * t; } else if (d < 6) v -= exp(-d / 1.8) * .12; }
    const q = y - hill(x) + (N(x * 9, 4) - .5) * 5; if (q > 0) { const t = clamp(.8 - q / 150) + exp(-q / 1.4) * .15; R += (20 - R) * t; G += (46 - G) * t; B += (50 - B) * t; }
    v += (N(x * 2.6 + 9, y * 2.6) - .5) * .16 + (m - .5) * .14 - .07; D[k] = R * v; D[k + 1] = G * v; D[k + 2] = B * v; D[k + 3] = 255; if (i === W - 1 && j % 24 === 23) yield;
  }
  l.putImageData(im, 0, 0); yield;
  const [e, c] = canvas(w, h, min(2, devicePixelRatio || 1, Math.sqrt(2.4e6 / (w * h)))); e.dataset.w = w; e.dataset.h = h; c.drawImage(low, 0, 0, w, h); low.width = 0;
  c.fillStyle = 'rgba(246,234,196,.7)'; for (let i = 0; i < 26; i++) { const x = r() * w, y = r() * r() * h * .42, s = r.in(.4, 1); blob(c, ring(x, y, s, s, 5, 0, r, .4)); c.fill(); }
  const S = [[.62, .05], [.66, .075], [.7, .06], [.68, .035], [.74, .105], [.8, .13], [.86, .118], [.9, .09], [.93, .055]].map(p => [p[0] * w, p[1] * h + 6]); S.forEach((p, i) => { if (i > 1 && i !== 4) ink(c, [S[i - 1], p], .4, 'rgba(246,234,196,.4)'); for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .1; ink(c, [p, [p[0] + cos(a) * 3, p[1] + sin(a) * 3]], .9, 'rgba(250,238,204,.75)', 1, .05); } });
  // a little of the tree, hanging into the margins
  for (const [x, l, d] of [[-4, .34, 1], [7, .2, 1], [17, .1, .6], [w + 3, .4, -1], [w - 8, .24, -1], [w - 17, .13, -.6], [w - 29, .06, -1]]) { const L = l * h * r.in(.9, 1.1); sprig(c, r, [[x, -8], [x + d * 5 + r.pm(3), L * .4], [x + d * 2, L * .75], [x + d * 7 + r.pm(4), L]], round(L / 7), 13, { col: () => LEAF(r.in(.12, .46)), line: '#10282a' }); yield; }
  grain(c, 1.2); yield; if (old) { old.width = 0; old.remove(); } host.append(e);
}
const ICON = {
  tree(c, r) {
    for (const k of [-1, 1]) ink(c, [[15 + k * 1.6, 28], [15 + k * .8, 20], [15 + k * 1.6, 12], [15 + k * 5, 7]], 1.5, INK, .9, .3); ink(c, [[11, 28.4], [15, 27.4], [20, 28.6]], 1);
    for (const [x, y, d, l] of [[15, 6, -1, 13], [15, 5, 1, 15], [13, 7, -1, 18], [17, 7, 1, 18], [11, 9, -1, 13], [19, 9, 1, 13], [15, 8, -.4, 8]]) sprig(c, r, [[x - d * 2, y], [x + d * 4, y - 1.6], [x + d * 7.5, y + 4], [x + d * 8, y + l]], 5, 4.6, { col: () => LEAF(r.in(.42, .72)), line: '#33452c' });
  },
  books(c, r) {
    wash(c, [[2, 8], [8, 5.6], [15, 9], [22, 5.6], [28, 8], [28, 24], [22, 22], [15, 25.6], [8, 22], [2, 24]], [246, 234, 200], 1, 2, .4, r); wash(c, [[2, 8], [8, 5.6], [15, 9], [15, 25.6], [8, 22], [2, 24]], [178, 110, 92], .35, 2, .6, r);
    for (const k of [-1, 1]) { const X = v => 15 + k * v; ink(c, [[15, 9], [X(6), 5.6], [X(13), 8]], 1.1, INK, .8, .8); ink(c, [[X(13), 8], [X(13.3), 16], [X(13), 24]], 1.2, INK, .8, .8); ink(c, [[15, 25.6], [X(6), 21.8], [X(13), 24]], 1.3, INK, .8, .8); ink(c, [[15, 27.6], [X(7), 24.4], [X(14), 26.4]], .7); for (let i = 0; i < 4; i++) ink(c, [[X(2.6), 12.6 + i * 2.8], [X(6), 10.6 + i * 2.8], [X(r.in(9, 11.4)), 11.6 + i * 2.8]], .5); } ink(c, [[15, 9], [15.4, 17], [15, 26]], 1.2);
  },
  quotes(c, r) {
    const P = [[9, 20], [9, 13], [15, 6], [27, 2], [25, 9], [22, 13], [19.6, 13.4], [19.4, 16], [14, 20]]; wash(c, P, [238, 226, 194], 1, 2, .4, r); wash(c, [[9, 20], [15, 13], [26, 3], [25, 9], [19, 16], [14, 20]], [104, 140, 126], .55, 2, .6, r); ink(c, [...P, P[0]], .9, INK, .8, .8); ink(c, [[27, 2], [17, 11], [9, 20], [4.6, 27]], 1.2, INK, .3, .5);
    for (let i = 0; i < 9; i++) { const t = i / 9, x = 11 + t * 13, y = 18 - t * 13.4; ink(c, [[x, y], [x + 1.4, y + .2], [x + 3, y + 1.6]], .42); ink(c, [[x, y], [x - .6, y - 1.6], [x + .3, y - 3.4]], .42); } ink(c, [[2, 28.4], [8, 27.2], [13, 28.8], [19, 27.4], [26, 28.2]], .9);
  },
  stars(c, r) {
    const P = [[19, 3], [11, 5], [6, 12], [7, 20], [13, 26], [21, 26], [25, 22], [18, 21], [13.4, 15], [14, 8]]; wash(c, P, [240, 206, 128], 1, 2, .4, r); ink(c, [...P, P[0]], 1.1, INK, .8, .8); for (let i = 0; i < 12; i++) { const a = 1.9 + i * .16; ink(c, [[17 + cos(a) * 9.6, 15 + sin(a) * 10], [17 + cos(a + .1) * 6.8, 15 + sin(a + .1) * 7.4]], .4); }
    for (const [x, y, s] of [[23, 11, 4.6], [27.6, 4.6, 2.6], [27, 17.6, 1.9]]) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .12; ink(c, [[x - cos(a) * .4, y], [x + cos(a) * s * .5, y + sin(a) * s * .5], [x + cos(a) * s, y + sin(a) * s]], 1.1, INK, 1, .05); }
  },
};
/** The strip of bare paper at the foot of the page, and its four drawings. */
export function tabStrip(bar) {
  const w = bar.offsetWidth, h = bar.offsetHeight; if (!w || bar.dataset.at === `${w},${h}`) return; bar.dataset.at = `${w},${h}`;
  const r = dice(12), up = 18, [e, c] = canvas(w, h + up), E = []; e.className = 'tab-strip'; c.translate(0, up);
  for (let x = -14; x <= w + 14; x += 3) E.push([x, -5 + (N(x * 1.1, 12) - .5) * 10 + (N(x * 7, 60) - .5) * 3]);
  const under = (dy, col) => { poly(c, [[-14, h + 14], ...E.map(p => [p[0], p[1] + dy + (N(p[0] * 3, dy * 30 + 99) - .5) * 3]), [w + 14, h + 14]]); c.fillStyle = col; c.fill(); };
  under(-3, 'rgba(12,30,34,.55)'); under(-1, '#5f7168'); under(1.4, '#a99f7c'); under(3.6, '#d9c79c');
  c.save(); c.globalCompositeOperation = 'source-atop'; blooms(c, r, 0, 8, w, h, [[232, 216, 174], [198, 178, 132], [214, 190, 144], [186, 178, 142]], 40, .16);
  for (let i = 0; i < 9; i++) wash(c, ring(r.in(0, w), -3, r.in(6, 18), r.in(3, 8), 8, 0, r, .4), [92, 118, 106], .22, 2, 2, r);      // paint that ran over
  c.restore(); c.fillStyle = 'rgba(60,40,24,.6)'; c.beginPath(); pen(c, spline(E.filter((_, i) => i % 3 === 0).map(p => [p[0], p[1] + 4.2]), 3), .5, 3); c.fill();
  c.fillStyle = 'rgba(80,56,34,.35)'; for (let i = 0; i < 14; i++) { const z = r.in(.3, 1.1); blob(c, ring(r.in(0, w), r.in(8, h), z, z, 6, 0, r, .4)); c.fill(); } grain(c, 1.2);
  const old = bar.querySelector('.tab-strip'); if (old) { old.width = 0; old.remove(); } bar.prepend(e);
  bar.querySelectorAll('button').forEach((b, n) => {
    const i = b.querySelector('i'); if (i.firstChild) return; const [on, a] = canvas(46, 46), [pic, p] = canvas(46, 46); on.className = 'tab-on'; a.translate(8, 8); p.translate(8, 8);
    wash(a, ring(15, 15, 19, 16.5, 8, n, dice(n + 5), .14), [142, 164, 92], .42, 3, 2.4, dice(n + 3)); grain(a, .8); ICON[b.dataset.tab](p, dice((n + 4) * 77)); grain(p, .6); i.append(on, pic);
  });
}

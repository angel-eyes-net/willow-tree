// Willow, as a plate from an old gift book: ink over layered washes.
// Drawing happens in a space 390 wide where y runs down to about 784, just above the tab bar.
// Every part is painted once on its own canvas, then moved only by cheap transforms.
// `createScene` at the foot of this file puts the parts together; js/tree.js uses it.
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, atan2, floor, exp, PI } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const MOON = { x: 291, y: 192, r: 53 }, HORIZON = 523, INK = '#17110d';

export function dice(seed) {
  const r = () => {
    seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  r.in = (a, b) => a + (b - a) * r();
  r.pm = a => (r() - r()) * a;               // clustered about zero
  r.pick = a => a[floor(r() * a.length)];
  return r;
}

/* ---------- pigment noise ---------- */
const NS = 256;
let NF = null, NG = null;
function makeNoise() {
  if (NF) return;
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
/** Smooth cloudy noise, 0..1, repeating every 256. */
function N(x, y) {
  x += 25600; y += 25600;
  const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi;
  const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
  const a = NF[y0 + x0], b = NF[y0 + x1], c = NF[y1 + x0], d = NF[y1 + x1];
  return a + (b - a) * fx + (c - a + (a - b - c + d) * fx) * fy;
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
/** A colour ramp looked up by 0..1. */
function ramp(...stops) {
  const n = 255, out = [], s = stops.map(([t, c]) => [t, hex(c)]);
  for (let i = 0; i <= n; i++) {
    const t = i / n; let k = 1;
    while (k < s.length - 1 && s[k][0] < t) k++;
    out.push(mix(s[k - 1][1], s[k][1], clamp((t - s[k - 1][0]) / (s[k][0] - s[k - 1][0]))));
  }
  return t => out[clamp(t) * n | 0];
}
const SKY = ramp([0, '#142c33'], [.18, '#1c3c43'], [.42, '#33605f'], [.62, '#648a7c'], [.76, '#a9a988'], [.87, '#d9ae8c'], [.95, '#d99a86'], [1, '#c98c80']);
const LAKE = ramp([0, '#d8a58c'], [.1, '#bb9885'], [.24, '#839a8e'], [.42, '#4f7f7a'], [.62, '#34696b'], [.85, '#275660'], [1, '#1f4954']);
const BARK = ramp([0, '#121a1b'], [.2, '#262724'], [.4, '#46402f'], [.6, '#7a6b49'], [.8, '#c0a672'], [1, '#f6e4b4']);
const LEAF = ramp([0, '#14302f'], [.2, '#214740'], [.4, '#3b6650'], [.58, '#648a5a'], [.76, '#9bb070'], [.9, '#cdd396'], [1, '#f2ecbd']);

/* ---------- the pen ---------- */
/** Smooth curve through points of any dimension, sampled about every `step`. */
function spline(P, step = 3) {
  const out = [], n = P.length, D = P[0].length;
  for (let i = 0; i < n - 1; i++) {
    const a = P[max(0, i - 1)], b = P[i], c = P[i + 1], d = P[min(n - 1, i + 2)];
    const k = max(1, Math.ceil(hypot(c[0] - b[0], c[1] - b[1]) / step));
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
function pen(c, P, w, o = 0, from = .25, to = .1) {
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
export function ink(c, P, w, col = INK, from, to) { makeNoise(); c.fillStyle = col; c.beginPath(); pen(c, P.length > 2 ? spline(P, 2) : P, w, P[0][0], from, to); c.fill(); }
/** A closed shape through points, with a slightly unsteady edge. */
function blob(c, P, wob = 0) {
  let a = 1e9, b = -1e9, e = 1e9, d = -1e9; for (const p of P) { a = min(a, p[0]); b = max(b, p[0]); e = min(e, p[1]); d = max(d, p[1]); }
  const Q = [P[P.length - 1], ...P, P[0], P[1]], z = clamp((b - a + d - e) / 22, .35, 2.5), all = spline(Q, z); let S = all;
  { const same = (u, v) => abs(u[0] - v[0]) < 1e-9 && abs(u[1] - v[1]) < 1e-9; let i = 0, j = all.length - 1; while (i < j && !same(all[i], P[0])) i++; while (j > i && !same(all[j], P[0])) j--; if (j > i) S = all.slice(i, j); }
  c.beginPath();
  S.forEach((p, i) => { const x = p[0] + (N(p[0] * 7, p[1] * 7) - .5) * wob, y = p[1] + (N(p[1] * 7 + 90, p[0] * 7) - .5) * wob; i ? c.lineTo(x, y) : c.moveTo(x, y); });
  c.closePath(); return S;
}
/** Layered glazes: the same shape laid down a few times, never quite in register, pooling at the edge. */
function wash(c, P, col, a = .5, n = 3, slip = 1.4, r = Math.random) {
  for (let i = 0; i < n; i++) {
    blob(c, P.map(p => [p[0] + (r() - .5) * slip * 2, p[1] + (r() - .5) * slip * 2]), slip * 2);
    c.fillStyle = rgb(col, a / n * 1.4); c.fill();
  }
  c.strokeStyle = rgb(mix(col, [12, 18, 20], .5), a * .5); c.lineWidth = .5; c.stroke();
}
const ring = (x, y, rx, ry, n = 9, rot = 0, r = null, j = 0) => Array.from({ length: n }, (_, i) => {
  const a = i / n * TAU, k = 1 + (r ? r.pm(j) : 0), X = cos(a) * rx * k, Y = sin(a) * ry * k;
  return [x + X * cos(rot) - Y * sin(rot), y + X * sin(rot) + Y * cos(rot)];
});
function hatch(c, r, x, y, w, h, n, ang, len, thick, inside = () => true) {
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = x + r() * w, b = y + r() * h; if (!inside(a, b)) continue;
    const l = len * r.in(.5, 1.3), g = ang + r.pm(.25);
    pen(c, [[a, b], [a + cos(g) * l * .5 + r.pm(.6), b + sin(g) * l * .5 + r.pm(.6)], [a + cos(g) * l, b + sin(g) * l]], thick * r.in(.6, 1.4), i);
  }
  c.fill();
}

/* ---------- limbs: roots, trunk and branches are all twisting cords ---------- */
function limb(c, P, r, o = {}) {
  const n = P.length, nx = [], ny = [], lit = o.lit ?? 1, detail = o.detail ?? 1;
  for (let i = 0; i < n; i++) {
    const a = P[max(0, i - 1)], b = P[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1;
    nx.push(-(b[1] - a[1]) / l); ny.push((b[0] - a[0]) / l);
  }
  const s = r() * 200;
  const at = (i, u) => {
    const p = P[i], k = p[2] * u * (1 + (N(i * 3.1 + s, u * 14 + 40) - .5) * .38);
    return [p[0] + nx[i] * k, p[1] + ny[i] * k];
  };
  const edge = (u, a = 0, b = n - 1) => { const q = []; for (let i = a; i <= b; i++) q.push(at(i, u)); return q; };
  // shadowed underpainting
  const L = edge(1.08), R = edge(-1.08).reverse();
  c.fillStyle = INK; c.beginPath(); L.concat(R).forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill();
  // brush strokes laid along the form, lit by the moon
  const rmax = P.reduce((m, p) => max(m, p[2]), 0), K = max(2, min(9, Math.ceil(rmax * .95)));
  for (let k = 0; k < K; k++) {
    let i = 0;
    while (i < n - 1) {
      const e = min(n - 1, i + 2 + floor(r() * 5)), m = (i + e) >> 1, p = P[m];
      const u0 = -1 + 2 * k / K, u1 = u0 + 2 / K, uc = (u0 + u1) / 2;
      let lx = MOON.x + 26 - p[0], ly = MOON.y - 40 - p[1]; const ll = hypot(lx, ly) || 1; lx /= ll; ly /= ll;
      const side = (nx[m] * lx + ny[m] * ly) * uc;                         // -1..1 across the form
      const near = exp(-ll / 330), glow = o.shade ? o.shade(p[0], p[1]) : 1;
      let v = .33 + side * .5 + (N(p[0] * 2.3 + k * 17, p[1] * 1.1 + s) - .5) * .5 + near * .15;
      if (side > .5) v += .16;
      v *= lit * glow;
      const C = BARK(v), warm = N(p[0] * .9 + 50, p[1] * .9 + s);
      c.fillStyle = rgb(warm > .62 ? mix(C, [70, 106, 82], .34) : warm < .32 ? mix(C, [140, 84, 66], .22) : C, .94);
      c.beginPath();
      const A = edge(u0 - .04, i, min(n - 1, e + 1)), B = edge(u1 + .04, i, min(n - 1, e + 1)).reverse();
      A.concat(B).forEach((q, j) => j ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill();
      i = e;
    }
  }
  // pen: contours, then broken bark lines that follow the twist, then short hatching in the shade
  c.fillStyle = INK; c.beginPath();
  for (const u of [1.03, -1.03]) {
    let i = 0;
    while (i < n - 2) { const e = min(n - 1, i + 8 + floor(r() * 22)); pen(c, edge(u, i, e), min(1.5, .55 + rmax * .1) * r.in(.6, 1.3), i, .4, .3); i = e - 1 + floor(r() * 2); }
  }
  const lines = detail * rmax * n * .035;
  for (let q = 0; q < lines; q++) {
    const a = floor(r() * (n - 4)), e = min(n - 1, a + 4 + floor(r() * r() * 26)), u = r.in(-.92, .92); if (P[a][2] < 1.5) continue;
    const S = []; for (let i = a; i <= e; i++) S.push(at(i, clamp(u + (N(i * 6 + q * 31, s) - .5) * .5, -1, 1)));
    pen(c, S, r.in(.25, .85), q);
  }
  for (let q = 0; q < lines * 2.4; q++) {
    const a = floor(r() * n), p = P[a]; if (p[2] < 2) continue;
    const sg = nx[a] * (MOON.x - p[0]) + ny[a] * (MOON.y - p[1]) > 0 ? -1 : 1, u = r.in(.25, .95) * sg, l = r.in(.18, .5) * sg, a2 = min(n - 1, a + 1);
    pen(c, [at(a, u), at(a2, u - l * .5), at(a2, u - l)], r.in(.2, .5), q, .8, .1);
  }
  c.fill();
  // a few scratches of body colour on the lit side
  c.fillStyle = 'rgba(250,232,186,.72)'; c.beginPath();
  for (let q = 0; q < lines * .55 * lit; q++) {
    const a = floor(r() * (n - 3)), p = P[a]; if (p[2] < 1.2 || (o.shade && o.shade(p[0], p[1]) < .7)) continue;
    const sg = nx[a] * (MOON.x + 20 - p[0]) + ny[a] * (MOON.y - 40 - p[1]) > 0 ? 1 : -1;
    pen(c, edge(sg * r.in(.55, .95), a, min(n - 1, a + 2 + floor(r() * 9))), r.in(.25, .7), q);
  }
  c.fill();
}
function knot(c, r, x, y, s) {
  c.fillStyle = 'rgba(16,14,12,.8)'; blob(c, ring(x, y, s * .5, s * .8, 8, r.pm(.5), r, .3), 1); c.fill();
  for (let i = 1; i < 5; i++) {
    const a0 = r() * TAU, P = []; for (let k = 0; k <= 12; k++) { const a = a0 + k / 12 * r.in(3.6, 5.8); P.push([x + cos(a) * s * (.5 + i * .26 + r.pm(.05)), y + sin(a) * s * (.85 + i * .34)]); }
    ink(c, P, r.in(.4, .9), i % 3 == 2 ? 'rgba(222,196,140,.55)' : INK);
  }
}

/* ---------- foliage ---------- */
function willowLeaf(c, x, y, a, l, w, bend) {
  const ca = cos(a), sa = sin(a), px = -sa, py = ca;
  c.moveTo(x, y);
  c.quadraticCurveTo(x + ca * l * .35 + px * (w + bend), y + sa * l * .35 + py * (w + bend), x + ca * l + px * bend * .4, y + sa * l + py * bend * .4);
  c.quadraticCurveTo(x + ca * l * .4 + px * (bend - w), y + sa * l * .4 + py * (bend - w), x, y);
}
// how far down the curtain falls at each x: parted in the middle, ragged at the ends
const FALL = [[-30, 500], [8, 560], [34, 628], [58, 580], [84, 610], [108, 540], [128, 450], [150, 372], [178, 350], [206, 362], [232, 408], [256, 470], [284, 520], [312, 590], [340, 548], [366, 600], [400, 520]];
const fallAt = x => { let i = 1; while (i < FALL.length - 1 && FALL[i][0] < x) i++; const a = FALL[i - 1], b = FALL[i]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };

/** A lock of fronds that leave the bough together and part as they fall. */
function lock(r, x, y, dir, o = {}) {
  const n = o.n || 4 + floor(r() * 5), out = [], up = r.in(-.9, .15), turn = r.in(13, 30), seed = r() * 200;
  const end = o.end ?? (y + max(26, (fallAt(x + dir * 22) - y) * r.in(.72, 1.05)));
  for (let i = 0; i < n; i++) {
    const u = n > 1 ? i / (n - 1) * 2 - 1 : 0, a0 = dir > 0 ? up + r.pm(.35) : PI - up + r.pm(.35);
    const T = turn * r.in(.6, 1.35) * (1 + dir * u * .25) * clamp((dir < 0 ? x : 390 - x) / 95 + .1, .25, 1), e = end - abs(u) * r() * 60 * (end - y) / 260 - r() * 46 * (end - y) / 260;
    let px = x + u * 2.5, py = y + r.pm(2), s = 0; const P = [[px, py]];
    const lean = u * .045 + r.pm(.05);
    while (py < e && s < 520) {
      s += 4; const k = exp(-s / T), down = PI / 2 - lean + (N(s * .35 + i * 5 + seed, seed) - .5) * .42 * (1 - k) - dir * .22 * exp(-s / 120) * clamp(((dir < 0 ? px : 390 - px) - 6) / 60, -.5, 1);
      const a = lerp(down, a0, k); px += cos(a) * 4; py += sin(a) * 4; P.push([px, py]);
    }
    // the outermost fronds turn in a little, so the tree never touches the edge of the page
    const e2 = 26 + (i * 37 + floor(seed)) % 31, near = 46 + (i * 23 + floor(seed * 3)) % 47;
    for (const p of P) { if (p[0] < near) p[0] = near - e2 * (1 - exp((p[0] - near) / e2)); else if (p[0] > 390 - near) p[0] = 390 - near + e2 * (1 - exp((390 - near - p[0]) / e2)); }
    // and those furthest out are the shortest, so the curtain has a ragged, rounded hem
    const rim = min(P[P.length - 1][0], 390 - P[P.length - 1][0]), keep = 1 - smooth(64, 22, rim) * (.14 + .44 * ((i * 61 + floor(seed * 7)) % 10) / 10);
    P.length = min(P.length, max(6, floor(P.length * keep))); s = P.length * 4 - 4;
    out.push({ P, u, len: s, seed: floor(seed * 1000) + i * 977 });
  }
  return { F: out, x, y, dir, seed, tone: r.pm(.2) };
}
// How the tree fills out: fronds shown, how far they have come down, and leaves on them, for each stage of growth.
const STAGES = [0, 3, 10, 28, 60];
const SHOWN = [.34, .54, .84, 1.08, 1.3], LONG = [.66, .8, .95, 1, 1], DENSE = [.7, .8, .96, 1, 1], FRESH = [.1, .07, .02, 0, -.015];
export const stageFor = done => { let k = 0; while (k < STAGES.length - 1 && done >= STAGES[k + 1]) k++; return k; };
/** The fronds of a lock as they are at a stage. `need` maps a frond to the point a book's leaf hangs from. */
function grown(L, st, need) {
  const out = [];
  for (const f of L.F) {
    const must = need && need.get(f.id); if (f.rank > SHOWN[st] && must === undefined) continue;
    const n = max(8, Math.ceil(f.P.length * min(1, LONG[st] + (f.rank * 7 % 1 - .5) * (1 - LONG[st]) * .8)), (must || 0) + 4);
    out.push(n >= f.P.length ? f : { ...f, P: f.P.slice(0, n), len: n * 4 - 4 });
  }
  return out;
}
/** Paints the fronds of a lock that have grown by this stage. Each frond has its own dice, so it keeps its leaves as the tree fills out. */
function paintLock(c, L, st = 2, back = 0, need = null) {
  const F = grown(L, st, need), dense = DENSE[st], fresh = FRESH[st]; let r = dice(floor(L.seed * 311) + 5);
  // a loose wash that ties the lock together, broken into dabs
  if (F.length > 2) for (const f of F) {
    if (r() < .35 + (1 - dense) * .8) continue;
    const a = floor(f.P.length * r.in(0, .3)), b = floor(f.P.length * r.in(.45, .85)), S = f.P.slice(a, b); if (S.length < 5) continue;
    c.fillStyle = rgb(LEAF(back ? .1 : r.in(.1, .3)), back ? .15 : .26); c.beginPath(); pen(c, S, back ? r.in(2, 6) : r.in(5, 11), r() * 50, .2, .05); c.fill();
  }
  const order = F.slice().sort((a, b) => a.P.length - b.P.length + r.pm(20));
  for (const f of order) {
    r = dice(f.seed); const { P, u } = f, n = P.length, own = r.pm(.16);
    c.fillStyle = back ? 'rgba(16,38,38,.8)' : r() < .4 ? 'rgba(134,122,74,.9)' : 'rgba(28,38,28,.92)';
    c.beginPath(); pen(c, P, back ? .6 : .85, u * 9, 1, .2); c.fill();
    let d = r.in(1, 9), side = 1;
    const full = r.in(6.4, 11.5), gap = r.in(2.3, 4);
    while (d < f.len - 2) {
      const i = min(n - 2, d / 4 | 0), t = d / f.len, q = P[i], z = P[i + 1], k = d / 4 - i, x = lerp(q[0], z[0], k), y = lerp(q[1], z[1], k), dirn = atan2(z[1] - q[1], z[0] - q[0]);
      side = r() < .82 ? -side : side;
      const sz = full * (1 - t * .45) * r.in(.62, 1.3) * min(1, .55 + d / 30), off = r.in(.16, .62) * side * (1 - t * .35);
      const bare = r() > dense;
      if (!bare && (N(x * 1.3 + L.seed, y * .5 + u * 20) > .2 || t > .9)) {
        const moon = exp(-hypot(x - MOON.x, y - MOON.y) / 120);
        let v = (back ? .15 : .43) + (back ? .05 : .2) * u + (side > 0 ? -.07 : .07) + own + moon * (back ? .1 : .2) + (N(x * 1.5 + 60, y * .8 + L.seed) - .5) * (back ? .25 : .85) + (back ? fresh * .5 : fresh + L.tone + .26 * exp(-d / 34));
        if (!back) v += (x - 185) / 390 * .16 + (330 - y) / 330 * .06; if (y > 440) v -= (y - 440) / 220 * (back ? 0 : .16);
        v = v > .78 ? .78 + (v - .78) * .3 : v; const C = LEAF(v), tint = r();
        c.fillStyle = rgb(tint < .05 && !back ? mix(C, [196, 128, 96], .55) : tint < .14 && !back ? mix(C, [214, 184, 104], .5) : C, back ? .85 : 1);
        c.beginPath(); willowLeaf(c, x, y, dirn - off, sz, sz * r.in(.085, .15), r.pm(sz * .14)); c.fill();
        if (!back && v > .3 && r() < .42) {   // the pen catches one side of some leaves
          const a = dirn - off, w = sz * .12;
          c.strokeStyle = 'rgba(20,28,22,.75)'; c.lineWidth = r.in(.18, .42); c.beginPath(); c.moveTo(x, y);
          c.quadraticCurveTo(x + cos(a) * sz * .38 - sin(a) * w, y + sin(a) * sz * .38 + cos(a) * w, x + cos(a) * sz, y + sin(a) * sz); c.stroke();
        }
      }
      d += gap * r.in(.45, 1.7);
    }
  }
}

/** A leaf for a finished book: a gilded one, or rose when she gave it five stars. */
function bookLeaf(c, r, x, y, s, a, rose, halo = 1) {
  c.save(); c.translate(x, y);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, s * 1.05), h = rose ? '255,176,160' : '255,236,160';
  g.addColorStop(0, `rgba(${h},${.62 * halo})`); g.addColorStop(.45, `rgba(${h},${.24 * halo})`); g.addColorStop(1, `rgba(${h},0)`);
  c.fillStyle = g; c.fillRect(-s * 1.1, -s * 1.1, s * 2.2, s * 2.2);
  c.rotate(a); c.translate(-s * .5, 0);
  const w = s * r.in(.17, .215), curl = s * r.in(.05, .17) * (r() < .5 ? -1 : 1), tip = [s * r.in(.98, 1.08), curl * 1.6];
  const top = spline([[0, 0], [s * .18, -w * .75 + curl * .1], [s * .44, -w * r.in(1, 1.2) + curl * .5], [s * .76, -w * .55 + curl], tip], 1.2);
  const bot = spline([[0, 0], [s * .2, w * .7 + curl * .1], [s * .42, w * r.in(.9, 1.15) + curl * .5], [s * .72, w * .62 + curl], tip], 1.2);
  const mid = spline([[-s * .22, -s * .05], [0, 0], [s * .4, curl * .45], [s * .75, curl * .98], tip], 1.5);
  const C = rose ? ['#cf5866', '#f79d96', '#ffe0d2'] : ['#a9983f', '#f0dc8c', '#fffae0'];
  const shape = () => { c.beginPath(); top.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); for (let i = bot.length - 1; i > 0; i--) c.lineTo(bot[i][0], bot[i][1]); c.closePath(); };
  shape(); c.fillStyle = C[1]; c.fill();
  c.save(); shape(); c.clip();
  const lightUp = sin(a) < .2 ? -1 : 1;
  c.fillStyle = rgb(hex(C[2]), .85); blob(c, [[s * .08, lightUp * w * .35], [s * .4, lightUp * w * 1.1], [s * .85, lightUp * w * .5 + curl], [s * .5, lightUp * w * .28 + curl * .5]], 1.2); c.fill();
  c.fillStyle = rgb(hex(C[0]), .6); blob(c, [[0, 0], [s * .3, -lightUp * w * .5 + curl * .3], [s * .95, curl * 1.3], [s * .55, -lightUp * w * 1.4], [s * .1, -lightUp * w]], 1.4); c.fill();
  c.fillStyle = rgb(hex(C[0]), .5);
  for (let i = 0; i < 4; i++) { blob(c, ring(s * r.in(.1, .95), r.pm(w), r.in(.5, 1.5), r.in(.4, 1), 6, 0, r, .3), .6); c.fill(); }
  c.restore();
  c.fillStyle = rose ? '#5e2029' : '#4a4319'; c.beginPath();
  const lw = max(.36, s * .021);
  pen(c, top, lw * 1.1, x, .8, .5); pen(c, bot, lw * 1.7, y, .8, .5); pen(c, mid, lw * 1.5, x, 1, .1);
  const veins = s > 18 ? 6 : 4;
  for (let i = 1; i <= veins; i++) for (const sg of [-1, 1]) {
    if (r() < .12) continue; const t = (i - (sg > 0 ? .3 : 0) + r.pm(.3)) / (veins + 1.4), m = [s * t, curl * t], ww = w * sin(PI * min(1, t * .95 + .06));
    pen(c, [m, [m[0] + s * .06, m[1] + sg * ww * .45], [m[0] + s * r.in(.1, .17), m[1] + sg * ww * r.in(.6, .86)]], lw * .55, i);
  }
  c.fill(); c.restore();
}
/** A book she is reading: a catkin, silver and rose, still soft. x, y is its middle, s its length. */
function catkin(c, r, x, y, s, a = 0, halo = 1) {
  c.save(); c.translate(x, y); c.rotate(a);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, s * .95); g.addColorStop(0, `rgba(255,214,190,${.55 * halo})`); g.addColorStop(.5, `rgba(255,214,190,${.2 * halo})`); g.addColorStop(1, 'rgba(255,214,190,0)'); c.fillStyle = g; c.fillRect(-s, -s, s * 2, s * 2); c.translate(0, -s * .5);
  const w = s * .155, bow = s * .07 * (r() < .5 ? -1 : 1), at = (u, t) => [u * w * (sin(PI * min(1, t * .8 + .15)) ** .7) + bow * sin(t * 3), s * (.06 + t * .94)];
  const P = [at(0, 0), at(.8, .1), at(1.05, .35), at(1, .65), at(.75, .88), at(0, 1.02), at(-.75, .88), at(-1, .62), at(-1.05, .32), at(-.8, .1)];
  blob(c, P, .5); c.fillStyle = '#eadcc4'; c.fill(); c.save(); blob(c, P, .5); c.clip();
  c.fillStyle = 'rgba(206,118,116,.6)'; blob(c, [at(-1.4, 0), at(-.1, .2), at(-.3, .6), at(.2, 1.05), at(-1.5, 1)], 1); c.fill(); c.fillStyle = 'rgba(232,150,138,.5)'; blob(c, [at(-1, .5), at(.3, .66), at(1.3, .6), at(1, 1.1), at(-1, 1.1)], 1); c.fill(); c.restore();
  // soft fur, laid on in rows that overlap like shingles
  for (const [col, n, w0] of [['rgba(94,50,50,.85)', 40, .028], ['rgba(255,250,236,.95)', 34, .03]]) { c.fillStyle = col; c.beginPath(); for (let i = 0; i < n; i++) { const t = (i + r()) / n * .92 + .03, u = r.in(-1, 1), k = u * .28 + r.pm(.1); pen(c, [at(u, t), at(u + k * .5, t + .05), at(u * 1.12 + k, t + .1)], s * w0 * r.in(.6, 1.2), i, 1, .1); } c.fill(); }
  c.fillStyle = '#5c332e'; c.beginPath(); for (const k of [-1, 1]) for (let i = 0; i < 9; i++) { const t = i / 9 * .95 + r() * .04; pen(c, [at(k * .98, t), at(k * 1.12, t + .05), at(k * 1.42, t + .1)], s * .03, i, 1, .1); } c.fill();
  c.fillStyle = '#e8bd5e'; for (let i = 0; i < 9; i++) { const q = at(r.in(-1.2, 1.2), r.in(.2, .95)); blob(c, ring(q[0], q[1], s * .017, s * .02, 5, 0, r, .3)); c.fill(); }
  for (const k of [-1, 1]) { const Q = [at(0, -.08), at(k * .9, 0), at(k * 1.05, .16), at(k * .15, .1)]; blob(c, Q); c.fillStyle = k > 0 ? '#a08a52' : '#6d5a38'; c.fill(); ink(c, [...Q, Q[0]], s * .03, '#2f2416', .8, .8); }
  ink(c, [[-w * .5, -s * .26], [0, -s * .12], [0, s * .04]], s * .05, '#3a3216', .6, 1);
  c.restore();
}

/* ---------- sky, far shore and water, one speck of pigment at a time ---------- */
const hillA = x => 487 + (N(x * .55 + 20, 30) - .5) * 62 + sin(x * .013 + 1) * 9;
const hillB = x => 508 + (N(x * 1.1 + 140, 90) - .5) * 34 - exp(-(((x - 352) / 48) ** 2)) * 13;
const BLOOMS = [[52, 176, 46], [338, 74, 38], [150, 112, 30], [22, 330, 36], [372, 318, 30], [232, 92, 22], [70, 742, 34], [318, 760, 40], [210, 700, 28]];
function* pigment(x0, y0, w, h, q) {
  const cv = document.createElement('canvas'), W = Math.ceil(w * q), H = Math.ceil(h * q); cv.width = W; cv.height = H;
  const c = cv.getContext('2d'), im = c.createImageData(W, H), D = im.data;
  const HA = [], HB = []; for (let i = 0; i < W; i++) { const x = x0 + i / q; HA.push(hillA(x) + (N(x * 9, 4) - .5) * 5); HB.push(hillB(x) + (N(x * 13, 40) - .5) * 7); }
  let k = 0;
  for (let j = 0; j < H; j++) {
    if (j % 12 == 11) yield;
    const y = y0 + j / q, bl = BLOOMS.filter(b => abs(b[1] - y) < b[2] * 1.7);
    for (let i = 0; i < W; i++) {
      const x = x0 + i / q, n1 = N(x * .62 + 11, y * .62), n2 = N(x * .7 + 150, y * .7 + 90), gr = NG[((j * 7 & 255) << 8) + ((i + j * 3) & 255)] - .5;
      let R, G, B, m = 1;
      if (y < HORIZON) {
        const wy = y + (n1 - .5) * 74, C = SKY((wy + 6) / (HORIZON + 2)); R = C[0]; G = C[1]; B = C[2];
        // light round the moon, laid in uneven rings
        const dx = x - MOON.x, dy = y - MOON.y, d = Math.sqrt(dx * dx + dy * dy) * (1 + (n2 - .5) * .38);
        if (d < 230) {
          let g = exp(-d / 58) * .8; const s1 = 88 - d, s2 = 134 - d, s3 = 186 - d;
          if (s1 > 0) g += .09 + exp(-s1 / 3) * .05; if (s2 > 0) g += .07 + exp(-s2 / 2.4) * .05; if (s3 > 0) g += .045 + exp(-s3 / 3) * .035;
          R += (246 - R) * g; G += (226 - G) * g; B += (178 - B) * g;
        }
        // drifting cloud washes with hard dried edges
        const c1 = N(x * .5 + n1 * 34 + y * .3, y * 1.15 + x * .09 + 70) * .8 + N(x * 1.3 + 9, y * 1.7 + n2 * 20) * .2 + (y > 300 ? .07 : -.045), c2 = N(x * .45 + 90 + n2 * 34 - y * .2, y * 1.4 - x * .07 + 20) * .8 + N(x * 1.5 + 60, y * 1.9 + n1 * 20) * .2 + (y - 330) / 1300;
        const e1 = c1 - .585, e2 = c2 - .57;
        if (e1 > 0) { const a = .13 + exp(-e1 * 150) * .1; R += (222 - R) * a; G += (186 - G) * a; B += (156 - B) * a; }
        if (e2 > 0) { const a = .13 + exp(-e2 * 140) * .12; R += (18 - R) * a; G += (44 - G) * a; B += (52 - B) * a; }
        // two ranges of far hills, wet at the foot
        const a = y - HA[i], b = y - HB[i];
        if (a > 0) { const f = clamp(.82 - a / 62) + exp(-a / 1.1) * .2 + (n2 - .5) * .22; R += (70 - R) * f; G += (99 - G) * f; B += (96 - B) * f; }
        if (b > 0) { const f = clamp(.95 - b / 74) + (N(x * 3, y * 3) - .5) * .35; R += (33 - R) * f; G += (62 - G) * f; B += (60 - B) * f; }
      } else {
        const v = (y - HORIZON) / 262, sc = 3.2 / (1 + v * 3.4);           // ripples open towards us
        const rp = N(x * .5 * sc + 40, y * 3.4 * sc), wy = v + (n1 - .5) * .16 + (rp - .5) * .17, C = LAKE(wy); R = C[0]; G = C[1]; B = C[2];
        const e = rp - .6; if (e > 0 && v < .9) { const a = (.12 + exp(-e * 60) * .1) * (1 - v * .6); R += (190 - R) * a; G += (196 - G) * a; B += (164 - B) * a; }
        const e2 = .4 - rp; if (e2 > 0) { const a = .22 + exp(-e2 * 90) * .1; R += (14 - R) * a; G += (38 - G) * a; B += (44 - B) * a; }
        const sh = y - HORIZON; if (sh < 26) { const f = (1 - sh / 26) * (.5 + (rp - .5) * 1.5) * clamp(1.1 - (HB[i] - 492) / 44); if (f > 0) { R += (36 - R) * f; G += (64 - G) * f; B += (62 - B) * f; } }
      }
      for (const b of bl) {                                                  // back-runs, where the page stayed wet
        const dx = x - b[0], dy = y - b[1], d = Math.sqrt(dx * dx * .6 + dy * dy * 1.5) - b[2] * (n2 * 1.5 + (N(x * 1.9 + 33, y * 1.9) - .5) * 1.1 + (N(x * 6, y * 6) - .5) * .3);
        if (d < 0) { const a = .05 + exp(d / 2.4) * .13; R += (150 - R) * a; G += (184 - G) * a; B += (168 - B) * a; } else if (d < 5) m -= exp(-d / 1.6) * .13;
      }
      const ed = min(x - x0, x0 + w - x) + (n1 - .5) * 34; if (ed < 26) m -= (26 - max(0, ed)) / 26 * .2;
      const lum = (R + G + B) / 765, pool = (N(x * 2.6 + 9, y * 2.6) - .5) * .14 + (n2 - .5) * .12;
      m += pool + gr * (.03 + .07 * (1 - lum)) + (N(x * 11, y * 11) - .5) * .1;
      D[k++] = R * m; D[k++] = G * m; D[k++] = B * m; D[k++] = 255;
    }
  }
  c.putImageData(im, 0, 0); return cv;
}
function* moonDisc(q) {
  const R = MOON.r, S = R * 2 + 6, W = Math.ceil(S * q), cv = document.createElement('canvas'); cv.width = cv.height = W;
  const c = cv.getContext('2d'), im = c.createImageData(W, W), D = im.data;
  // roughly where the real seas are: x, y, rx, ry, depth
  const SEA = [[-.42, -.12, .3, .42, .9], [-.22, -.48, .3, .22, 1], [.2, -.34, .2, .18, 1], [.38, -.06, .24, .19, .95], [.62, -.22, .09, .1, 1], [.6, .16, .15, .2, .8], [-.3, .38, .2, .14, .7], [-.56, .3, .1, .1, .6], [.36, .3, .1, .12, .55]];
  let k = 0;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++, k += 4) {
    if (!i && j % 24 == 23) yield;
    const x = (i / q - S / 2) / R, y = (j / q - S / 2) / R, a = atan2(y, x), rr = Math.sqrt(x * x + y * y), lim = .985 + (N(a * 24 + 100, 60) - .5) * .035;
    if (rr > lim + .01) continue;
    const wx = x + (N(i / q * 3.4, j / q * 3.4) - .5) * .42, wy = y + (N(i / q * 3.4 + 70, j / q * 3.4 + 30) - .5) * .42;
    let s = 0, ed = 0; for (const m of SEA) { const d = 1 - Math.sqrt(((wx - m[0]) / m[2]) ** 2 + ((wy - m[1]) / m[3]) ** 2); if (d > -.12) { s = max(s, smooth(-.12, .5, d) * m[4]); if (d > 0) ed = max(ed, exp(-d * 11)); } }
    const g = N(i / q * 6 + 30, j / q * 6), limb = smooth(.55, 1, rr + (-x * .5 + y * .45) * .32), pit = NG[((j >> 1 & 255) << 8) + (i >> 1 & 255)];
    let C = mix([255, 250, 226], [232, 198, 138], limb * .62 + (g - .5) * .2); C = mix(C, [146, 140, 108], s * (.42 + (N(i / q * 5 + 9, j / q * 5 + 50) - .5) * .5) + ed * .07);
    const z = 1.02 - (pit < .012 ? .05 : 0) - (1 - N(i / q * 9, j / q * 9)) * .06 - exp((rr - lim) * 42) * .2;
    D[k] = C[0] * z; D[k + 1] = C[1] * z; D[k + 2] = C[2] * z; D[k + 3] = 255 * smooth(lim + .01, lim - .008, rr);
  }
  c.putImageData(im, 0, 0);
  c.scale(q, q); c.translate(S / 2, S / 2);
  const r = dice(5); c.fillStyle = 'rgba(96,74,48,.5)'; c.beginPath();
  for (let i = 0; i < 74; i++) {                                              // engraved shading that turns with the form
    const a = r.in(1.5, 3.7), d = R * r.in(.74, .96), P = [], l = r.in(.08, .26); for (let t = 0; t <= 5; t++) P.push([cos(a + t / 5 * l) * d, sin(a + t / 5 * l) * d]); pen(c, P, r.in(.25, .5), i);
  }
  for (const [x, y, s] of [[-.12, .7, 5], [-.62, -.02, 3], [-.34, -.08, 3.4], [.1, .42, 2.6], [.24, .56, 3.4], [.02, .24, 1.9], [.46, .5, 2.2], [-.05, -.74, 2]]) {
    const P = []; for (let t = 0; t <= 9; t++) { const a = 2 + t / 9 * 3.9; P.push([x * R + cos(a) * s, y * R + sin(a) * s * .85]); } pen(c, P, .7, s);
    for (let q2 = 0; q2 < 7; q2++) { const a = r() * TAU; pen(c, [[x * R + cos(a) * s * 1.3, y * R + sin(a) * s * 1.2], [x * R + cos(a) * s * r.in(1.8, 3.4), y * R + sin(a) * s * r.in(1.8, 3)]], .3, q2); }
  }
  c.fill(); return [cv, S];
}
let GRAIN = null;
/** Paper tooth: specks and fibres laid only where there is paint. */
function grain(c, a = 1) {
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

/* ---------- small things ---------- */
function farShore(c, r, x0, x1) {
  c.fillStyle = 'rgba(20,34,32,.72)'; c.beginPath();
  for (let x = x0; x < x1; x += r.in(1.2, 6)) {                                 // scribbled woods along the water
    if (hillB(x) > HORIZON - 9) continue; const y = hillB(x) + r.in(1, 5), h = r.in(3, 9) * (N(x * 2.4, 8) > .55 ? 1.6 : .8);
    if (r() < .2) { pen(c, [[x, y + 3], [x + r.pm(.6), y - h * .6], [x + r.pm(1), y - h * 1.7]], r.in(1.4, 2.6), x, 1, .1); continue; }
    const P = [[x, y + 2]]; for (let i = 0; i < 6; i++) P.push([x + r.pm(4.5), y - i * h / 7 + r.pm(1)]); pen(c, P, r.in(.3, .7), x);
  }
  for (let i = 0; i < 90; i++) { const x = r.in(x0, x1), y = r.in(hillB(x) + 4, HORIZON - 1); if (y > HORIZON) continue; pen(c, [[x, y], [x + r.in(3, 14), y + r.pm(1)]], r.in(.2, .55), i); }
  for (let i = 0; i < 60; i++) { const x = r.in(x0, x1), y = hillA(x) + r.in(1, 16); pen(c, [[x, y], [x + r.in(2, 5), y + r.in(2, 6)]], r.in(.18, .36), i); }
  c.fill();
  // a cottage with somebody still up
  const hx = 24, hy = min(hillB(24) + 6, HORIZON - 1.5);
  wash(c, [[hx, hy], [hx, hy - 6], [hx + 12, hy - 6.5], [hx + 12, hy + .5]], [170, 146, 116], .9, 2, .3, r);
  wash(c, [[hx - 2, hy - 5.5], [hx + 2, hy - 11.5], [hx + 10, hy - 12], [hx + 14, hy - 6]], [66, 50, 44], 1, 2, .3, r);
  ink(c, [[hx - 2, hy - 5.5], [hx + 2, hy - 11.5], [hx + 10, hy - 12], [hx + 14, hy - 6]], .6); c.fillStyle = '#ffd98a'; c.fillRect(hx + 3, hy - 4.4, 2.2, 2.6); c.fillRect(hx + 7.4, hy - 4.5, 2, 2.6);
  ink(c, [[hx + 9, hy - 12], [hx + 10, hy - 18], [hx + 7, hy - 24], [hx + 11, hy - 33], [hx + 8, hy - 42]], 1.3, 'rgba(240,226,200,.28)', .2, .1);
}
function stars(c, r, x0, x1, y0) {
  for (let i = 0; i < 120 * (x1 - x0) / 390; i++) {
    const x = r.in(x0, x1), y = r.in(y0, 400) * r.in(.55, 1), d = hypot(x - MOON.x, y - MOON.y); if (d < 92 || r() < y / 520 || (y < 62 && (x < 176 || x > 340))) continue;
    const s = r() ** 5 * 1.5 + .28; c.fillStyle = `rgba(255,243,212,${r.in(.35, .95)})`; blob(c, ring(x, y, s, s, 6, 0, r, .5), .3); c.fill();
    if (s > 1.05) { c.beginPath(); for (const a of [0, PI / 2, PI, PI * 1.5]) pen(c, [[x, y], [x + cos(a + .1) * s * r.in(2.4, 4.6), y + sin(a + .1) * s * r.in(2.4, 4.6)]], .5, i, 1, .05); c.fill(); }
  }
  // Pisces, very faint, over the moon
  const P = [[222, 138], [230, 112], [240, 90], [254, 70], [282, 82], [308, 92], [334, 98], [352, 92], [364, 104], [356, 118], [342, 114]], Q = [[254, 70], [246, 52], [236, 38], [240, 24], [250, 30], [246, 52]];
  c.fillStyle = 'rgba(255,240,205,.3)'; c.beginPath();
  for (const S of [P, Q]) for (let i = 1; i < S.length; i++) { const a = S[i - 1], b = S[i]; pen(c, [[lerp(a[0], b[0], .14), lerp(a[1], b[1], .14)], [lerp(a[0], b[0], .5), lerp(a[1], b[1], .5) + .4], [lerp(a[0], b[0], .86), lerp(a[1], b[1], .86)]], .5, i); } c.fill();
  c.fillStyle = 'rgba(255,246,220,.95)'; for (const p of [...P, ...Q]) { const s = r.in(.7, 1.25); blob(c, ring(p[0], p[1], s, s, 6, 0, r, .4), .3); c.fill(); }
}
function lily(c, r, x, y, s, flower) {
  const pads = flower ? 4 : 2;
  for (let i = 0; i < pads; i++) {
    const px = x + (i - pads / 2 + .5) * s * 1.15 + r.pm(5), py = y + r.pm(s * .5) + (i % 2) * 3, w = s * r.in(.55, .95), h = w * r.in(.3, .38), n = r() * TAU, P = [];
    for (let k = 0; k <= 14; k++) { const a = n + .22 + k / 14 * (TAU - .44); P.push([px + cos(a) * w * (1 + r.pm(.05)), py + sin(a) * h * (1 + r.pm(.08))]); }
    P.push([px + r.pm(1), py]);
    c.fillStyle = 'rgba(8,24,28,.5)'; c.save(); c.translate(1, 2); blob(c, P); c.fill(); c.restore();
    wash(c, P, [r.in(56, 84), r.in(104, 126), r.in(78, 92)], 1, 2, .5, r);
    c.save(); blob(c, P); c.clip(); c.fillStyle = 'rgba(186,204,142,.55)'; blob(c, ring(px + w * .35, py - h * .35, w * .6, h * .5, 7, .1, r, .3), 1); c.fill(); c.restore();
    c.fillStyle = 'rgba(14,30,26,.85)'; c.beginPath(); pen(c, spline([...P, P[0]], 2), .6, i, .8, .8);
    for (let k = 0; k < 9; k++) { const a = n + .4 + k * .66; pen(c, [[px, py], [px + cos(a) * w * .8, py + sin(a) * h * .8]], .35, k); } c.fill();
  }
  if (!flower) return;
  const fy = y - s * .22, petal = (a, l, w, C) => {
    const t = [x + cos(a) * l, fy + sin(a) * l * .8], q = [-sin(a) * w, cos(a) * w], m = [x + cos(a) * l * .5, fy + sin(a) * l * .42];
    const P = [[x, fy], [m[0] + q[0], m[1] + q[1]], t, [m[0] - q[0], m[1] - q[1]]]; blob(c, P, .5); c.fillStyle = C; c.fill();
    c.fillStyle = '#5c2a30'; c.beginPath(); pen(c, spline([...P, P[0]], 1.5), .5, a * 9, .7, .7); pen(c, [[x, fy], m, [lerp(m[0], t[0], .5), lerp(m[1], t[1], .5)]], .3, l); c.fill();
  };
  for (const [n, l, w, C] of [[7, .74, .13, ['#c9767c', '#d98a88']], [6, .62, .13, ['#eba79c', '#f0b9a8']], [4, .46, .11, ['#fbdcc8', '#fff0dc']]])
    for (let i = 0; i < n; i++) petal(-PI * (.02 + .96 * (i + .5 + r.pm(.3)) / n), s * l * r.in(.85, 1.12), s * w, r.pick(C));
  c.fillStyle = '#e8b95a'; for (let i = 0; i < 7; i++) { c.beginPath(); c.arc(x + r.pm(s * .16), fy - s * .1 + r.pm(1.4), .6, 0, TAU); c.fill(); }
}
function reeds(c, r, x, y, n, dir) {
  for (let i = 0; i < n; i++) {
    const bx = x + r.pm(20), h = r.in(46, 128) * (1 - abs(bx - x) / 60), lean = dir * r.in(.02, .3) + r.pm(.08), cat = r() < .24;
    const P = spline([[bx, y], [bx + lean * h * .2, y - h * .4], [bx + lean * h * .55, y - h * .78], [bx + lean * h * (cat ? .8 : 1.35), y - h * (cat ? 1 : .94)]], 3), g = r();
    ink(c, P, cat ? 1.1 : r.in(1.8, 3.6), rgb(LEAF(g * .3)), 1, .05);
    if (g > .5) ink(c, P.map(p => [p[0] + .8, p[1]]).slice(3), .5, 'rgba(170,186,122,.6)');
    if (cat) { const e = P[P.length - 1], b = [e[0] - lean * 9, e[1] + 15]; ink(c, [b, [lerp(b[0], e[0], .5), lerp(b[1], e[1], .5)], e], 4.8, '#1a100b', .75, .75); ink(c, [b, [lerp(b[0], e[0], .5), lerp(b[1], e[1], .5)], e], 3.6, '#6b432c', .75, .75); ink(c, [[b[0] + 1, b[1] - 2], [e[0] + .9, e[1] + 2]], .7, '#d0996a'); ink(c, [e, [e[0] + lean * 4, e[1] - 6]], .6, '#1a100b'); }
  }
}
function boat(c, r, x, y) {
  c.save(); c.translate(x, y); c.rotate(-.06);
  const f = (P, C) => { blob2(c, P); c.fillStyle = C; c.fill(); };
  f([[-11, -3], [0, -15], [1, -2]], '#cfc09c'); f([[0, -15], [1, -2], [11, -4]], '#fbf0d0');
  f([[-15, -5], [-9, 4], [8, 4], [15, -7], [2, -1.5]], '#efe0ba'); f([[-15, -5], [-9, 4], [1, 4], [2, -1.5]], '#c4b590');
  for (const P of [[[-15, -5], [-9, 4], [8, 4], [15, -7]], [[-15, -5], [2, -1.5], [15, -7]], [[-9.5, -4], [0, -15], [10, -5]], [[0, -15], [1.6, -2]]]) for (let i = 1; i < P.length; i++) ink(c, [P[i - 1], P[i]], .75, '#2b1d14', .9, .9);
  for (let i = 0; i < 4; i++) ink(c, [[-8 + i * .7, -.4 + i * 1.1], [-1, .8 + i * .9]], .28, '#5a4632');
  c.restore(); for (let i = 0; i < 7; i++) ink(c, [[x - r.in(6, 17), y + 5 + i * 1.7], [x + r.in(3, 17), y + 5.3 + i * 1.7]], .6, i % 2 ? 'rgba(250,236,200,.5)' : 'rgba(12,30,34,.6)');
}
function blob2(c, P) { c.beginPath(); P.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); }
function fishes(c, r) {
  // Pisces: two fish swimming apart, joined by a cord
  ink(c, [[-30, -10], [-38, 0], [-22, 7], [-4, -1], [14, -8], [34, -2], [28, 9]], .8, 'rgba(250,226,176,.75)', .7, .7);
  for (const [x, y, a, C, D] of [[-6, -13, -.12, [238, 214, 172], [206, 104, 80]], [4, 13, PI - .1, [222, 148, 124], [250, 224, 186]]]) {
    c.save(); c.translate(x, y); c.rotate(a);
    const top = [[-17, 0], [-8, -4], [4, -5.6], [15, -3.4], [20, .4]], bot = [[-17, 0], [-8, 2.6], [4, 4.6], [15, 4], [20, .4]];
    c.fillStyle = 'rgba(6,24,28,.35)'; blob(c, [...top, ...bot.slice(1, 4).reverse()].map(p => [p[0] + 2, p[1] + 5])); c.fill();
    for (const P of [[[-15, 0], [-22, -7], [-31, -9], [-26, -2], [-32, 5], [-22, 3.4]], [[4, -5], [0, -11], [-7, -11], [-4, -5]], [[6, 4.4], [2, 10], [-5, 10.5], [-1, 4.6]]]) { blob(c, P, .6); c.fillStyle = rgb(C, .85); c.fill(); ink(c, [...P, P[0]], .5, '#3a2219', .6, .6); for (let i = 0; i < 4; i++) ink(c, [P[0], [lerp(P[1][0], P[3 % P.length][0], i / 4), lerp(P[1][1], P[3 % P.length][1], i / 4)]], .28, '#3a2219'); }
    const B = [...top, ...bot.slice(1, 4).reverse()]; blob(c, B); c.fillStyle = rgb(C); c.fill(); c.save(); blob(c, B); c.clip();
    c.fillStyle = rgb(D, .8); for (const [u, v, s] of [[9, -2, 5], [-3, 1, 5.4], [-11, -1, 3.4]]) { blob(c, ring(u, v, s, s * .7, 7, 0, r, .5), 1.6); c.fill(); }
    c.strokeStyle = 'rgba(58,30,22,.55)'; c.lineWidth = .3; for (let u = -13; u < 11; u += 2.5) for (let v = -5; v < 6; v += 2.3) { c.beginPath(); c.arc(u + (v / 2.3 & 1), v, 1.5, -1.2, 1.2); c.stroke(); }
    c.fillStyle = 'rgba(255,248,224,.5)'; blob(c, [[-10, -3], [4, -5], [14, -3], [4, -3.2]]); c.fill(); c.restore();
    ink(c, top, .85, '#2c1812', .5, .6); ink(c, bot, 1.1, '#2c1812', .5, .6); ink(c, [[12, -3.8], [10.4, 0], [12, 3.8]], .5, '#2c1812'); c.fillStyle = '#160d0a'; c.beginPath(); c.arc(15.8, -1.4, .9, 0, TAU); c.arc(15.8, 2, .7, 0, TAU); c.fill();
    c.restore();
  }
}
/** The pile grows with the tree. Returns where its top is, for the snail. */
function books(c, r, x, y, count) {
  c.fillStyle = 'rgba(8,16,14,.55)'; blob(c, ring(x + 1, y + 1, 30, 4.4, 8, 0, r, .2), 2); c.fill();
  let by = y; const B = [[46, 8.4, '#7a2f35', -.02], [41, 6.6, '#2f5a58', .035], [44, 9, '#b98a3e', -.03], [35, 6, '#4b3a56', .05], [37, 7.2, '#8c4a34', -.045]];
  B.slice(0, count).forEach(([w, h, C, a], i) => {
    const bx = x + r.pm(4.5); c.save(); c.translate(bx, by - h / 2); c.rotate(a); const l = -w / 2, K = hex(C);
    blob2(c, [[l + 3, -h / 2 + 1], [w / 2 - 1.4, -h / 2 + .9], [w / 2 - 1.2, h / 2 - 1], [l + 3, h / 2 - 1]]); c.fillStyle = '#e8d8ae'; c.fill();
    for (let k = 0; k < 4; k++) ink(c, [[l + w * .3, -h / 2 + 1.7 + k * (h - 3.2) / 3], [w / 2 - 2, -h / 2 + 1.6 + k * (h - 3.2) / 3 + r.pm(.3)]], .28, '#7d6440');
    const spine = [[l + w * .72, -h / 2], [l + 2.4, -h / 2], [l, 0], [l + 2.4, h / 2], [l + w * .72, h / 2]];
    c.fillStyle = C; c.beginPath(); c.moveTo(w / 2, -h / 2 - .2); c.lineTo(l + 2, -h / 2 - .3); c.quadraticCurveTo(l - 1, 0, l + 2, h / 2 + .2); c.lineTo(w / 2, h / 2); c.lineTo(w / 2, h / 2 - 1.2); c.lineTo(l + w * .74, h / 2 - 1.3); c.quadraticCurveTo(l + w * .7, 0, l + w * .74, -h / 2 + 1.2); c.lineTo(w / 2, -h / 2 + 1.1); c.closePath(); c.fill();
    c.fillStyle = rgb(mix(K, [255, 236, 190], .42), .8); blob(c, [[l + 4, -h / 2 + .6], [l + w * .66, -h / 2 + .7], [l + w * .6, -h / 2 + 2], [l + 6, -h / 2 + 1.8]]); c.fill();
    c.fillStyle = rgb(mix(K, [8, 8, 10], .6), .6); blob(c, [[l + 3, h / 2 - 2.2], [l + w * .5, h / 2 - 1.6], [l + w * .66, h / 2 - .4], [l + 3, h / 2 - .4]]); c.fill();
    for (const u of [.1, .16, .52, .58]) ink(c, [[l + w * u, -h / 2 + .4], [l + w * u - .6, 0], [l + w * u, h / 2 - .4]], .55, '#e6c77c', .9, .9);
    for (let k = 0; k < 4; k++) ink(c, [[l + w * (.24 + k * .065), r.pm(.6) - h * .14], [l + w * (.24 + k * .065) + 1, h * .16]], .55, '#ecd595');
    ink(c, [[w / 2, -h / 2 - .3], [0, -h / 2 - .4], [l + 2, -h / 2 - .3], [l - .3, 0], [l + 2, h / 2 + .3], [0, h / 2 + .3], [w / 2, h / 2 + .2]], .85, INK, .7, .7);
    c.restore(); if (i == 2) ink(c, [[bx + 15, by - 2], [bx + 19, by + 2], [bx + 17.5, by + 8], [bx + 20, by + 12]], 1.8, '#d9707a', .9, .9); by -= h - .3;
  });
  return [x + 4, by - .4];
}
/** The snail, taking its time. Its house stays; the rest of it can go indoors. */
function snailBody(c, sx, sy) {
  c.fillStyle = '#d9bd8a'; blob(c, [[sx - 9, sy], [sx + 1, sy - 2.6], [sx + 8, sy - 3.4], [sx + 10.4, sy - 7], [sx + 12.6, sy - 6], [sx + 11, sy - 1], [sx + 3, sy + .3]]); c.fill();
  ink(c, [[sx - 9, sy], [sx + 3, sy + .3], [sx + 11, sy - 1], [sx + 12.6, sy - 6], [sx + 10.4, sy - 7], [sx + 8, sy - 3.4]], .6); ink(c, [[sx + 11, sy - 6.6], [sx + 11.4, sy - 11]], .5); ink(c, [[sx + 12, sy - 6.3], [sx + 14.6, sy - 9.6]], .5);
}
function snailShell(c, r, sx, sy) {
  blob(c, ring(sx, sy - 6, 6, 5.6, 8, 0, r, .06)); c.fillStyle = '#c98a62'; c.fill(); c.fillStyle = 'rgba(255,232,190,.7)'; blob(c, ring(sx + 2, sy - 8.6, 2.6, 1.6, 6)); c.fill();
  const S = []; for (let i = 0; i < 40; i++) { const a = i * .42, q = 6 * (1 - i / 42); S.push([sx + cos(a) * q, sy - 6 + sin(a) * q * .94]); } ink(c, S, .8, '#2c1710', .9, .4);
}
function owl(c, r, x, y) {
  // the hollow: an old wound in the bark, with the wood grown round it in folds
  const H = [[x + 3, y - 22], [x + 7.4, y - 15], [x + 10.6, y - 5], [x + 9, y + 5], [x + 5.5, y + 12], [x - 2, y + 15], [x - 8, y + 11], [x - 9.6, y + 2], [x - 8.4, y - 7], [x - 4.6, y - 14], [x - .6, y - 18]];
  c.fillStyle = 'rgba(12,12,11,.85)'; blob(c, H.map(p => [x + (p[0] - x) * 1.22, y + (p[1] - y) * 1.12]), 2); c.fill();
  const near = () => 1.12;
  for (const [P, k] of [
    [[[x - 1, y - 45, .6], [x - 1, y - 33, 2], [x - 6, y - 19, 3.1], [x - 12, y - 7, 3.6], [x - 13.4, y + 5, 3.2], [x - 10, y + 16, 3.4], [x - 10, y + 30, 2], [x - 13, y + 42, .5]], .92],
    [[[x + 6, y - 40, .5], [x + 5, y - 29, 2.2], [x + 9.6, y - 17, 3.4], [x + 13.6, y - 5, 4.2], [x + 12, y + 7, 3.8], [x + 7, y + 17, 3.6], [x + 8, y + 30, 2.4], [x + 5, y + 46, .5]], 1.25],
    [[[x - 13, y + 12, .8], [x - 6, y + 17.4, 2.5], [x + 1, y + 18.6, 2.9], [x + 8, y + 14.6, 2.3], [x + 13, y + 9, .7]], 1.3]]) limb(c, spline(P, 2), r, { lit: k, shade: near, detail: 1.1 });
  blob(c, H, 1); c.fillStyle = '#0a0b0b'; c.fill(); c.save(); blob(c, H, 1); c.clip();
  c.fillStyle = 'rgba(120,84,50,.35)'; blob(c, [[x - 9, y - 6], [x - 6, y - 14], [x - 4, y - 4], [x - 7, y + 12]], 1); c.fill();
  c.fillStyle = '#5d4630'; blob(c, [[x - 5.6, y + 18], [x - 6.6, y + 6], [x - 6, y - 2], [x - 6.8, y - 9], [x - 5.4, y - 11.4], [x - 2.4, y - 8.6], [x + 2.9, y - 8.6], [x + 6, y - 11.4], [x + 7.2, y - 8.6], [x + 6.6, y - 1], [x + 7.4, y + 7], [x + 6.4, y + 18]], .4); c.fill();
  c.fillStyle = '#b99a68'; blob(c, [[x - 2.6, y + 16], [x - 3.4, y + 5], [x, y + 1.6], [x + 4, y + 5], [x + 3.4, y + 16]], .6); c.fill();
  c.fillStyle = '#d8c295'; blob(c, ring(x - 3, y - 3, 3.7, 4.3, 8)); c.fill(); blob(c, ring(x + 3.5, y - 3, 3.7, 4.3, 8)); c.fill();
  c.fillStyle = INK; c.beginPath(); for (let i = 0; i < 26; i++) for (const e of [-3, 3.5]) { const a = i / 26 * TAU; pen(c, [[x + e + cos(a) * 2.7, y - 3 + sin(a) * 2.7], [x + e + cos(a) * 4.5, y - 3 + sin(a) * 4.8]], .3, i); } for (let i = 0; i < 40; i++) { const a = x + r.in(-6, 6.6), b = y + r.in(3, 14); pen(c, [[a - 1, b - 1], [a, b + .5], [a + 1, b - 1]], .45, i, .5, .5); } c.fill();
  for (const e of [-3, 3.5]) { c.fillStyle = '#f4b943'; c.beginPath(); c.arc(x + e, y - 3, 2.2, 0, TAU); c.fill(); c.fillStyle = '#0c0806'; c.beginPath(); c.arc(x + e + .3, y - 3, 1.25, 0, TAU); c.fill(); c.fillStyle = '#fff6dc'; c.beginPath(); c.arc(x + e + .9, y - 3.8, .5, 0, TAU); c.fill(); }
  c.fillStyle = '#2a1a10'; blob2(c, [[x - .8, y - 2], [x + 1.4, y - 2], [x + .2, y + 1.8]]); c.fill(); c.restore();
  // claws over the sill, and the mark of many landings
  for (const e of [-3.6, 2.6]) for (let i = 0; i < 3; i++) ink(c, [[x + e + i * 1.5, y + 12.6], [x + e - .3 + i * 1.7, y + 15.4], [x + e + i * 1.6, y + 17]], 1, '#d9a94e', .9, .5);
  for (let i = 0; i < 6; i++) ink(c, [[x - 6 + i * 2.2, y + 19.4 + r.pm(1)], [x - 7 + i * 2.5, y + 23 + r() * 5]], .55, 'rgba(236,212,160,.6)');
}
/** The owl with its eyes shut. */
function lids(c, r, x, y) {
  for (const e of [-3, 3.5]) {
    c.fillStyle = '#b3925f'; blob(c, ring(x + e, y - 3, 2.7, 2.7, 8, 0, r, .05)); c.fill(); c.fillStyle = 'rgba(92,66,40,.5)'; blob(c, ring(x + e, y - 4.2, 2.2, 1.2, 6)); c.fill();
    ink(c, [[x + e - 2.6, y - 2.9], [x + e - 1, y - 1.5], [x + e + 1.2, y - 1.4], [x + e + 2.6, y - 2.8]], .9, '#22140c', .5, .5);
    for (let i = 0; i < 4; i++) ink(c, [[x + e - 1.8 + i * 1.2, y - 1.8 + (i % 3 ? .3 : 0)], [x + e - 2.2 + i * 1.5, y - .3]], .35, '#22140c');
  }
}
function door(c, r, x, y) {
  const A = (k = 0) => [[x - 8 - k, y + k * .3], [x - 8.4 - k, y - 11], [x - 5 - k * .7, y - 19 - k * .7], [x + .6, y - 22.6 - k], [x + 6 + k * .7, y - 19 - k * .7], [x + 8.6 + k, y - 11], [x + 8 + k, y + k * .3]];
  blob(c, A(4), 1.4); c.fillStyle = '#1a130d'; c.fill(); blob(c, A(3), 1); c.fillStyle = '#8d7650'; c.fill(); hatch(c, r, x - 12, y - 26, 24, 26, 34, 1.4, 4, .4); blob(c, A(.8), .4); c.fillStyle = '#1b0f0a'; c.fill();
  blob(c, A(), .3); c.fillStyle = '#8b3f36'; c.fill(); c.save(); blob(c, A(), .3); c.clip(); c.fillStyle = 'rgba(232,146,110,.6)'; c.fillRect(x + 1.4, y - 24, 3, 25); c.fillStyle = 'rgba(40,14,14,.4)'; c.fillRect(x - 9, y - 24, 4, 25);
  for (const u of [-5, -1.8, 1.4, 4.7]) ink(c, [[x + u, y - 24], [x + u + .4, y - 10], [x + u, y + 1]], .55, INK, .9, .9); c.restore();
  c.fillStyle = '#26363a'; blob(c, ring(x + .2, y - 14.4, 2.9, 3.1, 8)); c.fill(); ink(c, [[x - 1.4, y - 13], [x + 1, y - 16]], .6, 'rgba(190,212,196,.6)'); ink(c, [...ring(x + .2, y - 14.4, 3.1, 3.3, 9), [x + 3.3, y - 14.4]], .8, INK, .9, .9); ink(c, [[x + .2, y - 17.6], [x + .3, y - 11.2]], .5); ink(c, [[x - 2.8, y - 14.4], [x + 3.2, y - 14.3]], .5);
  for (const v of [-5, -18]) ink(c, [[x - 8, y + v], [x - 3, y + v - .5], [x - 1.4, y + v + .7]], 1, '#14100c'); c.fillStyle = '#f0c867'; c.beginPath(); c.arc(x + 5.6, y - 8, .9, 0, TAU); c.fill();
  for (const [w, d] of [[9.5, 1], [12.5, 4.4]]) { blob(c, [[x - w, y + d], [x + w, y + d - .3], [x + w + 1, y + d + 2.8], [x - w - 1, y + d + 3]], .8); c.fillStyle = '#b89a68'; c.fill(); ink(c, [[x - w, y + d], [x + w, y + d - .3], [x + w + 1, y + d + 2.8], [x - w - 1, y + d + 3], [x - w, y + d]], .6); }
}
/** Lamplight: the little window, and what falls from it on the step and the roots. */
function lamp(c, r, x, y) {
  const g = c.createRadialGradient(x, y - 10, 2, x, y - 6, 34); g.addColorStop(0, 'rgba(255,196,104,.5)'); g.addColorStop(1, 'rgba(255,180,90,0)'); c.fillStyle = g; c.fillRect(x - 34, y - 40, 68, 68);
  c.fillStyle = 'rgba(255,206,120,.1)'; for (let i = 0; i < 3; i++) { blob(c, [[x - 11 - i * 4, y + 9 + i], [x - 4, y + 5], [x + 6, y + 5], [x + 13 + i * 5, y + 8 + i], [x + 9 + i * 5, y + 12 + i * 2], [x - 2, y + 12 + i * 3], [x - 12 - i * 3, y + 12 + i]], 4); c.fill(); }
  c.fillStyle = '#ffdc8c'; blob(c, ring(x + .2, y - 14.4, 2.9, 3.1, 8)); c.fill(); ink(c, [...ring(x + .2, y - 14.4, 3.1, 3.3, 9), [x + 3.3, y - 14.4]], .8, INK, .9, .9); ink(c, [[x + .2, y - 17.6], [x + .3, y - 11.2]], .5); ink(c, [[x - 2.8, y - 14.4], [x + 3.2, y - 14.3]], .5);
}
function raven(c, x, y) {
  // Nevermore. The head is drawn apart, so it can turn.
  blob(c, [[x - 18, y + 11], [x - 13, y + 4], [x - 7, y - 3], [x - 1, y - 9.5], [x + 4, y - 12], [x + 8.6, y - 10], [x + 8.6, y - 4], [x + 5, y + 1.6], [x - 1, y + 4.4], [x - 8, y + 7.4], [x - 13, y + 10]], .8); c.fillStyle = '#10141a'; c.fill();
  c.fillStyle = '#10141a'; c.beginPath(); for (let i = 0; i < 5; i++) pen(c, [[x - 9, y + 3 + i], [x - 14, y + 7 + i * .8], [x - 19 + i * 1.6, y + 11.5 + i * .6]], 1.3, i, 1, .1); c.fill();
  c.fillStyle = 'rgba(126,160,166,.75)'; c.beginPath(); for (let i = 0; i < 9; i++) pen(c, [[x + 3 - i * 1.6, y - 6 + i], [x - 1 - i * 1.6, y - 2 + i * 1.1], [x - 5 - i, y + 2 + i * .7]], .5, i); for (let i = 0; i < 6; i++) pen(c, [[x + 6 - i * .7, y - 6 + i * 1.3], [x + 5 - i, y - 4 + i * 1.4]], .4, i); c.fill();
  ink(c, [[x + 1, y + 3], [x + 1.6, y + 8]], .9, '#10141a', 1, 1); ink(c, [[x + 4, y + 2], [x + 4.6, y + 7.6]], .9, '#10141a', 1, 1);
}
function ravenHead(c, x, y, k) {
  const X = v => x + 5.6 + v * k;
  blob(c, [[X(-5), y - 7.6], [X(-4.2), y - 13], [X(-.6), y - 16.4], [X(3), y - 16], [X(5), y - 14.6], [X(9), y - 14], [X(13.4), y - 10.8], [X(8.6), y - 11.2], [X(4.8), y - 10.6], [X(4.4), y - 7], [X(.6), y - 4.6], [X(-3), y - 5]], .6); c.fillStyle = '#10141a'; c.fill();
  c.fillStyle = '#10141a'; c.beginPath(); for (let i = 0; i < 4; i++) pen(c, [[X(3 - i * 1.2), y - 8], [X(3.6 - i * 1.4), y - 3.4 + (i % 2)]], 1, i, 1, .05); c.fill();
  c.fillStyle = 'rgba(126,160,166,.7)'; c.beginPath(); pen(c, [[X(5), y - 13.6], [X(8.6), y - 13], [X(12), y - 11.3]], .5, 1); for (let i = 0; i < 4; i++) pen(c, [[X(-1 - i * .8), y - 14.6 + i * 1.6], [X(-3 - i * .4), y - 12 + i * 1.7]], .4, i); c.fill();
  c.fillStyle = '#ffe6a6'; c.beginPath(); c.arc(X(2.6), y - 13.2, .8, 0, TAU); c.fill(); c.fillStyle = '#10141a'; c.beginPath(); c.arc(X(2.8), y - 13.1, .36, 0, TAU); c.fill();
}
function guineaPig(c, r, x, y) {
  blob(c, [[x - 9, y], [x - 9.6, y - 5], [x - 5, y - 9], [x + 2, y - 9], [x + 7, y - 7.4], [x + 10, y - 3], [x + 8, y]], .8); c.fillStyle = '#c08a58'; c.fill(); c.fillStyle = '#f3e2c0'; blob(c, [[x - 2, y], [x - 3, y - 8.6], [x + 2, y - 8.8], [x + 3, y]], 1); c.fill();
  c.fillStyle = '#6b3d28'; blob(c, ring(x + 4, y - 7.4, 2, 1.5, 6, .5)); c.fill(); hatch(c, r, x - 9, y - 8, 16, 7, 34, 2.7, 2.4, .35); ink(c, [[x - 9, y], [x - 9.6, y - 5], [x - 5, y - 9], [x + 2, y - 9], [x + 7, y - 7.4], [x + 10, y - 3], [x + 8, y], [x - 9, y]], .7, INK, .7, .7); c.fillStyle = '#0c0806'; c.beginPath(); c.arc(x + 6.8, y - 4.8, .8, 0, TAU); c.fill();
}
/** What is left of a chapel, far off, and its bats. */
function ruin(c, r, x) {
  const y = hillA(x) + 3, C = 'rgb(74,99,97)', E = 'rgba(34,58,60,.7)';
  const P = [[x - 15, y + 3], [x - 15, y - 6], [x - 12.6, y - 8], [x - 11, y - 5.6], [x - 7, y - 9], [x - 4.4, y - 8.4], [x - 4.6, y - 21], [x - 3.4, y - 23.4], [x - 2, y - 21.6], [x - .4, y - 25], [x + 1.4, y - 22], [x + 3, y - 22.6], [x + 3.4, y - 9], [x + 5.4, y - 7], [x + 6, y - 3], [x + 9, y - 4.6], [x + 9.6, y + 3]];
  blob2(c, P); c.fillStyle = C; c.fill(); for (let i = 1; i < P.length - 1; i++) ink(c, [P[i - 1], P[i]], .6, E, .8, .8);
  c.fillStyle = 'rgba(214,160,136,.95)'; blob(c, [[x - 1.9, y - 11.6], [x - 1.8, y - 15.4], [x - .6, y - 17.4], [x + .7, y - 15.4], [x + .7, y - 11.6]]); c.fill(); ink(c, [[x - .6, y - 17], [x - .5, y - 11.6]], .4, E);
  hatch(c, r, x - 14, y - 7, 22, 8, 26, 1.2, 3, .3); hatch(c, r, x - 4.4, y - 21, 3, 18, 14, 1.4, 3, .3);
  c.fillStyle = 'rgba(80,106,102,.4)'; for (let i = 0; i < 4; i++) { blob(c, [[x - 18 + r.pm(3), y + 5], [x - 13, y - 1 - r() * 2], [x - 3, y - 2 - r() * 2], [x + 8, y - 1 - r() * 2], [x + 14 + r.pm(3), y + 5]], 2); c.fill(); }   // brambles up to its knees
  c.fillStyle = 'rgba(28,44,48,.85)'; c.beginPath(); for (const [a, b, z] of [[-9, -34, 1.2], [8, -40, .9], [15, -31, .7], [2, -47, .6]]) for (const k of [-1, 1]) pen(c, [[x + a, y + b], [x + a + k * 1.8 * z, y + b - 1.7 * z], [x + a + k * 3.2 * z, y + b - .8 * z], [x + a + k * 4.4 * z, y + b + .7 * z]], 1.5 * z, a, 1, .1); c.fill();
}
function moth(c, x, y, s, a) {
  c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s);
  for (const k of [-1, 1]) { const P = [[0, -1], [k * 5, -7], [k * 11, -7], [k * 9, -1], [k * 3, 1.4]], Q = [[0, 1], [k * 5, 1], [k * 7.4, 6], [k * 4, 8], [k * .8, 4]]; for (const S of [Q, P]) { blob(c, S, .5); c.fillStyle = S == P ? '#f4e3bb' : '#dcb98c'; c.fill(); ink(c, [...S, S[0]], .6, '#3b2618', .7, .7); } c.fillStyle = '#a8584a'; c.beginPath(); c.arc(k * 7, -4.4, 1.2, 0, TAU); c.fill(); for (let i = 0; i < 4; i++) ink(c, [[k * 1, -.6], [k * (5 + i * 1.6), -5.8 + i * 1.5]], .25, '#3b2618'); ink(c, [[k * .4, -3], [k * 1.6, -6.4], [k * 3.6, -8]], .4, '#3b2618'); }
  ink(c, [[0, -3.6], [0, 0], [0, 5]], 2.4, '#4d3423', .7, .5); c.restore();
}
function toadstool(c, r, x, y, s, C = '#b5493f') {
  ink(c, [[x, y], [x + s * .06, y - s * .5], [x + s * .1, y - s]], s * .3, '#17110d', 1, .8); ink(c, [[x, y - .3], [x + s * .06, y - s * .5], [x + s * .1, y - s]], s * .2, '#ead9b0', 1, .8);
  const P = [[x - s * .62, y - s * .8], [x - s * .4, y - s * 1.3], [x + s * .1, y - s * 1.55], [x + s * .6, y - s * 1.25], [x + s * .8, y - s * .74], [x + s * .1, y - s * .66]]; blob(c, P, .4); c.fillStyle = C; c.fill(); c.fillStyle = 'rgba(255,214,176,.6)'; blob(c, ring(x + s * .3, y - s * 1.22, s * .26, s * .14, 6, .4)); c.fill();
  ink(c, [...P, P[0]], max(.45, s * .08), INK, .7, .7); c.fillStyle = '#f8ead0'; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(x + s * (-.3 + i * .27), y - s * (1.02 + (i % 2) * .2), s * .065, 0, TAU); c.fill(); }
}
function island(c, r) {
  const top = spline([[24, 622], [52, 613], [92, 607], [130, 601], [176, 597], [222, 599], [268, 603], [312, 609], [346, 615], [368, 622]], 4), bot = spline([[368, 622], [350, 630], [318, 633], [290, 640], [246, 639], [214, 645], [170, 643], [128, 646], [92, 637], [58, 635], [36, 629], [24, 622]], 4);
  const all = top.concat(bot), inside = () => { c.beginPath(); all.forEach((p, i) => { const y = p[1] + (N(p[0] * 9, p[1] * 9) - .5) * 3; i ? c.lineTo(p[0], y) : c.moveTo(p[0], y); }); c.closePath(); };
  inside(); c.fillStyle = '#26402f'; c.fill(); c.save(); inside(); c.clip();
  for (let i = 0; i < 90; i++) { const x = r.in(20, 370), y = r.in(596, 648), v = .16 + (616 - y) / 70 + (x - 180) / 700 + r.pm(.24); c.fillStyle = rgb(r() < .16 ? mix(LEAF(v), [120, 84, 56], .6) : LEAF(v), .5); blob(c, ring(x, y, r.in(6, 24), r.in(1.6, 5), 7, r.pm(.1), r, .4), 2); c.fill(); }
  c.restore();
  // stones and wet earth at the waterline
  for (let x = 30; x < 364; x += r.in(5, 19)) {
    let y = 630; for (const p of bot) if (abs(p[0] - x) < 3) y = p[1]; if (r() < .28) continue;
    const s = r.in(2.4, 7.5), P = ring(x, y - s * .15, s, s * r.in(.45, .7), 7, r.pm(.2), r, .22), v = r.in(.3, .55);
    blob(c, P, .8); c.fillStyle = rgb(mix(BARK(v), [84, 112, 108], .4)); c.fill(); c.save(); blob(c, P, .8); c.clip(); c.fillStyle = 'rgba(238,220,170,.55)'; blob(c, ring(x + s * .3, y - s * .5, s * .6, s * .25, 6, .2, r, .3)); c.fill(); hatch(c, r, x - s, y - s * .4, s * 1.3, s, 7, .9, 2.4, .35); c.restore(); ink(c, [...P, P[0]], .75, INK, .6, .6);
  }
  hatch(c, r, 30, 604, 330, 36, 260, .1, 6, .45, (x, y) => y > 604 + abs(x - 190) * .06 && y < 638 - abs(x - 190) * .06);
}
function grass(c, r, n, behind) {
  for (let i = 0; i < n; i++) {
    const cx = r.in(28, 362), tuft = 2 + floor(r() * 7), e = abs(cx - 190) / 172, y = behind ? 598 + e * e * 19 + r() * 3 : lerp(606 + e * 10, 641 - e * 13, r()); if (!behind && cx > 226 && cx < 300 && y < 622) continue; if (!behind && cx > 178 && cx < 222 && y < 630) continue;
    for (let k = 0; k < tuft; k++) { const l = r.in(3, 12) * (behind ? 1.2 : .85), a = -PI / 2 + r.pm(.9), x = cx + r.pm(4), v = .3 + (cx - 180) / 620 + r.pm(.4); ink(c, [[x, y], [x + cos(a) * l * .4, y + sin(a) * l * .6], [x + cos(a) * l * 1.15, y + sin(a) * l * .95]], r.in(.55, 1.3), r() < .3 ? 'rgba(18,28,20,.9)' : rgb(LEAF(v + .08)), 1, .05); }
    if (r() < .1) { const fx = cx + r.pm(4), fy = y - r.in(5, 10), C = r.pick(['#f3d6c0', '#e79a94', '#f6e9b8']); ink(c, [[cx, y], [fx, fy]], .5, '#2c4030'); c.fillStyle = C; for (let k = 0; k < 5; k++) { c.beginPath(); c.ellipse(fx + cos(k * 1.26) * 1.1, fy + sin(k * 1.26) * 1, .95, .7, k * 1.26, 0, TAU); c.fill(); } c.fillStyle = '#6b3d1c'; c.fillRect(fx - .3, fy - .3, .7, .7); }
  }
}
function fern(c, r, x, y, l, a) {
  const P = spline([[x, y], [x + cos(a) * l * .5, y + sin(a) * l * .7], [x + cos(a) * l * 1.1, y + sin(a) * l * .72]], 1.6); ink(c, P, .7, '#17261c', 1, .2);
  P.forEach((p, i) => { const t = i / P.length, s = l * .3 * sin(PI * min(1, t * .8 + .2)); for (const k of [-1, 1]) { c.fillStyle = rgb(LEAF(.42 + k * .1 + r.pm(.2))); c.beginPath(); willowLeaf(c, p[0], p[1], a + k * 1.1 + t * .5, s, s * .16, 0); c.fill(); } });
}

/* ---------- the tree ---------- */
const FORK = [
  [[152, 392], [128, 366], [104, 350], [78, 354], [56, 378], [44, 404]],
  [[157, 386], [142, 336], [112, 296], [86, 282], [62, 292], [42, 322]],
  [[165, 378], [160, 322], [136, 272], [122, 236], [98, 212], [72, 212]],
  [[178, 374], [182, 318], [170, 262], [184, 214], [176, 184], [160, 168]],
  [[190, 376], [208, 322], [216, 272], [236, 238], [240, 208], [256, 192]],
  [[198, 382], [228, 336], [262, 312], [296, 300], [324, 292], [344, 318]],
  [[206, 392], [240, 362], [276, 350], [312, 360], [336, 362], [352, 392]],
];
function buildTree(r, girth = 1) {
  const slim = lerp(girth, 1, .25), cx = t => 180 - 17 * sin(PI * clamp(t) ** .8) + 5 * sin(t * 7), wd = t => slim * (t < .3 ? lerp(38, 23, smooth(0, .3, t)) : lerp(23, 29, smooth(.6, 1, t))) - 2 * sin(t * 9);
  const S = [], n = 15;
  for (let i = 0; i < n; i++) {
    const th = lerp(-1.75, 1.75, i / (n - 1)) + r.pm(.12), q = 1.05, ang = t => th + q * (t - .5) * (1 + .2 * sin(i * 2.2)), b0 = ang(0), P = [];
    // root
    const s0 = sin(b0), f = max(0, cos(b0)), bx = cx(0) + wd(0) * s0, reach = r.in(34, 92) * (.25 + abs(s0)) * (s0 < 0 ? 1.1 : 1), sg = s0 < 0 ? -1 : 1;
    const tx = bx + sg * reach, ty = 616 + f * r.in(12, 26) + r() * 5;
    P.push([tx + sg * r.in(3, 12), ty + r.in(1, 6), .4], [tx + r.pm(5), ty + r.pm(4), 1.3], [lerp(bx, tx, .74), lerp(603, ty, .82) - r() * 5, 2.4 + r() * 1.4], [lerp(bx, tx, .4) + r.pm(5), lerp(600, ty, .5) - r.in(0, 6), 4.4 + r() * 2], [lerp(bx, tx, .12), 595 + f * 7, 6.6 + r() * 2]);
    for (let t = .1; t < 1; t += .115) P.push([cx(t) + wd(t) * sin(ang(t)), 604 - t * 208, (6.8 + 2.4 * sin(t * 8 + i * 3.1)) * r.in(.82, 1.25) * girth]);
    const slot = clamp((sin(ang(1)) + 1) / 2 * 6.99, 0, 6.99) | 0; S.push({ P, slot, z: cos(ang(.45)), i, th });
  }
  const seen = {};
  S.sort((a, b) => a.z - b.z);
  for (const s of S) {
    const k = seen[s.slot] = (seen[s.slot] || 0) + 1, B = FORK[s.slot], cut = k == 1 ? 6 : 4 + (k & 1);
    B.slice(0, cut).forEach((p, j) => s.P.push([p[0] + (k > 1 ? r.pm(5) + (k - 2) * 3 : 0), p[1] + (k > 1 ? r.pm(6) + k * 1.4 : 0) - (k > 1 && j > 2 ? j * 3.4 : 0), [6.6, 5.4, 4.3, 3.2, 2, .7][j] * (k > 1 ? .8 : 1.06) * girth]));
    if (cut < 6) s.P[s.P.length - 1][2] = .7;
    s.S = spline(s.P, 2.6); s.fork = r() < .75 ? (() => { const m = s.S[floor(r.in(10, 18))], d = sign(m[0] - 180), l = r.in(12, 30); return spline([[m[0] + d * l, m[1] + r.in(7, 13), .3], [m[0] + d * l * .7, m[1] + r.in(4, 9), 1], [m[0] + d * l * .3, m[1] + r.in(-1, 3), 1.7], [m[0], m[1], 2.2]], 2.2); })() : null;
  }
  // boughs nobody claimed still need to grow
  FORK.forEach((B, k) => { if (!seen[k]) S.unshift({ z: -1, S: spline([[182 + (k - 3) * 5, 430, 6], ...B.map((p, j) => [...p, [6.6, 5.4, 4.3, 3.2, 2, .7][j]])], 2.6) }); });
  const T = [], tips = [];
  FORK.forEach((B, k) => {
    const M = spline(B, 3); tips.push([...M[M.length - 1], sign(B[5][0] - 180)]);
    for (let q = 0; q < 6; q++) {
      const m = M[floor(M.length * clamp(.34 + q * .115 + r.pm(.05), 0, .97))], d = r() < .72 ? sign(m[0] - 178 + r.pm(30)) : -sign(m[0] - 178), l = r.in(18, 46) * (1 - q * .08), a = -r.in(.3, 1.25);
      const e = [m[0] + d * cos(a) * l, m[1] + sin(a) * l * .8], P = spline([[m[0], m[1], 2.1], [m[0] + d * cos(a) * l * .4 + r.pm(4), m[1] + sin(a) * l * .55, 1.5], [...e, .95], [e[0] + d * l * .35, e[1] + l * .1, .4]], 2.4);
      T.push(P); tips.push([e[0], e[1], d], [P[P.length >> 1][0], P[P.length >> 1][1], d]);
      if (r() < .6) { const s = P[floor(P.length * r.in(.3, .6))]; T.push(spline([[s[0], s[1], 1.1], [s[0] + r.pm(8), s[1] - r.in(5, 12), .7], [s[0] + r.pm(16), s[1] - r.in(12, 24), .3]], 2.2)); }
    }
  });
  return { S, T, tips };
}
const sign = v => v < 0 ? -1 : 1;

/* ---------- the plan: where everything grows, the same every day ---------- */
const SEED = 1911, R = k => dice(SEED * 31 + k * 7919);
const OWL = [163, 466], DOOR = [200, 607], RAVEN = [285, 205], PILE = [268, 614];
const STRIPS = 9, ORDER = [4, 3, 5, 2, 6, 1, 7, 0, 8];
const ROOM = [8, 20, 48, 96, 330];     // how many leaf places the tree offers at each stage
let PLAN = null;
export function plan() {
  if (PLAN) return PLAN;
  makeNoise();
  const tree = buildTree(R(4)), tips = tree.tips, rl = R(5), rx = R(11), rk = R(12), back = [], front = [], crown = [];
  for (const [x, y, d] of tips) {
    if (y > 420) continue;
    if (rl() < .62) back.push(lock(rl, x + rl.pm(12), y + rl.pm(8), rl() < .8 ? d : -d, { n: 3 + floor(rl() * 3) }));
    if (rl() < .74) front.push(lock(rl, x, y, rl() < .86 ? d : -d));
  }
  // a short feathery crown, so the top is never bald
  for (const [x, y, d] of tips) for (let i = 0; i < 2; i++) crown.push(lock(rl, x + rl.pm(16), y + rl.pm(8), rl() < .7 ? d : -d, { n: 2 + floor(rl() * 3), end: y + rl.in(14, 74) }));
  // and more of everything for an old tree
  for (const [x, y, d] of tips) if (y < 420 && rx() < .5) { const l = lock(rx, x + rx.pm(18), y + rx.pm(10), rx() < .8 ? d : -d); l.late = 1; front.push(l); }
  // leave the raven his piece of moon
  for (const l of [...front, ...crown]) l.F = l.F.filter(f => !f.P.some(p => p[0] > 262 && p[0] < 318 && p[1] > 168 && p[1] < 218));
  const alive = A => A.filter(l => l.F.length);
  let id = 0; for (const l of [...front, ...back, ...crown]) for (const f of l.F) { f.id = id++; f.rank = l.late ? 1 + rk() * .3 : rk(); }
  const F = alive(front);
  F.map(l => ({ l, m: l.F.reduce((a, f) => a + f.P[f.P.length - 1][0], 0) / l.F.length })).sort((a, b) => a.m - b.m).forEach((o, k, A) => { o.l.g = min(STRIPS - 1, floor(k / A.length * STRIPS)); });

  // Places for books: spread out as widely as they can be, and among young fronds first.
  const slots = [], r = R(8);
  const free = p => !(p[0] < 24 || p[0] > 366 || p[1] < 206 || p[1] > 606 || hypot(p[0] - OWL[0], p[1] - OWL[1]) < 36 || hypot(p[0] - DOOR[0], p[1] - 596) < 42 || hypot(p[0] - 264, p[1] - 296) < 20 || (p[0] > 232 && p[0] < 304 && p[1] > 550) || (p[0] > 292 && p[1] > 590) || (p[0] < 170 && p[1] < 222) || (p[0] > 256 && p[1] < 232));
  ROOM.forEach((room, st) => {
    const cand = [];
    for (const l of F) for (const f of grown(l, st)) for (let k = 0; k < 4; k++) {
      const j = floor((f.P.length - 2) * r.in(.16, 1)), p = f.P[j], t = r(); if (!p || !free(p)) continue;
      let d = 1e9; for (const s of slots) d = min(d, hypot(s.x - p[0], (s.y - p[1]) * .85)); cand.push({ x: p[0], y: p[1], f: f.id, j, g: l.g, t, d });
    }
    if (!slots.length && cand.length) cand.reduce((a, c) => hypot(c.x - 96, c.y - 318) < hypot(a.x - 96, a.y - 318) ? c : a).d = 1e10;
    while (slots.length < room) {
      let best = null, bv = -1; for (const c of cand) { const v = min(c.d, 78) * (.35 + c.t * .65) + (c.d > 1e9 ? 1e3 : 0); if (v > bv) { bv = v; best = c; } }
      if (!best || best.d < 9) break;
      slots.push(best); best.d = 0; for (const c of cand) c.d = min(c.d, hypot(c.x - best.x, (c.y - best.y) * .85));
    }
  });
  const base = Array.from({ length: STRIPS }, (_, g) => { const B = boxOf(F.filter(l => l.g === g), 4); return [B[0] + B[2] / 2, B[1]]; });
  return PLAN = { back: alive(back), front: F, crown: alive(crown), slots, base };
}
/** Places a tree with this many finished books can offer. */
export const roomAt = done => min(ROOM[stageFor(done)], plan().slots.length);
function boxOf(Ls, st, need) {
  let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
  for (const l of Ls) for (const f of grown(l, st, need)) for (const p of f.P) { a = min(a, p[0]); c = max(c, p[0]); b = min(b, p[1]); d = max(d, p[1]); }
  return a > c ? [0, 200, 2, 2] : [a - 14, b - 13, c - a + 28, d - b + 27];
}

/* ---------- put it together ---------- */
/** How the picture lies on a screen of this size. size: { w, h, over, head } in CSS pixels: the visible part,
 *  how far it runs on beneath the tab bar, and how much of the top the title needs. */
function layOut({ w: cw, h: ch, over = 0, head = 0 }) {
  const wide = cw / ch > 1.15, s = min(cw / 390, max(80, ch - (wide ? 6 : head)) / 602);           // screen = ((x + ox) * s, (y - top) * s)
  const foot = clamp(146 + (ch - (wide ? 6 : head)) / s, 744, 784), top = foot - ch / s, ox = (cw / s - 390) / 2, end = foot + over / s, L = -ox, Rr = 390 + ox;
  const dpr = min(3, window.devicePixelRatio || 1), q = s * min(dpr, Math.sqrt(3.3e6 / (cw * (ch + over))));
  const sheetOf = ([x, y, w, h], k = 1) => {                                   // a canvas over this part of the picture
    const e = document.createElement('canvas'), Q = q * k; e.width = Math.ceil(w * Q); e.height = Math.ceil(h * Q);
    e.style.cssText = `position:absolute;left:${(x + ox) * s}px;top:${(y - top) * s}px;width:${e.width / Q * s}px;height:${e.height / Q * s}px`;
    const c = e.getContext('2d'); c.setTransform(Q, 0, 0, Q, -x * Q, -y * Q); c.lineJoin = c.lineCap = 'round'; e.box = [x, y, e.width / Q, e.height / Q]; return c;
  };
  const crop = B => { const a = max(B[0], L), b = max(B[1], top); return [a, b, min(B[0] + B[2], Rr) - a, min(B[1] + B[3], end) - b]; };
  return { s, foot, top, ox, end, L, Rr, q, sheetOf, crop, toPx: (x, y) => [(x + ox) * s, (y - top) * s] };
}
/** The underpainting: a loose wash of the whole picture, quick enough to be there at once. */
export function sketch(size) {
  makeNoise();
  const lay = layOut(size), { L, Rr, top, end, sheetOf, crop } = lay, { w: cw, h: ch, over = 0 } = size;
  const root = document.createElement('div'); root.setAttribute('aria-hidden', 'true');
  root.style.cssText = `position:absolute;left:0;top:0;width:${cw}px;height:${ch + over}px;overflow:hidden;background:#1d3f46;contain:strict;pointer-events:none;transform-origin:0 0`;
  { const bq = min(.3, Math.sqrt(26000 / ((Rr - L) * (end - top)))), go = g => { let v; while (!(v = g.next()).done); return v.value; }, P = go(pigment(L, top, Rr - L, end - top, bq)), c = P.getContext('2d');
    c.setTransform(bq, 0, 0, bq, -L * bq, -top * bq); c.fillStyle = '#f3e3b8'; c.beginPath(); c.arc(MOON.x, MOON.y, MOON.r - 2, 0, TAU); c.fill(); P.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%'; root.append(P); lay.under = P;
    const G = sheetOf(crop([0, 130, 390, 530]), .34), r = dice(3); wash(G, [[34, 620], [120, 606], [190, 598], [270, 604], [360, 620], [250, 640], [130, 642]], [34, 58, 46], .8, 2, 3, r);
    wash(G, [[134, 616], [152, 590], [148, 530], [136, 470], [152, 400], [116, 320], [168, 372], [180, 240], [190, 370], [270, 320], [198, 392], [184, 440], [184, 530], [200, 590], [236, 612], [190, 604]], [52, 44, 34], .9, 2, 2, r);
    for (let i = 0; i < 70; i++) { const x = r.in(40, 350), y0 = 204 + abs(x - 185) ** 1.5 / 24 + r.pm(24), y1 = min(fallAt(x), y0 + r.in(60, 220)); ink(G, [[x, y0], [x + r.pm(8), lerp(y0, y1, .5)], [x + r.pm(10), y1]], r.in(9, 26), rgb(LEAF(r.in(.2, .5)), .4), .02, .02); }
    lay.ghost = G.canvas; root.append(G.canvas); }

  return { ...lay, el: root };
}
/** A finished picture that can be put on the page, taken off and put back at once. It grows out of its sketch. */
export function createScene(page, base0 = sketch(page)) {
  const t0 = performance.now(), marks = { hand: 0 }, { back, front, crown, slots, base } = plan(), { s, foot, top, ox, end, L, Rr, q, sheetOf, crop, toPx, el: root, under } = base0;
  const anims = [], timers = new Set(); let dead = false, on = false, calm = false, busy = false, first = true, stage = 0, items = [], size = 30, need = new Map(), needKey = {}, snailAt = [272, 578], blinkT = 0;
  const later = (f, ms) => { const t = setTimeout(() => { timers.delete(t); if (!dead) f(); }, ms); timers.add(t); return t; };

  const free = e => { e.width = e.height = 0; e.remove(); };
  const move = (e, K, o) => { if (!e.animate) return; const a = e.animate(K, { iterations: Infinity, direction: 'alternate', easing: 'ease-in-out', ...o }); a.pause(); anims.push(a); return a; };
  const sway = (e, i, [x, y], amt) => { e.style.transformOrigin = `${(x + ox) * s}px ${(y - top) * s}px`; const a = amt * (.7 + (i * 37 % 10) / 14); return move(e, [{ transform: `skewX(${-a}deg)` }, { transform: `skewX(${a * .8}deg)` }], { duration: 5200 + (i * 1733 % 3400), delay: -(i * 911 % 5000) }); };
  const wrap = () => { const e = document.createElement('div'); e.style.cssText = 'position:absolute;inset:0'; root.append(e); return e; };

  /* parts, from the back of the picture to the front; each repaints only when its key changes */
  const parts = [];
  const part = (name, key, paint, o = {}) => { const p = { name, key, paint, div: wrap(), cv: null, done: null, ...o }; parts.push(p); return p; };
  const always = () => 'x';

  part('sky', always, function* () {
    const h = HORIZON + 2 - top, c = sheetOf([L, top, Rr - L, h]), bq = min(q, 1.45, Math.sqrt(4.4e5 / ((Rr - L) * h)));
    const P = yield* pigment(L, top, Rr - L, h, bq); c.imageSmoothingQuality = 'high'; c.drawImage(P, L, top, P.width / bq, P.height / bq); P.width = 0; yield;
    stars(c, R(1), L, Rr, top); yield;
    const [m, ms] = yield* moonDisc(min(q, 3)); c.drawImage(m, MOON.x - ms / 2, MOON.y - ms / 2, ms, ms); m.width = 0;
    // a rag of cloud across its foot
    { const r = R(2); for (let i = 0; i < 9; i++) { const y = 219 + i * 3.4 + r.pm(3), x = 226 + r.in(0, 60) + i * 3, l = r.in(34, 92); ink(c, [[x, y], [x + l * .3, y - r.in(0, 3)], [x + l * .7, y + r.pm(2)], [x + l, y - 1]], r.in(2, 6), i % 3 ? 'rgba(70,104,98,.34)' : 'rgba(224,196,158,.3)', .05, .05); } }
    yield; ruin(c, R(13), 252); farShore(c, R(3), L, Rr); moth(c, 358, 262, .62, .5); yield; grain(c, 1); yield;
    c.save(); c.globalCompositeOperation = 'screen'; const g = c.createRadialGradient(MOON.x + 6, MOON.y - 8, 10, MOON.x, MOON.y, 128); g.addColorStop(0, 'rgba(255,240,196,.34)'); g.addColorStop(.4, 'rgba(255,232,180,.24)'); g.addColorStop(.52, 'rgba(236,214,160,.13)'); g.addColorStop(1, 'rgba(200,196,150,0)'); c.fillStyle = g; c.fillRect(MOON.x - 128, MOON.y - 128, 256, 256); c.restore();
    return c;
  });
  const water = part('water', () => stage + JSON.stringify(needKey), paintWater, { last: 1 });
  for (let k = 0; k < 2; k++) {
    const p = part('glint' + k, always, function* () { const g = sheetOf([250, 530, 110, 66]), r = R(60 + k); for (let i = 0; i < 26; i++) { const v = r(), y = 533 + v * 58, x = MOON.x + 14 + r.pm(5 + v * 18), l = r.in(2, 8); ink(g, [[x - l, y], [x, y + r.pm(.6)], [x + l, y]], r.in(.5, 1.3), 'rgba(255,246,214,.9)', .1, .1); } return g; }, { last: 1 });
    p.div.style.opacity = k ? .7 : .3; move(p.div, [{ opacity: k ? .95 : .1, transform: 'translateX(-1.5px)' }, { opacity: k ? .1 : .95, transform: 'translateX(1.5px)' }], { duration: 2600 });
  }
  const ghost = wrap(); ghost.append(base0.ghost); ghost.style.transition = 'opacity .9s';                                                         // the first loose wash of the tree, there while the rest is painted
  const far = part('back', () => '' + stage, function* () { const c = sheetOf(crop(boxOf(back, stage)), .75); for (const l of back) { paintLock(c, l, stage, 1); yield; } grain(c, .7); return c; });
  sway(far.div, 3, [185, 160], .35);
  const wood = part('wood', () => '' + stage, paintWood);
  const crowns = part('crown', () => '' + stage, function* () {
    const B = boxOf(crown, stage); B[2] = max(B[2], 340 - B[0]); const c = sheetOf(crop(B)), r = R(9), t = () => 1;
    limb(c, spline([[213, 292, 2], [226, 262, 2.8], [246, 236, 2.7], [268, 217, 2.2], [292, 213, 1.7], [314, 202, 1.1], [326, 204, .5]], 2.2), r, { detail: .8, shade: t }); limb(c, spline([[292, 213, 1.2], [304, 219, .9], [316, 219, .4]], 2.2), r, { shade: t }); limb(c, spline([[268, 217, 1.2], [272, 205, .8], [269, 196, .4]], 2.2), r, { shade: t });
    for (const [x, y, a] of [[326, 204, .6], [316, 219, 1], [309, 204, 1.6], [300, 216, 1.9], [269, 196, -1.2], [280, 214, 2]]) { c.fillStyle = '#33503c'; c.beginPath(); willowLeaf(c, x, y, a, r.in(7, 11), 1.2, .6); c.fill(); }
    for (const l of crown.slice().sort((a, b) => a.y - b.y)) if (!(l.x > 262 && l.x < 316 && l.y < 226)) { paintLock(c, l, stage); yield; }
    grain(c, .7); return c;
  });
  const small = (name, B, draw, div) => { const p = part(name, name === 'shell' || name === 'snail' ? () => '' + min(stage, 3) : always, function* () { const c = sheetOf(typeof B === 'function' ? B() : B); draw(c); grain(c, .8); return c; }); return p; };
  const ravenBox = [RAVEN[0] - 24, RAVEN[1] - 20, 48, 36];
  const birds = [small('raven', ravenBox, c => raven(c, ...RAVEN)), small('head1', ravenBox, c => ravenHead(c, ...RAVEN, 1)), small('head2', ravenBox, c => ravenHead(c, ...RAVEN, -1))];
  for (const p of [crowns, ...birds]) sway(p.div, 5, [185, 330], .22); birds[2].div.style.opacity = 0;
  const strips = [], leaves = [];
  for (const g of ORDER) {
    const mine = front.filter(l => l.g === g).sort((a, b) => b.y - a.y);
    const p = part('strip' + g, () => stage + (needKey[g] || ''), function* () { const c = sheetOf(crop(boxOf(mine, stage, need))); for (const l of mine) { paintLock(c, l, stage, 0, need); yield; } grain(c, .6); return c; });
    sway(p.div, g, base[g], .75); strips.push(p);
  }
  // book leaves hang in front of the fronds, one sheet to a strip, breathing with it
  for (const g of ORDER) {
    const mine = () => items.filter(b => b.g === g && !b.fresh);
    const p = part('leaves' + g, () => mine().map(b => b.key).join(), function* () {
      const M = mine(); if (!M.length) return null;
      let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const m of M) { const z = m.S * 1.15; a = min(a, m.x - z); c = max(c, m.x + z); b = min(b, m.y - z); d = max(d, m.y + z); }
      const X = sheetOf(crop([a, b, c - a, d - b])); for (const m of M) { drawItem(X, m); yield; } grain(X, .6); return X;
    }, { g, leaf: 1, quick: 1 });
    sway(p.div, g, base[g], .75); leaves[g] = p;
  }
  const lid = small('lids', [OWL[0] - 9, OWL[1] - 8, 19, 10], c => lids(c, R(52), ...OWL)); lid.div.style.opacity = 0;
  const light = small('lamp', [DOOR[0] - 34, DOOR[1] - 40, 68, 68], c => lamp(c, R(53), ...DOOR)); light.div.style.transition = 'opacity .5s';
  const snailBox = () => [snailAt[0] - 12, snailAt[1] - 14, 30, 17];
  const snail = small('snail', snailBox, c => snailBody(c, ...snailAt)); small('shell', snailBox, c => snailShell(c, R(54), ...snailAt)); snail.div.style.transition = 'transform .45s ease-in,opacity .1s .38s';
  const tight = foot < 770, fishAt = [tight ? 64 : 104, min(682, foot - 79)];
  const fish = part('fish', always, function* () {
    const [x, y] = fishAt, f = sheetOf([x - 46, y - 28, 92, 56]); f.save(); f.translate(x, y); fishes(f, R(50)); f.restore(); f.globalCompositeOperation = 'source-atop'; f.fillStyle = 'rgba(40,92,96,.16)'; f.fillRect(x - 50, y - 40, 110, 80);
    const r = R(51); f.fillStyle = 'rgba(190,214,190,.5)'; f.beginPath(); for (let i = 0; i < 16; i++) { const a = x + r.in(-42, 28), b = y + r.in(-22, 23), l = r.in(8, 22); pen(f, [[a, b], [a + l * .3, b - .8], [a + l * .7, b + .8], [a + l, b]], r.in(.5, 1.2), i); } f.fill(); f.globalCompositeOperation = 'source-over'; grain(f, .8); return f;
  }, { last: 1 });
  fish.div.style.transformOrigin = `${(fishAt[0] + ox) * s}px ${(fishAt[1] - top) * s}px`; move(fish.div, [{ transform: 'translate(-5px,2px) rotate(-4deg)' }, { transform: 'translate(7px,-2px) rotate(5deg)' }], { duration: 9000 });
  { const r = R(70); for (let i = 0; i < 12; i++) {
    const x = r.in(24, 366), y = i < 4 ? r.in(640, 700) : r.in(400, 600), z = r.in(4, 10), A = [r.pm(14), -r.in(4, 16), r.pm(22), r.pm(16)], dur = r.in(4200, 8800), del = -r() * 6000;
    const p = part('fly' + i, always, function* () { const f = sheetOf([x - z, y - z, z * 2, z * 2], .7), g = f.createRadialGradient(x, y, 0, x, y, z); g.addColorStop(0, 'rgba(255,248,200,1)'); g.addColorStop(.13, 'rgba(255,232,140,.95)'); g.addColorStop(.3, 'rgba(250,214,110,.3)'); g.addColorStop(1, 'rgba(240,200,90,0)'); f.fillStyle = g; f.fillRect(x - z, y - z, z * 2, z * 2); return f; }, { last: 1 });
    p.div.style.cssText = `position:absolute;left:0;top:0;width:0;height:0;opacity:.8`; move(p.div, [{ transform: 'translate(0,0)', opacity: .1 }, { transform: `translate(${A[0]}px,${A[1]}px)`, opacity: 1 }, { transform: `translate(${A[2]}px,${A[3]}px)`, opacity: .25 }], { duration: dur, delay: del });
  } }

  /** Roots, trunk, boughs, the island and everything that lives on it. */
  function* paintWood() {
    const c = sheetOf(crop([4, 140, 382, 512])), w = R(7), girth = [.74, .83, .93, 1, 1.04][stage], tree = buildTree(R(4), girth), more = [.5, .65, .85, 1, 1][stage];
    island(c, w); yield; grass(c, R(14), 60, 1); yield;
    // moonlight comes from the right: that flank of the trunk is bright, the far one keeps its shadow
    const shade = (x, y) => clamp(1.1 - .26 * smooth(500, 330, y) * smooth(120, 0, abs(x - 182)) - (x < 158 && y > 420 ? .1 : 0) + .5 * smooth(160, 204, x) * smooth(340, 430, y) + .12, .3, 1.7);
    for (const P of tree.T) { limb(c, P, w, { detail: .5, shade }); yield; }
    c.fillStyle = '#17150f'; c.beginPath(); for (const p of [[150, 602], [146, 540], [146, 470], [148, 392], [204, 392], [188, 470], [188, 540], [208, 602]]) c.lineTo(174 + (p[0] - 174) * lerp(1, girth, .8), p[1]); c.fill();
    for (const b of tree.S) { if (b.fork) limb(c, b.fork, w, { shade, detail: .7 }); limb(c, b.S, w, { shade, detail: 1 }); yield; }
    { const r = R(15); for (const b of tree.S) { const e = b.S[3]; if (e && e[1] > 600) for (let i = 0; i < 9; i++) { const x = e[0] + r.pm(9), y = e[1] + 2 + r.pm(3), l = r.in(3, 8), a = -PI / 2 + r.pm(.9); ink(c, [[x, y], [x + cos(a) * l * .4, y + sin(a) * l * .6], [x + cos(a) * l, y + sin(a) * l]], r.in(.5, 1.2), rgb(LEAF(r.in(.15, .7))), 1, .05); } } }
    const rk = R(16); for (const [x, y, k] of [[186, 514, 5], [148, 556, 4.4], [172, 408, 4], [226, 352, 2.6], [122, 304, 2.4], [190, 556, 3]]) knot(c, rk, x, y, k);
    yield; owl(c, R(17), ...OWL); yield;
    // ivy, a little higher every year
    for (const [V, n, v] of [[[[142, 612], [150, 584], [142, 556], [152, 528], [145, 502], [150, 486]], 30, 0], [[[150, 584], [162, 566], [160, 546], [170, 530]], 13, 1], [[[146, 520], [139, 500], [142, 474], [141, 448], [152, 430], [150, 410]], 17, 2]]) {
      if (stage < v) continue; const r = R(80 + v); let S = spline(V, 1.5); S = S.slice(0, max(8, S.length * (v ? 1 : more * 1.1))); ink(c, S, 1.3, INK, .9, .3); ink(c, S.map(p => [p[0] + .3, p[1]]), .5, '#8a7a4c', .9, .3);
      for (let i = 0; i < n * 1.7 * more; i++) {
        const p = S[floor(r() * S.length)], a = r() * TAU, z = r.in(1.7, 3.9), x = p[0] + cos(a) * z * 1.1, y = p[1] + sin(a) * z * 1.1, b = a + r.pm(.5), pt = (g, k) => [x + cos(b + g) * z * k, y + sin(b + g) * z * k];
        const P = [pt(PI, .3), pt(2.45, .85), pt(1.7, .82), pt(.75, .62), pt(0, 1.2), pt(-.75, .62), pt(-1.7, .82), pt(-2.45, .85)]; blob(c, P, .3); c.fillStyle = rgb(LEAF(r.in(.2, .8))); c.fill(); ink(c, [...P, P[0]], .45, INK, .8, .8); ink(c, [pt(PI, .5), [x, y], pt(0, .9)], .25, 'rgba(240,236,190,.7)');
      }
      yield;
    }
    door(c, R(18), ...DOOR); const rf = R(19);
    [[128, 612, 20, -2.4], [133, 612, 17, -1.2], [122, 616, 14, -2.8], [236, 606, 17, -.7], [232, 606, 13, -1.8], [56, 618, 13, -2.2], [60, 618, 14, -.9], [330, 616, 13, -.8]].slice(0, 3 + stage * 2).forEach(a => fern(c, rf, ...a));
    snailAt = books(c, R(20 + 90), ...PILE, 2 + min(stage, 3)); guineaPig(c, R(21 + 90), 304, 621);
    [[104, 622, 9], [112, 625, 5.5], [97, 625, 4.6, '#c07a4a'], [228, 624, 5, '#c9995a'], [341, 624, 5.4]].slice(0, 2 + stage).forEach(a => toadstool(c, rf, ...a));
    yield; grass(c, R(22 + 90), 62, 0); grain(c); return c;
  }

  /** The lake: washes, then the finished tree turned over and pulled about, then light and pen. */
  function* paintWater() {
    const h = end - HORIZON, c = sheetOf([L, HORIZON, Rr - L, h]), bq = min(q, 1.45, Math.sqrt(3.2e5 / ((Rr - L) * h))), r = R(40);
    const P = yield* pigment(L, HORIZON, Rr - L, h, bq); c.imageSmoothingQuality = 'high'; c.drawImage(P, L, HORIZON, P.width / bq, P.height / bq); P.width = 0; yield;
    c.fillStyle = 'rgba(255,217,138,.35)'; for (let i = 0; i < 5; i++) c.fillRect(26 + r.pm(2), HORIZON + 3 + i * 3.4, r.in(3, 9), .7);
    const sh = 640, k = q * .5, H = min(196, end - sh + 5), sq = .42, tmp = document.createElement('canvas'), tw = tmp.width = Math.ceil(390 * k), tc = tmp.getContext('2d'); tmp.height = Math.ceil(196 * k);
    tc.setTransform(k, 0, 0, -sq * k, 0, sh * sq * k); for (const p of [far, wood, crowns, ...strips, ...leaves]) if (p.cv) tc.drawImage(p.cv, ...p.cv.box);
    tc.globalCompositeOperation = 'source-atop'; tc.fillStyle = 'rgba(38,84,84,.22)'; tc.fillRect(0, -2000, 390, 4000);
    const st = max(1, Math.round(q * .8)) / q;
    for (let y = 0; y < H; y += st) {
      const v = y / 196, off = (N(y * 3.1, 20) - .5) * (4 + v * 26) + sin(y * .55 + sin(y * .13) * 2) * (.6 + v * 2.2); c.globalAlpha = .86 * (1 - v * .55) * (.62 + .5 * N(y * 2.3, 99));
      const sy = min(y * k, tmp.height - 1); c.drawImage(tmp, 0, sy, tw, min(st * k, tmp.height - sy), off, sh - 5 + y, 390, st);
    }
    c.globalAlpha = 1; tmp.width = 0; yield;
    // moonlight coming over the water in dabs
    for (let i = 0; i < 190; i++) { const v = r() ** 1.05, y = HORIZON + 3 + v * 262, wd = 5 + v * 27, x = MOON.x + 14 + r.pm(wd) + sin(y * .12) * 4, l = r.in(3, 9 + v * 13); if (y > 596 && y < 646) continue; ink(c, [[x - l, y], [x, y + r.pm(1)], [x + l, y]], r.in(.6, 1.5 + v * 1.1), `rgba(255,238,194,${r.in(.4, .9) * (1 - v * .35)})`, .1, .1); }
    yield;
    // pen ripples
    const n = (Rr - L) / 390; c.fillStyle = 'rgba(12,34,40,.5)'; c.beginPath(); for (let i = 0; i < 150 * n; i++) { const v = r(), y = HORIZON + 4 + v * 266, x = r.in(L, Rr), l = r.in(4, 12) + v * r() * 44, P = []; for (let t = 0; t <= 8; t++) P.push([x + t / 8 * l, y + sin(t * 1.1 + i) * (.4 + v * .9)]); pen(c, P, r.in(.25, .8), i); } c.fill();
    c.fillStyle = 'rgba(214,228,196,.5)'; c.beginPath(); for (let i = 0; i < 130 * n; i++) { const v = r(), y = HORIZON + 4 + v * 260, x = r.in(L, Rr), l = r.in(4, 10) + v * r() * 34, P = []; for (let t = 0; t <= 8; t++) P.push([x + t / 8 * l, y + sin(t + i) * (.4 + v * .8)]); pen(c, P, r.in(.25, .8), i); } c.fill(); yield;
    // light licking the edge of the island
    for (let i = 0; i < 46; i++) { const x = r.in(30, 360), e = abs(x - 190) / 172; ink(c, [[x, 647 - e * e * 20 + r() * 6], [x + r.in(5, 18), 647 - e * e * 20 + r() * 6]], r.in(.4, 1), `rgba(236,226,186,${r.in(.2, .6)})`); }
    const d = foot - 784; lily(c, r, 48, 733 + d + (tight ? 22 : 0), 17, 1); lily(c, r, 104, 752 + d, 11, 0); lily(c, r, 344, 742 + d, 15, 1); if (!tight) lily(c, r, 24, 662, 8, 0); lily(c, r, 303, 762 + d, 9, 0); yield;
    boat(c, r, 354, 584); reeds(c, r, L + 6, foot + 16, 26, 1); reeds(c, r, Rr - 5, foot + 16, 24, -1); grain(c, 1); return c;
  }

  function drawItem(c, b) {
    const r = dice(b.n * 101 + 7);
    if (b.kind === 'bud') catkin(c, r, b.x, b.y, b.S, b.a - PI / 2); else bookLeaf(c, r, b.x, b.y, b.S, b.a, b.kind === 'rose', items.length > 16 ? .55 : 1);
  }

  /* the painter: works in short sittings, so nothing else has to wait */
  const turn = g => { const a = performance.now(), v = g.next(); marks.hand += performance.now() - a; return v; };   // marks.hand: time spent painting, waiting left out
  async function work() {
    if (busy || dead) return; busy = true; let t = performance.now();
    const rest = async () => { await new Promise(r => setTimeout(r)); t = performance.now(); };
    for (;;) {
      const todo = parts.filter(p => p.done !== p.key()), p = (!first && todo.find(p => p.quick)) || todo.find(p => !p.last && !p.leaf) || todo.find(p => p.leaf) || todo[0]; if (!p) break;
      const key = p.key(), g = p.paint(); let v;
      try { while (!(v = turn(g)).done) if (performance.now() - t > (first && on ? 28 : 9)) { await rest(); if (dead) return; } } catch (e) { console.error(e); v = { value: null }; } // one part failing must not cost her the picture
      hang(p, v.value && v.value.canvas); p.done = key; marks[p.name] = Math.round(performance.now() - t0);
    }
    busy = false;
    if (first) { first = false; animate(); marks.all = Math.round(performance.now() - t0); later(() => { ghost.style.opacity = 0; later(() => { [...ghost.children].forEach(free); free(under); ghost.remove(); }, 1000); }, 500); api.onready && api.onready(); }
  }
  function hang(p, cv) {
    const old = p.cv, slow = on && !p.quick; p.cv = cv || null;
    if (cv) { if (slow) { cv.style.opacity = 0; cv.style.transition = 'opacity .7s'; } p.div.prepend(cv); if (old && slow) p.div.append(cv); if (slow) { cv.getBoundingClientRect(); requestAnimationFrame(() => { cv.style.opacity = 1; }); } }
    if (old) { if (!slow) free(old); else { old.style.transition = 'opacity .7s'; later(() => { old.style.opacity = 0; later(() => free(old), 750); }, 700); } }
  }

  const animate = () => { calm = matchMedia('(prefers-reduced-motion: reduce)').matches; for (const a of anims) calm ? a.cancel() : on && !first && !document.hidden ? a.play() : a.pause(); clearTimeout(blinkT); if (on && !calm) blinkT = setTimeout(() => { if (!document.hidden) blink(); animate2(); }, 6000 + Math.random() * 7000); };
  const animate2 = () => { if (on && !dead && !calm) blinkT = setTimeout(() => { if (!document.hidden) blink(); animate2(); }, 7000 + Math.random() * 9000); };
  const blink = (n = 1) => { const shut = v => { lid.div.style.opacity = v; }; shut(1); later(() => { shut(0); if (n > 1) later(() => blink(n - 1), 130); }, calm ? 700 : n > 1 ? 150 : 210); };
  const vis = () => animate(); document.addEventListener('visibilitychange', vis);
  let lit = true, turned = false, home = 0;
  const FINDS = [
    [() => OWL, 20, () => blink(2)],
    [() => [RAVEN[0] + 1, RAVEN[1] - 4], 21, () => { turned = !turned; birds[1].div.style.opacity = turned ? 0 : 1; birds[2].div.style.opacity = turned ? 1 : 0; }],
    [() => [DOOR[0], DOOR[1] - 9], 19, () => { lit = !lit; light.div.style.opacity = lit ? 1 : 0; }],
    [() => [snailAt[0] + 1, snailAt[1] - 6], 17, () => { const st = snail.div.style; st.transformOrigin = `${(snailAt[0] + ox) * s}px ${(snailAt[1] - 2 - top) * s}px`; st.transform = 'scale(.3,.5)'; st.opacity = 0; clearTimeout(home); home = setTimeout(() => { st.transform = ''; st.opacity = 1; }, 4200); }],
  ];

  const api = {
    el: root, marks, places: [], onready: null, onlost: null, toPx, scale: s, foot,
    get ready() { return !first; },
    get area() { return [...root.querySelectorAll('canvas')].reduce((a, c) => a + c.width * c.height, 0); },
    /** list: [{ id, n, kind: 'leaf'|'rose'|'bud', slot, nth, fresh }], done: finished books */
    show(list, done) {
      stage = stageFor(done); size = done < 16 ? 30 : Math.round(lerp(30, 13.5, clamp(Math.log(done / 16) / Math.log(12))) / 1.5) * 1.5;
      const was = new Map(items.map(b => [b.id, b])); need = new Map();
      items = list.map(b => {
        const p = slots[b.slot], r = dice(b.n % 1e6 + 3), sd = (p.x < 180 ? -1 : 1) * (b.nth % 2 ? -1 : 1), S = b.kind === 'bud' ? max(18, size * .8) : size * (done >= 16 ? r.in(.84, 1.24) : r.in(.92, 1.1)), edge = p.x < 62 ? 1 : p.x > 328 ? -1 : 0, lean = b.kind === 'bud' ? r.in(.05, .4) : r.in(.25, .95), a = PI / 2 - (edge ? edge * (lean * .7 - .2) : sd * lean);   // near the edge of the page they lean in
        need.set(p.f, max(need.get(p.f) || 0, p.j)); const x0 = p.x, y0 = p.y + b.nth * size * .6;
        const it = { ...b, g: p.g, S, a, x0, y0, x: x0 + cos(a) * S * .5, y: y0 + sin(a) * S * .5 }; it.key = [b.id, b.kind, b.slot, b.nth, S, list.length > 16].join(':'); it.el = (was.get(b.id) || {}).el; return it;
      });
      // only leaves hanging where this stage would not yet have a frond need a word with the painter
      needKey = {}; for (const l of front) for (const f of l.F) { const j = need.get(f.id); if (j === undefined) continue; const [g] = [grown({ F: [f] }, stage)[0]]; if (!g || g.P.length < j + 4) needKey[l.g] = (needKey[l.g] || '') + '|' + f.id + '.' + j; else need.delete(f.id); }
      for (const [id, b] of was) { const now = items.find(i => i.id === id); if (b.el && !(now && now.fresh && now.key === b.key)) { free(b.el); if (now) now.el = null; } }
      for (const b of items) if (b.fresh && !b.el) { const z = b.S * 1.15, c = sheetOf([b.x - z, b.y - z, z * 2, z * 2]); drawItem(c, b); b.el = c.canvas; b.el.className = 'tree-wait'; b.el.style.transformOrigin = `${(b.x0 - b.x + z) * s}px ${(b.y0 - b.y + z) * s}px`; leaves[b.g].div.append(b.el); }
      api.places = items.map(b => ({ id: b.id, x: (b.x + ox) * s, y: (b.y - top) * s }));
      work();
    },
    /** Let the waiting leaves open, one after another. */
    open() {
      const F = items.filter(b => b.fresh);
      F.forEach((b, i) => {
        const wait = calm ? 0 : i * 140; b.el.style.animationDelay = wait + 'ms'; b.el.classList.replace('tree-wait', 'tree-open');
        setTimeout(() => { if (dead) return; const now = items.find(x => x.id === b.id); if (!now || !now.fresh) return; now.fresh = false; const e = now.el, p = leaves[now.g], put = () => p.done === p.key() ? free(e) : later(put, 50); now.el = null; work(); if (e) put(); }, calm ? 60 : wait + 2000);
      });
    },
    /** A quiet surprise, if there is one here. */
    find(px, py, reach = 1) {
      const x = px / s - ox, y = py / s + top;
      for (const [at, rad, act] of FINDS) { const [a, b] = at(); if (hypot(x - a, y - b) < max(rad, 22 / s) * reach) { act(); return true; } }
      return false;
    },
    enter(host) { on = true; if (root.parentNode !== host) host.prepend(root); animate(); later(() => { if (on && !intact() && api.onlost) api.onlost(); }, 60); },
    leave() { on = false; root.remove(); animate(); },
    destroy() { dead = true; on = false; clearTimeout(blinkT); clearTimeout(home); timers.forEach(clearTimeout); document.removeEventListener('visibilitychange', vis); anims.forEach(a => a.cancel()); root.querySelectorAll('canvas').forEach(c => { c.width = c.height = 0; }); root.remove(); },
  };
  /** An iPhone short of memory may quietly empty a canvas. */
  function intact() { const p = parts[0]; if (!p.cv) return true; const t = document.createElement('canvas'); t.width = t.height = 1; const c = t.getContext('2d'); c.drawImage(p.cv, p.cv.width >> 1, p.cv.height >> 1, 1, 1, 0, 0, 1, 1); return c.getImageData(0, 0, 1, 1).data[3] > 0; }
  marks.under = Math.round(performance.now() - t0);
  return api;
}
export { blob, wash, pen, spline, grain, bookLeaf, catkin, rgb, LEAF, BARK, N, hatch, makeNoise };

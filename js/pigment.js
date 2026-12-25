// The slow arithmetic behind the picture: paper, sky, water and moon, worked out one speck at a time.
// js/scene.js uses it directly, and also sends it out as a helper that works beside the page (the last
// lines), so the tree can be inked while the sky is still being mixed. It must import nothing and touch no page.
const { sin, abs, min, max, atan2, floor, exp } = Math;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
export const MOON = { x: 291, y: 192, r: 53 }, HORIZON = 523;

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
let NF = null;
export let NG = null;
export function makeNoise() {
  if (NF) return;
  const r = dice(77);
  NF = new Float32Array(NS * NS); NG = new Float32Array(NS * NS);
  const X0 = new Int32Array(NS), X1 = new Int32Array(NS), SX = new Float64Array(NS); let amp = 1, tot = 0;
  for (let p = 4; p <= 128; p *= 2) {
    const L = new Float32Array(p * p).map(() => r()), c = NS / p;
    for (let x = 0; x < NS; x++) { const gx = x / c, x0 = X0[x] = floor(gx), fx = gx - x0; X1[x] = (x0 + 1) % p; SX[x] = fx * fx * (3 - 2 * fx); }
    for (let y = 0; y < NS; y++) {
      const gy = y / c, y0 = floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy), a = y0 * p, b = (y0 + 1) % p * p;
      for (let x = 0; x < NS; x++) {
        const x0 = X0[x], x1 = X1[x], sx = SX[x];
        const t = L[a + x0] + (L[a + x1] - L[a + x0]) * sx, u = L[b + x0] + (L[b + x1] - L[b + x0]) * sx;
        NF[y * NS + x] += (t + (u - t) * sy) * amp;
      }
    }
    tot += amp; amp *= .55;
  }
  for (let i = 0; i < NF.length; i++) { NF[i] = clamp((NF[i] / tot - .5) * 1.9 + .5); NG[i] = r(); }
}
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
/** A colour ramp looked up by 0..1. */
export function ramp(...stops) {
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

/* ---------- sky, far shore and water ---------- */
export const hillA = x => 487 + (N(x * .55 + 20, 30) - .5) * 62 + sin(x * .013 + 1) * 9;
export const hillB = x => 508 + (N(x * 1.1 + 140, 90) - .5) * 34 - exp(-(((x - 352) / 48) ** 2)) * 13;
const BLOOMS = [[52, 176, 46], [338, 74, 38], [150, 112, 30], [22, 330, 36], [372, 318, 30], [232, 92, 22], [70, 742, 34], [318, 760, 40], [210, 700, 28]];
/** Returns the dots of a part of the picture: { W, H, D }. */
export function* pigment(x0, y0, w, h, q) {
  const W = Math.ceil(w * q), H = Math.ceil(h * q), D = new Uint8ClampedArray(W * H * 4);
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
  return { W, H, D };
}
export function* moonDots(q) {
  const R = MOON.r, S = R * 2 + 6, W = Math.ceil(S * q), D = new Uint8ClampedArray(W * W * 4);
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
  return { W, H: W, D, S };
}

/* ---------- as a helper ---------- */
if (typeof document === 'undefined' && typeof self !== 'undefined' && typeof postMessage === 'function') {
  makeNoise();
  self.onmessage = ({ data: { id, what, args } }) => {
    const g = what === 'moon' ? moonDots(...args) : pigment(...args); let v; while (!(v = g.next()).done);
    self.postMessage({ id, dots: v.value }, [v.value.D.buffer]);
  };
}

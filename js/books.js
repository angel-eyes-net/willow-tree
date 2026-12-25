// The Books tab: a drawn bookcase, and the library card for one book.
// Every book is painted from its own id, so it always looks the same. The buttons lie, unseen, over the painting.
import { store } from './store.js';
import { h, sheet, ask, toast, today, hash } from './ui.js';
import { openQuote } from './quotes.js';
import { suggest } from './known.js';
import { INK, C, LEAF, N, dice, mix, rgb, hex, clamp, ink, line as rule, wash, blob, poly, ring, hatch, blooms, sprig, tube, shape, edge, sheetOfPaper, layPaper, grain, canvas, picture, dress, drawSpot, isCalm, isGliding } from './ink.js';

const STATUS = [['reading', 'Reading'], ['finished', 'Finished'], ['want', 'Want to read']];
const CLOTHS = 9;
const SEARCH_FROM = 9;
const NOT_SAVED = 'That didn’t save. What you wrote is still here, so try again.';

const text = x => typeof x === 'string' ? x : '';
const short = (s, n) => { const c = [...s]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : s; };
const plain = s => text(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const stars = b => Math.max(0, Math.min(5, Math.round(Number(b.rating) || 0)));
const newest = (a, b) => text(b.finishedOn).localeCompare(text(a.finishedOn)) || text(b.addedAt).localeCompare(text(a.addedAt));
const clothOf = b => hash(b.id || '') % CLOTHS;
const spoken = b => [text(b.title), text(b.author) && 'by ' + b.author, stars(b) && `${stars(b)} out of 5 leaves`].filter(Boolean).join(', ');
/* ---------- bindings ---------- */
const DARK = '#2a190f', PALE = '#f8ecca';
const CLOTH = [['#2f5c4c', PALE], ['#6f2d38', PALE], ['#dccba0', DARK], ['#2d475c', PALE], ['#a3b47d', '#0e160c'], ['#4c3a52', PALE], ['#d8a495', '#26090f'], ['#6c3f27', PALE], ['#1b3f46', '#f0dfa8']]
  .map(([a, b]) => [hex(a), b]);
const FACE = 'Figures,Fell,"Willow Text Ext","Iowan Old Style",Palatino,Georgia,serif';
const font = (size, slant) => `${slant ? 'italic ' : ''}400 ${size}px ${FACE}`;
const TAU = Math.PI * 2;

/** Resolves true if the book hand arrived only now, so measured things must be laid out again. */
let lettered = '';
function lettering(books) {
  if (!document.fonts || !document.fonts.load) return Promise.resolve(false);
  const all = books.map(b => text(b.title) + text(b.author)).join('').slice(0, 9000) + 'a1'; if (all === lettered) return Promise.resolve(false);
  const need = [font(16), font(16, true)].filter(f => { try { return !document.fonts.check(f, all); } catch (e) { return false; } });
  if (!need.length) { lettered = all; return Promise.resolve(false); }
  return Promise.race([Promise.all(need.map(f => document.fonts.load(f, all))).then(() => { fits.clear(); return true; }), new Promise(d => setTimeout(d, 4000, false))]).catch(() => false);
}

let ruler = null;
const fits = new Map();
/** Breaks words into lines no longer than len. Overlong words are broken where they must be. */
function lines(c, words, len) {
  const out = []; let now = '';
  for (let w of words) {
    if (now && c.measureText(now + ' ' + w).width <= len) { now += ' ' + w; continue; }
    if (now) out.push(now);
    while (c.measureText(w).width > len && [...w].length > 1) {
      const a = [...w]; let n = a.length - 1;
      while (n > 1 && c.measureText(a.slice(0, n).join('')).width > len) n--;
      out.push(a.slice(0, n).join('')); w = a.slice(n).join('');
    }
    now = w;
  }
  if (now || !out.length) out.push(now);
  return out;
}
/** The largest lettering that fits len by deep: {size, lines, lead}. */
function fit(words, len, deep, from, to, slant = false, most = 9) { // a word is only ever broken if nothing else will do
  words = short(text(words).trim(), 140);
  const key = [words, len | 0, deep | 0, from, to, slant, most].join('|'); let f = fits.get(key);
  if (f) return f;
  if (!ruler) ruler = document.createElement('canvas').getContext('2d');
  const W = words.split(/\s+/).filter(Boolean);
  for (let size = from; ; size -= .5) {
    ruler.font = font(size, slant);
    const lead = size * 1.08, room = Math.max(1, Math.min(most, Math.floor(deep / lead + .12))), L = lines(ruler, W, len);
    const broken = W.some(w => ruler.measureText(w).width > len);
    if (L.length <= room && !broken || size - .5 < to) {
      if (L.length > room) {
        let end = [...L[room - 1]];
        while (end.length > 1 && ruler.measureText(end.join('') + '…').width > len) end.pop();
        L.length = room; L[room - 1] = end.join('').trimEnd() + '…';
      }
      f = { size, lines: L, lead, broken, wide: Math.max(0, ...L.map(l => ruler.measureText(l).width)) }; break;
    }
  }
  if (fits.size > 3000) fits.clear();
  fits.set(key, f); return f;
}
/** Sets fitted lines centred on x, y. Pale lettering is stamped, so it has a dark lower edge. */
function letters(c, r, f, x, y, col, slant = false, align = 'center') {
  c.font = font(f.size, slant); c.textAlign = align; c.textBaseline = 'alphabetic';
  f.lines.forEach((l, i) => {
    c.save(); c.translate(x + r.pm(.5), y + (i - (f.lines.length - 1) / 2) * f.lead + f.size * .3 + r.pm(.35)); c.rotate(r.pm(.007));
    if (col === PALE || col === '#f0dfa8') { c.fillStyle = 'rgba(16,10,8,.6)'; c.fillText(l, .5, .8); }
    c.fillStyle = col; c.fillText(l, 0, 0); c.restore();
  });
}

/** Small tooled ornaments, s across. */
const DEVICES = {
  moon(c, r, s, col) { const a = -.5 + r.pm(.3), at = (R, t, d) => [Math.cos(t) * R + d * Math.cos(a), Math.sin(t) * R + d * Math.sin(a)], O = [], I = []; for (let i = 0; i <= 12; i++) { const t = a + .72 + i / 12 * (TAU - 1.44); O.push(at(s * .46, t, 0)); } for (let i = 11; i > 0; i--) { const t = a + 1.05 + i / 12 * (TAU - 2.1); I.push(at(s * .36, t, s * .17)); } c.fillStyle = col; blob(c, [...O, ...I], .4); c.fill(); },
  star(c, r, s, col) { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + .06, l = s * (k % 2 ? .24 : .5) * r.in(.85, 1.1); ink(c, [[0, 0], [Math.cos(a) * l * .5, Math.sin(a) * l * .5], [Math.cos(a) * l, Math.sin(a) * l]], s * .13, col, 1, .05); } },
  sprig(c, r, s, col) { for (const k of [-1, 1]) sprig(c, r, [[0, s * .45], [k * s * .1, s * .1], [k * s * .34, -s * .42]], 6, s * .36, { col: () => hexed(col), line: col }); },
  rose(c, r, s, col) { const P = []; for (let i = 0; i < 26; i++) { const a = i * .55, d = s * (.03 + i * .0125) * r.in(.88, 1.1); P.push([Math.cos(a) * d, Math.sin(a) * d - s * .1]); } ink(c, P, s * .075, col, .5, .8); ink(c, [[0, s * .22], [s * .03, s * .38], [-s * .04, s * .56]], s * .08, col, 1, .4); ink(c, [[0, s * .4], [s * .16, s * .3], [s * .27, s * .34]], s * .12, col, .2, .1); },
  drop(c, r, s, col) { c.fillStyle = col; blob(c, [[0, -s * .5], [s * .13, -s * .1], [s * .25, s * .2], [s * .13, s * .44], [-s * .12, s * .45], [-s * .25, s * .2], [-s * .1, -s * .12]], .4); c.fill(); },
  fishes(c, r, s, col) { ink(c, [[-s * .4, -s * .45], [-s * .16, -s * .2], [-s * .14, s * .18], [-s * .4, s * .45]], s * .1, col, .4, .4); ink(c, [[s * .4, -s * .45], [s * .15, -s * .2], [s * .17, s * .18], [s * .4, s * .45]], s * .1, col, .4, .4); ink(c, [[-s * .42, .4], [0, -.3], [s * .42, .3]], s * .08, col, .6, .5); },
  bat(c, r, s, col) { c.fillStyle = col; blob(c, [[0, -s * .1], [s * .06, -s * .2], [s * .1, -s * .08], [s * .3, -s * .26], [s * .58, -s * .02], [s * .42, 0], [s * .34, s * .13], [s * .2, s * .06], [0, s * .28], [-s * .2, s * .06], [-s * .34, s * .13], [-s * .42, 0], [-s * .58, -s * .02], [-s * .3, -s * .26], [-s * .1, -s * .08], [-s * .06, -s * .2]], .2); c.fill(); },
  heart(c, r, s, col) { ink(c, [[0, s * .42], [-s * .36, s * .02], [-s * .34, -s * .3], [-s * .1, -s * .33], [0, -s * .1]], s * .09, col, .4, .8); ink(c, [[0, -s * .12], [s * .14, -s * .36], [s * .38, -s * .24], [s * .33, s * .06], [0, s * .44]], s * .1, col, .8, .3); },
};
/** Corners that stay corners when a wash is laid over them. */
const square = Q => Q.flatMap((p, i) => { const q = Q[(i + 1) % Q.length]; return [.03, .1, .5, .9, .97].map(t => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); });
const NAMES = Object.keys(DEVICES);
const hexed = c => c.startsWith('#') ? hex(c) : C.cream;
const device = (c, r, name, x, y, s, col) => { c.save(); c.translate(x, y); c.rotate(r.pm(.08)); DEVICES[name](c, r, s, col); c.restore(); };
function tinyLeaf(c, r, x, y, l, col, a) {
  const u = [Math.cos(a), Math.sin(a)], at = (t, s) => [x + u[0] * l * t - u[1] * s, y + u[1] * l * t + u[0] * s];
  c.fillStyle = col; blob(c, [at(0, 0), at(.4, l * .24), at(1, r.pm(.6)), at(.45, -l * .22)], .3); c.fill();
}

/** What a book is bound in, worked out from its id. */
function binding(b) {
  const id = b.id || b.title, r = dice(hash(id + 'bound')), k = clothOf(b), base = CLOTH[k];
  const dark = base[1] === PALE || k === 8, t = r();
  return { col: dark ? mix(base[0], t < .55 ? [20, 16, 20] : [170, 120, 84], t < .55 ? r() * .42 : r() * .1) : mix(base[0], t < .5 ? [250, 236, 200] : [150, 120, 70], r() * .16), foil: base[1], kind: r.pick(['cloth', 'leather', 'leather', 'label', 'panel', 'vine', 'cloth', 'plain']), device: r.pick(NAMES), slant: r() < .38, caps: r() < .3, bands: 3 + (r() * 3 | 0), wear: r(), seed: hash(id) };
}
/** Pigment, weave or hide, and the round of the back, inside the current clip. up: lying down, lit from above. */
function clothe(c, r, B, w, h, up) {
  const col = B.col, lo = mix(col, [12, 12, 18], B.foil === PALE || B.foil === '#f0dfa8' ? .5 : .36), hi = mix(col, [255, 240, 204], .34);
  c.fillStyle = rgb(col); c.fillRect(-6, -6, w + 12, h + 12);
  blooms(c, r, 0, 0, w, h, [lo, hi, mix(col, lo, .4)], 9, .24);
  if (B.kind === 'leather') { c.fillStyle = rgb(lo, .4); for (let i = 0; i < 26; i++) { const s = r.in(.5, 1.5); blob(c, ring(r() * w, r() * h, s, s * 1.4, 5, r(), r, .5)); c.fill(); } }
  else { c.fillStyle = rgb(hi, .3); hatch(c, r, 1, 0, w - 2, h, h * .36, Math.PI / 2, 7, .45); c.fillStyle = rgb(lo, .34); hatch(c, r, 0, 0, w - 4, h, h * .36, 0, 6, .45); }
  const X = v => up ? w - v : v, band = (a, b, cl, al) => wash(c, [[X(a), -5], [X(b + r.pm(2)), -5], [X(b + r.pm(3)), h * .3], [X(b + r.pm(3)), h * .7], [X(b), h + 5], [X(a), h + 5]], cl, al, 2, .8, r);
  band(w * .74, w + 4, lo, .5); band(w * .88, w + 4, lo, .55); band(-4, w * .07, lo, .3); band(w * .13, w * .25, hi, .2);
  c.fillStyle = rgb(mix(lo, [10, 8, 10], .4), .55); hatch(c, r, up ? 0 : w * .86, 6, w * .1, h - 10, h * .2, up ? .5 : .5, 6, .5);
}
/** Rubbed corners, a scuff or two. */
function wearOut(c, r, B, w, h) {
  const pale = mix(B.col, [236, 214, 168], .6), n = 2 + B.wear * 6 | 0;
  for (let i = 0; i < n; i++) { const top = r() < .6, x = r.pick([1, w - 1, r() * w]); wash(c, ring(x, top ? r.in(0, 2) : h - r.in(0, 2), r.in(2, 7), r.in(1, 3.2), 6, r.pm(.3), r, .5), pale, .7, 2, .8, r); }
  c.fillStyle = rgb(pale, .5); for (let i = 0; i < 3 + B.wear * 8; i++) { const e = r() < .7 ? r.pick([1.2, w - 1.6]) : r() * w, y = r() * h; blob(c, ring(e, y, r.in(.3, .8), r.in(1.4, 6), 6, r.pm(.1), r, .4)); c.fill(); }
}
const outline = (r, w, h) => { const b = r.in(.8, 2.6), t = r.pm(1.2); return [edge(r, [0, 1.5 + t], [w * .5, -b], 'cut'), edge(r, [w * .5, -b], [w, 1.5], 'cut'), edge(r, [w, 1.5], [w - r() * .8, h], 'cut'), edge(r, [w, h], [0, h], 'cut'), edge(r, [0, h], [0, 1.5 + t], 'cut')].flat(); };

const boxed = B => B.kind === 'label' || B.kind === 'panel';
/** How tall and wide a book stands, and how its title is set. */
function measure(b, simple) {
  const id = b.id, B = simple ? { ...binding(b), kind: 'plain', caps: false } : binding(b), long = [...text(b.title)].length, H = 132 + hash(id + 'tall') % 11 * 5 + (long > 26 ? 8 : 0), W = 44 + hash(id + 'wide') % 6 * 3;
  const name = B.caps && long < 15 ? text(b.title).toUpperCase() : text(b.title), foot = stars(b) || B.kind === 'cloth' ? 25 : 17;
  let best = null;
  for (const w of [W, 56, 64]) { // a long title gets a thicker book, or loses its ornament
    if (w < W) continue;
    for (const head of B.kind === 'plain' || B.kind === 'vine' ? [18] : [41, 18]) {
      const f = fit(name, H - head - foot - (boxed(B) ? 13 : B.kind === 'leather' ? 10 : 4), w - (boxed(B) ? 21 : B.kind === 'vine' ? 24 : 16), 19, simple ? 11 : 13.5, B.slant, 3);
      const cut = f.lines[f.lines.length - 1].endsWith('…');
      const score = f.size - (cut || f.broken ? 12 : 0) + (head > 20 ? 2.2 : 0) - (w - W) * .13;
      if (!best || score > best.score) best = { score, f, w, head };
    }
  }
  if (!simple && (best.f.broken || best.f.lines[best.f.lines.length - 1].endsWith('…'))) return measure(b, true); // needs all the room there is
  return { b, B, w: best.w, h: Math.min(H, 184), f: best.f, head: best.head, foot };
}
/** A spine, its foot at x, y. a leans it. */
function drawSpine(c, m, x, y, a = 0) {
  const { B, w, h, f, b } = m, r = dice(B.seed);
  c.save(); c.translate(x, y); c.rotate(a); c.translate(0, -h);
  const P = outline(r, w, h);
  c.fillStyle = 'rgba(8,10,12,.3)'; for (const d of [2, 4, 7]) { c.save(); c.translate(d, d * .7); c.beginPath(); c.rect(-9, -9, w + 20, h + 9 - d * .7); c.clip(); poly(c, P); c.fill(); c.restore(); }
  c.save(); poly(c, P); c.clip(); clothe(c, r, B, w, h, false);
  const lo = rgb(mix(B.col, [10, 8, 12], .62), .85), hi = rgb(mix(B.col, [255, 238, 200], .5), .7), T = m.head - 2, F = h - m.foot, foil = B.foil;
  const across = (y, t, col, bow = 1.2) => ink(c, [[-1, y], [w * .3, y + bow], [w * .7, y + bow + r.pm(.4)], [w + 1, y + r.pm(.6)]], t, col, .9, .8);
  if (B.kind === 'leather') {
    across(T + 1.6, 3.4, lo); across(F + 1, 3.4, lo); across(13, 3.4, lo); if (B.bands > 4) { across(T + 3.4, .7, foil); across(F - 3, .7, foil); }
  } else if (B.kind === 'vine') { // a stem growing up one side
    across(7, .9, foil); across(h - 6, .9, foil); const S = [[w - 9, h - 24], [w - 5, h * .66], [w - 10, h * .4], [w - 6, 16]]; sprig(c, r, S, h / 9 | 0, 10, { col: () => hexed(foil), line: foil });
  } else if (B.kind === 'cloth' || B.kind === 'panel') {
    for (const [y, t] of [[6, 1.1], [9, .5], [T - 1, .6], [F + 1, .6], [h - 6, 1.1], [h - 9, .5]]) if (B.kind === 'cloth' ? y !== T - 1 || m.head > 20 : y < 10 || y > h - 10) across(y + r.pm(.5), t, foil);
  } else if (B.kind === 'label') { across(7, 1.6, foil); across(h - 7, 1.4, foil); } else { across(8, .9, foil); across(F + 2, .9, foil); }
  if (m.head > 20) device(c, r, B.device, w * .48, 9 + (T - 9) / 2 + .5, Math.min(19, w * .4), foil);
  let tone = foil;
  if (boxed(B)) { // a title pasted on, paper or dark leather
    const dark = foil !== PALE && foil !== '#f0dfa8', L = [[5, T + 2], [w - 6, T + 2.6], [w - 5.6, F - 1], [5.4, F - 1.6]], deep = B.kind === 'panel', paper = deep ? (dark ? [74, 34, 40] : r.pick([[34, 26, 28], [30, 44, 46], [66, 26, 32]])) : dark ? [246, 236, 206] : [232, 214, 170]; tone = deep ? PALE : DARK;
    poly(c, L.map(p => [p[0] + 1, p[1] + 1.4])); c.fillStyle = 'rgba(10,8,8,.4)'; c.fill(); poly(c, L); c.fillStyle = rgb(paper); c.fill(); wash(c, square(L), paper, .6, 2, .8, r); c.save(); poly(c, L); c.clip(); blooms(c, r, 4, T, w - 8, F - T, [mix(paper, [120, 80, 40], .4), mix(paper, [255, 246, 220], .3)], 6, .2); c.restore();
    L.forEach((p, i) => rule(c, r, p, L[(i + 1) % 4], 1, INK, .7, .3)); const I = [[8, T + 5], [w - 9, T + 5.4], [w - 8.6, F - 4.2], [8.4, F - 4.4]]; I.forEach((p, i) => rule(c, r, p, I[(i + 1) % 4], .6, tone, .6));
  }
  c.save(); c.translate(w * (B.kind === 'vine' ? .41 : .49), (T + F) / 2 + (B.kind === 'leather' ? 0 : .5)); c.rotate(Math.PI / 2); letters(c, r, f, 0, 0, tone, B.slant); c.restore();
  const n = stars(b); for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; tinyLeaf(c, r, w * .48 + k * 7.2, h - 11.5 + Math.abs(k) * .7, 9, foil, -Math.PI / 2 + k * .24 + r.pm(.12)); }
  wearOut(c, r, B, w, h); c.restore();
  rule(c, r, [0, 2], [0, h], 1.1); rule(c, r, [w, 1], [w - .4, h], 1.9); ink(c, [[-.5, 2], [w * .25, -.6], [w * .6, -1], [w + .5, 1.6]], 1.6, INK, .8, .7); rule(c, r, [0, h - .4], [w, h - .4], 1.4);
  if (B.kind === 'leather') for (const [y, t] of [[9, 5], [T - 2, 6], [F - 4, 6]]) { // cords under the hide, standing proud of the back
    const Q = [[-1.6, y], [w * .5, y - .6], [w + 1.8, y + r.pm(.5)], [w + 1.8, y + t], [w * .5, y + t + .8], [-1.6, y + t]]; poly(c, Q); c.fillStyle = rgb(mix(B.col, [255, 230, 186], .1)); c.fill();
    c.save(); poly(c, Q); c.clip(); wash(c, [[w * .72, y - 3], [w + 4, y - 3], [w + 4, y + 9], [w * .74, y + 9]], mix(B.col, [10, 8, 12], .6), .7, 2, .6, r); ink(c, [[0, y + 1.4], [w * .3, y + 1], [w * .7, y + 1.4]], 1.3, hi, .6, .3); ink(c, [[-2, y + t - .4], [w * .5, y + t], [w + 2, y + t - .4]], 1.8, lo, 1, 1); c.restore(); ink(c, [...Q, Q[0]], 1, INK, .8, .8);
  }
  ink(c, [[2, 4.2], [w * .5, 2.4], [w - 2, 4]], .6, lo, .6, .6); ink(c, [[2.6, h * r.in(.1, .3)], [2.9, h * .5], [2.5, h * r.in(.6, .9)]], .5, lo);
  c.restore();
}

/** A front board, 106 by 154 on a ground of 112 by 162. */
function drawCover(c, b, x, y, ribbon = true) {
  const B = binding({ id: b.id || b.title, title: b.id ? '' : b.title }), r = dice(B.seed + 5), w = 104, h = 150;
  c.save(); c.translate(x + 1, y + 3);
  c.fillStyle = 'rgba(6,14,16,.24)'; for (const d of [2, 4, 6]) { poly(c, [[d, d], [w + d, d], [w + d, h + d * .7 + 2], [d, h + d * .7 + 2]]); c.fill(); }
  if (ribbon) { const q = r.in(70, 82); const e = r.pm(3), R = [[q - 4, h - 5], [q + 4, h - 5], [q + 5, h + 8], [q + 4 + e, h + 24], [q + e, h + 19.5], [q - 4 + e, h + 23], [q - 3, h + 8]]; poly(c, R.map(p => [p[0] + 2.4, p[1] + 1.4])); c.fillStyle = 'rgba(8,8,10,.4)'; c.fill(); poly(c, R); c.fillStyle = rgb(C.rose); c.fill(); c.save(); poly(c, R); c.clip(); wash(c, square([[q + 1, h], [q + 8, h], [q + 8, h + 28], [q + 1 + e, h + 28]]), C.wine, .5, 2, .8, r); c.restore(); R.forEach((p, i) => i && rule(c, r, p, R[(i + 1) % 7], 1.1)); }
  // the leaves of the book, seen at the fore edge and the foot
  const pages = [[8, h - 2], [w + 1, h - 2], [w + 1, 5], [w + 4, 7], [w + 3.6, h + 3], [9, h + 3.4]]; poly(c, pages); c.fillStyle = '#e6d5aa'; c.fill(); for (let i = 0; i < 3; i++) { rule(c, r, [w + 1.2 + i, 6], [w + 1 + i, h + 1], .4, 'rgba(70,46,24,.7)'); rule(c, r, [9, h + i * 1.1], [w + 2, h + i], .4, 'rgba(70,46,24,.7)'); } ink(c, [[w + 1, 4], [w + 4.4, 7], [w + 4, h * .5], [w + 4, h + 3.4]], 1.1); rule(c, r, [w + 4, h + 3.6], [8, h + 3.6], 1.2);
  const P = [edge(r, [0, 1], [w, 0], 'cut'), edge(r, [w, 0], [w, h], 'cut'), edge(r, [w, h], [0, h], 'cut'), edge(r, [0, h], [0, 1], 'cut')].flat();
  c.save(); poly(c, P); c.clip();
  const lo = mix(B.col, [10, 8, 14], B.foil === PALE || B.foil === '#f0dfa8' ? .5 : .34), hi = mix(B.col, [255, 238, 200], .35), foil = B.foil;
  c.fillStyle = rgb(B.col); c.fillRect(-4, -4, w + 8, h + 8); blooms(c, r, 0, 0, w, h, [lo, hi, mix(B.col, lo, .4)], 16, .2);
  c.fillStyle = rgb(hi, .3); hatch(c, r, 0, 0, w, h, 130, 0, 7, .45); c.fillStyle = rgb(lo, .3); hatch(c, r, 0, 0, w, h, 130, Math.PI / 2, 7, .45);
  wash(c, [[-4, -4], [9, -4], [10, h * .5], [9, h + 4], [-4, h + 4]], lo, .5, 2, .8, r); wash(c, [[w * .3, h + 6], [w + 6, h * .55], [w + 6, h + 6]], lo, .32, 3, 3, r);
  rule(c, r, [10.6, 1], [11, h], 1.2, rgb(lo, .9)); rule(c, r, [12.4, 1], [12.6, h], .6, rgb(hi, .7));
  const K = [[18, 8], [w - 7, 7.4], [w - 7.6, h - 8], [18.6, h - 7.6]], I = [[21.6, 11.6], [w - 10.6, 11], [w - 11, h - 11.4], [22, h - 11.2]]; K.forEach((p, i) => { rule(c, r, p, K[(i + 1) % 4], 1.1, foil, .8); rule(c, r, I[i], I[(i + 1) % 4], .5, foil, .6); });
  // the binder had four stamps for the corners, and used one to a book
  const stamp = b.id ? hash(b.id + 'corner') % 4 : 0, in4 = [[22, 12, 1, 1], [w - 11, 11.4, -1, 1], [w - 11, h - 12, -1, -1], [22, h - 12, 1, -1]];
  if (stamp === 0) for (const [px, py] of [[25, 15], [w - 14, 15]]) tinyLeaf(c, r, px, py, 8, foil, Math.atan2(h / 2 - py, 58 - px) + r.pm(.2));
  else if (stamp === 1) for (const [px, py, a, d] of in4.slice(0, 2)) { const Q = []; for (let i = 0; i < 6; i++) { const t = i / 5 * Math.PI / 2; Q.push([px + a * 9.5 * Math.cos(t) + r.pm(.3), py + d * 9.5 * Math.sin(t) + r.pm(.3)]); } ink(c, Q, 1, foil, .7, .7); ink(c, [[px + a * 2, py + d * 2.4], [px + a * 3.4, py + d * 3.6], [px + a * 4.6, py + d * 4.6]], 1.9, foil, .8, .3); }
  else if (stamp === 2) for (const [px, py, a, d] of in4) if (d > 0) sprig(c, r, [[px + a * 2, py + 19], [px + a * 2.6, py + 8], [px + a * 8, py + 2.6], [px + a * 20, py + 2]], 8, 6.5, { col: () => hexed(foil), line: foil }); else ink(c, [[px + a * 2, py - 7], [px + a * 3, py - 3], [px + a * 7, py - 2]], 1.1, foil, .2, .2);
  else for (const [px, py, a, d] of in4) for (const [u, v] of [[2.6, 2.6], [7.6, 2.4], [2.4, 7.6]]) { c.fillStyle = foil; blob(c, ring(px + a * u, py + d * v, 1.15, 1.2, 6, 0, r, .25)); c.fill(); }
  const m = 58, by = text(b.author).trim(), fa = by ? fit(by, 62, 28, 14, 11, true, 2) : null, foot = h - 19 - (fa ? fa.lines.length * fa.lead : 0);
  let ft = fit(b.title, 61, foot - 58, 21, 14, B.slant, 5), top = 53; if (ft.size < 16) { const wider = fit(b.title, 62, foot - 28, 18, 11, B.slant, 7); if (ft.broken || wider.size > ft.size || ft.lines[ft.lines.length - 1].endsWith('…')) { ft = wider; top = 20; }  if (ft.broken) { const whole = fit(b.title, 69, foot - 28, 13, 9.5, B.slant, 7); if (!whole.broken) { ft = whole; top = 20; } } }
  if (text(b.title).trim()) letters(c, r, ft, m, (top + foot) / 2, foil, B.slant);
  if (top > 30) device(c, r, B.device, m, 34, 27, foil);
  if (fa) { rule(c, r, [m - 11, foot + 1], [m + 10, foot], .7, foil); letters(c, r, fa, m, foot + 5 + fa.lines.length * fa.lead / 2, foil, true); }
  wearOut(c, r, B, w, h); c.restore();
  rule(c, r, [0, 1], [w, 0], 1.2); rule(c, r, [w, 0], [w, h], 1.7); rule(c, r, [w, h], [0, h], 1.8); rule(c, r, [0, h], [0, 1], 1.2); c.restore();
}

/** The book she took up last, lying open: a frontispiece and a title page. */
function drawOpen(c, b, x, y, w, h) {
  const B = binding(b), r = dice(B.seed + 9), m = w / 2, X = (k, v) => m + k * v * m;
  c.save(); c.translate(x, y);
  c.fillStyle = 'rgba(6,12,14,.26)'; for (const d of [2, 4, 6]) { poly(c, [[6, 15 + d], [w - 5 + d, 14 + d], [w - 4 + d, h - 2 + d * .7], [m, h + 3 + d * .8], [5, h - 2 + d * .7]]); c.fill(); }
  const E = [[4, 13], [m * .5, 10], [m - 5, 15], [m + 5, 15], [m * 1.5, 10], [w - 4, 13], [w - 3, h * .5], [w - 4, h - 3], [m * 1.5, h - 1], [m + 7, h + 3], [m - 7, h + 3], [m * .5, h - 1], [4, h - 3], [3, h * .5]]; // the boards, under the leaves
  poly(c, E); c.fillStyle = rgb(B.col); c.fill(); c.save(); poly(c, E); c.clip(); blooms(c, r, 0, 0, w, h, [mix(B.col, [10, 8, 14], .5), mix(B.col, [255, 238, 200], .3)], 24, .24); c.fillStyle = 'rgba(12,10,12,.4)'; hatch(c, r, 0, h - 18, w, 18, 90, .6, 7, .5); c.restore(); E.forEach((p, i) => rule(c, r, p, E[(i + 1) % E.length], 1.6, INK, .8, .3));
  for (const k of [-1, 1]) {
    const P = [[m, 26], [m, 17], [X(k, .012), 13.4], [X(k, .1), 7], [X(k, .4), 2.4], [X(k, .75), 4], [X(k, .93), 7], [X(k, .944), 7.6], [X(k, .947), 9], [X(k, .955), h * .5], [X(k, .95), h - 16], [X(k, .946), h - 14.4], [X(k, .93), h - 14.6], [X(k, .7), h - 18], [X(k, .35), h - 17], [X(k, .1), h - 12], [X(k, .012), h - 5.6], [m, h - 8], [m, h - 18]];
    c.save(); c.translate(k * 1.5, 5); blob(c, P); c.fillStyle = '#c9b488'; c.fill(); c.restore();
    for (let i = 4; i > 0; i--) { ink(c, [[m, h - 5 + i], [X(k, .1), h - 12 + i * 1.4], [X(k, .35), h - 17 + i * 1.5], [X(k, .7), h - 18 + i * 1.5], [X(k, .952), h - 14 + i * 1.5]], .6); ink(c, [[X(k, .947 + i * .005), 9 + i], [X(k, .955 + i * .005), h * .5], [X(k, .95 + i * .005), h - 14 + i]], .45); }
    c.save(); blob(c, P); c.clip(); layPaper(c, -10, -10, w + 20, h + 20, [250, 240, 212, .5], k + 3);
    wash(c, [[m, 4], [X(k, .1), 4], [X(k, .16), h * .4], [X(k, .07), h], [m, h]], C.tan, .7, 3, 2, r); wash(c, [[m, 4], [X(k, .05), 8], [X(k, .06), h * .5], [X(k, .03), h], [m, h]], [120, 84, 52], .5, 2, 1.4, r);
    wash(c, [[X(k, .8), 0], [X(k, 1), 0], [X(k, 1), h], [X(k, .86), h], [X(k, .92), h * .5]], C.tan, .35, 2, 3, r); c.restore();
    c.fillStyle = 'rgba(80,52,28,.5)'; hatch(c, r, k > 0 ? m + 3 : m - 13, 18, 8, h - 42, 34, k > 0 ? .1 : Math.PI - .1, 8, .5);
    ink(c, P.slice(1, 9), 1.2, INK, .7, .8); ink(c, P.slice(8, -1), 1.5, INK, .8, .8);
  }
  ink(c, [[m, 14], [m + .8, h * .5], [m, h - 3]], 1.7);
  // her page of pictures
  const pic = ['raven', 'moth', 'moon', 'lily', 'fox', 'candle', 'bat', 'key'][dice(B.seed + 21)() * 8 | 0], px = m * .5 + 1, pw = Math.min(m * .62, 104), ph = h - 58, py = 19;
  c.save(); c.translate(px, py + ph / 2); c.rotate(-.012); c.translate(-px, -py - ph / 2);
  const Q = [[px - pw / 2, py], [px + pw / 2, py - 1], [px + pw / 2 + 1, py + ph], [px - pw / 2, py + ph + 1]];
  wash(c, square(Q), mix(B.foil === PALE ? B.col : C.slate, C.cream, .55), .5, 3, 1.2, r); c.save(); poly(c, Q); c.clip(); blooms(c, r, px - pw / 2, py, pw, ph, [C.teal, C.gold, C.blush], 9, .16); wash(c, [[px - pw, py + ph * .8], [px, py + ph * .72], [px + pw, py + ph * .82], [px + pw, py + ph + 9], [px - pw, py + ph + 9]], C.moss, .45, 3, 2, r); c.restore();
  Q.forEach((p, i) => rule(c, r, p, Q[(i + 1) % 4], 1)); Q.forEach((p, i) => { const z = Q[(i + 1) % 4], s = q => [px + (q[0] - px) * .93, py + ph / 2 + (q[1] - py - ph / 2) * .94]; rule(c, r, s(p), s(z), .45); });
  const s = Math.min(pw, ph) * .82; drawSpot(c, pic, px - s / 2, py + (ph - s) / 2, s, { seed: 2 + B.seed % 5 }); c.restore();
  // the title
  const tx = m + m * .53, tw = m * .72, fa = text(b.author).trim() ? fit(b.author, tw, 34, 16, 13, true, 2) : null, foot = h - 42 - (fa ? fa.lines.length * fa.lead : 0), ft = fit(b.title, tw, foot - 46, 27, 14, B.slant, 6);
  device(c, r, B.device, tx, 25, 17, '#7c2f36'); letters(c, r, ft, tx, foot / 2 + 15, INK, B.slant);
  sprig(c, r, [[tx - 24, foot + 3], [tx - 8, foot + .6], [tx + 8, foot + 3], [tx + 25, foot + 1]], 8, 8, { line: '#4a3421' });
  if (fa) letters(c, r, fa, tx, foot + 10 + fa.lines.length * fa.lead / 2, '#3f2c1c', true);
  // the ribbon that keeps her place
  const R = [[m + 1, 12], [m + 8, h * .4], [m + 5, h * .8], [m + 15, h + 4], [m + 12, h + 17]]; ink(c, R, 7.6, INK, .8, 1); ink(c, R, 5.6, rgb(C.rose), .8, 1); ink(c, R.map(p => [p[0] - 1.4, p[1]]), 1, 'rgba(255,220,204,.7)', .5, .5);
  c.restore();
}

/** A book lying down, with its back to us. Returns nothing; the ribbon is tied afterwards. */
function drawLying(c, m, x, y) {
  const { b, B, w, h } = m, r = dice(B.seed + 3), lo = rgb(mix(B.col, [10, 8, 12], .62), .85), foil = B.foil;
  c.save(); c.translate(x, y); c.rotate(-Math.PI / 2); // now 0,0 is the lower left corner, x goes up and y to the right
  const P = outline(r, w, h);
  c.fillStyle = 'rgba(8,10,12,.3)'; for (const d of [2, 4]) { c.save(); c.translate(-d * .6, d); c.beginPath(); c.rect(d * .6, -9, w, h + 20); c.clip(); poly(c, P); c.fill(); c.restore(); }
  c.save(); poly(c, P); c.clip(); clothe(c, r, B, w, h, true);
  const across = (y, t, col) => ink(c, [[-1, y], [w * .4, y + 1], [w + 1, y + r.pm(.8)]], t, col, .9, .8);
  if (B.kind === 'leather') for (const y of [10, 56, h - 13]) { across(y + 2.6, 3, lo); across(y, 3.4, rgb(mix(B.col, [255, 236, 196], .12))); across(y + 1.9, .7, INK); }
  else for (const [y, t] of [[6, 1.2], [9.4, .5], [h - 7, 1.2], [h - 10.4, .5]]) across(y, t, foil);
  wearOut(c, r, B, w, h);
  c.save(); c.rotate(Math.PI / 2); // upright again
  const cy = -w * .5, L = m.set; letters(c, r, L.t, L.from, L.two ? cy - L.a.size * .52 : cy, foil, B.slant, 'left');
  if (L.a) letters(c, r, L.a, L.two ? L.from : h - 17, L.two ? cy + L.t.lead * L.t.lines.length / 2 + 1 : cy + 1, foil, true, L.two ? 'left' : 'right');
  c.restore(); c.restore();
  rule(c, r, [0, 2], [0, h - 1], 1.9); rule(c, r, [w, 1], [w, h - 1], 1.1); ink(c, [[0, 1], [w * .4, -1], [w, 1.4]], 1.6, INK, .8, .8); rule(c, r, [0, h - .4], [w, h - .4], 1.4);
  c.restore();
}

/* ---------- wood, and what else lives on the shelves ---------- */
const WOOD = [104, 72, 46];
function plank(c, r, x, y, w, h) {
  const P = [edge(r, [x, y], [x + w, y], 'cut'), edge(r, [x + w, y], [x + w - 1, y + h], 'cut'), edge(r, [x + w - 1, y + h], [x + 1, y + h], 'worn'), edge(r, [x + 1, y + h], [x, y], 'cut')].flat();
  c.fillStyle = 'rgba(6,12,14,.24)'; for (const d of [3, 6, 9]) { c.save(); c.translate(1, d); poly(c, P); c.fill(); c.restore(); }
  c.save(); poly(c, P); c.clip(); c.fillStyle = rgb(WOOD); c.fillRect(x - 3, y - 3, w + 6, h + 8);
  blooms(c, r, x, y - 4, w, h + 8, [[146, 104, 64], [70, 46, 32], [122, 88, 58], [84, 70, 50]], w / 13 | 0, .3);
  wash(c, [[x - 5, y - 3], [x + w * .5, y - 3], [x + w + 5, y - 3], [x + w + 5, y + 3.6], [x + w * .6, y + 4.4], [x - 5, y + 3.4]], [196, 150, 96], .6, 2, .6, r);
  wash(c, [[x - 5, y + h * .72], [x + w * .5, y + h * .8], [x + w + 5, y + h * .7], [x + w + 5, y + h + 5], [x - 5, y + h + 5]], [36, 24, 22], .5, 2, 1, r);
  const knots = [r.in(.08, .45), r.in(.55, .94)].map(k => [x + w * k, y + h * .58, r.in(2.4, 4)]);
  c.fillStyle = 'rgba(34,20,12,.75)'; c.beginPath(); c.fill();
  for (let i = 0; i < 5; i++) { const y0 = y + 5.5 + i * (h - 7) / 5, Q = []; for (let a = 0; a <= w; a += 7) { let v = y0 + (N(a * .5, i * 40 + x) - .5) * 3; for (const k of knots) { const d = (x + a - k[0]) / 11, u = y0 - k[1]; v += Math.sign(u || 1) * 3.4 * Math.exp(-d * d) * Math.exp(-Math.abs(u) / 5); } Q.push([x + a, v]); } let s = 0; while (s < Q.length - 2) { const n = 6 + r() * 16 | 0; ink(c, Q.slice(s, s + n + 1), r.in(.4, 1), 'rgba(34,20,12,.75)', .3, .2); s += n + (r() < .4 ? 1 : 0); } }
  for (const k of knots) { c.fillStyle = 'rgba(44,26,16,.8)'; blob(c, ring(k[0], k[1], k[2], k[2] * .6, 7, 0, r, .2), .4); c.fill(); }
  c.restore(); rule(c, r, [x, y], [x + w, y], 1.3); rule(c, r, [x - 1, y + h], [x + w, y + h], 2.1); rule(c, r, [x + 3, y + 4.4], [x + w - 4, y + 4], .6, 'rgba(30,18,12,.8)', 1, .9); rule(c, r, [x, y], [x + 1, y + h], 1.3); rule(c, r, [x + w, y], [x + w - 1, y + h], 1.7);
}
const ROWH = 214, BOARD = 17, POST = 13;
/** The dark back of the case and its two sides, painted twice per width and shared by every row. */
const cases = new Map();
function caseBack(w, n) {
  const id = w + '|' + n; if (cases.has(id)) return cases.get(id);
  const [e, c] = canvas(w, ROWH, dpr()), r = dice(300 + n * 17), h = ROWH; cases.set(id, e);
  c.fillStyle = '#2d2a26'; c.fillRect(4, 0, w - 8, h);
  c.save(); c.beginPath(); c.rect(4, 0, w - 8, h); c.clip(); blooms(c, r, 0, 0, w, h, [[62, 48, 36], [26, 34, 36], [74, 56, 40], [34, 44, 42]], 36, .28);
  let x = POST + r.in(40, 60); while (x < w - 40) { rule(c, r, [x, -6], [x + r.pm(1.5), h + 6], 1.5, '#14100d', 1.2, .4); rule(c, r, [x + 2, -6], [x + 2, h + 6], .5, 'rgba(170,130,88,.35)', 1.2, 1); x += r.in(50, 78); }
  c.fillStyle = 'rgba(16,12,10,.6)'; hatch(c, r, POST, 0, w - POST * 2, h, 90, Math.PI / 2, 26, .6); c.fillStyle = 'rgba(178,136,92,.2)'; hatch(c, r, POST, 0, w - POST * 2, h, 40, Math.PI / 2, 22, .6);
  wash(c, [[0, -8], [w, -8], [w, 14], [w * .7, 19], [w * .3, 15], [0, 20]], [8, 10, 12], .6, 3, 3, r); c.restore();
  for (const k of [0, 1]) { // the uprights
    const X = k ? w - POST - 2 : 2; c.save(); c.beginPath(); c.rect(X, 0, POST, h); c.clip(); c.fillStyle = rgb(WOOD); c.fillRect(X, 0, POST, h); blooms(c, r, X - 6, 0, POST + 12, h, [[146, 104, 64], [70, 46, 32], [120, 86, 56]], 14, .3); wash(c, [[X + (k ? -2 : POST * .66), -6], [X + (k ? 3 : POST + 3), -6], [X + (k ? 4 : POST + 3), h + 6], [X + (k ? -2 : POST * .7), h + 6]], [30, 20, 18], .55, 2, .6, r);
    c.restore(); for (let i = 0; i < 3; i++) rule(c, r, [X + 3 + i * 3, -9], [X + 3 + i * 3, h + 9], .6, 'rgba(34,20,12,.7)', 1.4, .9); rule(c, r, [X, -9], [X, h + 9], 1.5, INK, .5, .15); rule(c, r, [X + POST, -9], [X + POST, h + 9], 1.6, INK, .5, .15);
  }
  return e;
}
const dpr = () => Math.min(devicePixelRatio || 1, 2.5);
/** Candlelight on the wall: three thin washes, each with its own edge. */
const glow = (c, r, x, y, s = 1) => { for (const [d, a] of [[96, .1], [62, .13], [34, .17]]) wash(c, ring(x, y, d * s, d * s * .86, 11, r(), r, .13), [226, 160, 78], a, 2, 4, r); };
function ivyLeaf(c, r, x, y, s, a) { const P = [[0, 0], [-.52, -.12], [-.62, .4], [-.3, .5], [0, 1.1], [.32, .5], [.6, .36], [.5, -.12]].map(([u, v]) => [x + (u * Math.cos(a) - v * Math.sin(a)) * s, y + (u * Math.sin(a) + v * Math.cos(a)) * s]); poly(c, P); c.fillStyle = rgb(LEAF(r.in(.28, .66))); c.fill(); ink(c, [...P, P[0]], .8, INK, .8, .8); ink(c, [P[0], P[4]], .5, 'rgba(226,232,176,.6)'); }
/** Things between the books. w is the room each one takes; draw stands it at x on the board y. */
const THINGS = {
  candle: { w: 50, light: [25, -47], draw: (c, r, x, y) => drawSpot(c, 'candle', x - 5, y - 59, 62, { seed: 1 + r() * 4 | 0 }) },
  ivy: { w: 48, draw(c, r, x, y) {
    const m = x + 24; for (let i = 0; i < 9; i++) { const a = -2.7 + i * .29; ivyLeaf(c, r, m + Math.cos(a) * r.in(6, 13), y - 38 + Math.sin(a) * r.in(4, 16), r.in(7, 11), r.in(-1.4, 1.4) + (a + 1.57) + Math.PI); }
    shape(c, r, [[m - 14, y - 32], [m + 14, y - 32.6], [m + 10, y], [m - 10, y]], [162, 88, 62], 1.4); wash(c, [[m + 3, y - 32], [m + 14, y - 32], [m + 10, y], [m + 5, y]], [84, 40, 36], .5, 2, .8, r); shape(c, r, [[m - 16, y - 39], [m + 16, y - 39.6], [m + 15.4, y - 31], [m - 15.4, y - 31]], [178, 102, 72], 1.4); c.fillStyle = 'rgba(40,18,14,.7)'; hatch(c, r, m + 2, y - 27, 8, 24, 16, .6, 6, .5);
    for (const [k, l] of [[-1, 47], [1, 30]]) { const S = [[m + k * 10, y - 38], [m + k * 19, y - 34], [m + k * 19 + r.pm(2), y - 38 + l * .55], [m + k * 17 + r.pm(3), y - 38 + l]]; ink(c, S, 2.2, INK, .9, .5); ink(c, S, 1.1, '#7f9a58', .9, .5); for (let i = 1; i < 6; i++) { const t = i / 5, q = t * 3 - 1e-4 | 0, f = t * 3 - q, p = [S[q][0] + (S[q + 1][0] - S[q][0]) * f, S[q][1] + (S[q + 1][1] - S[q][1]) * f]; ivyLeaf(c, r, p[0], p[1], r.in(5.5, 8), (i % 2 ? .8 : -.8) + r.pm(.3)); } }
  } },
  key: { w: 38, draw(c, r, x, y) { const ny = y - 118; shape(c, r, ring(x + 19, ny, 2.2, 2, 6, 0, r, .2), [80, 80, 78], 1); ink(c, [[x + 19, ny + 1], [x + 14, ny + 12], [x + 17, ny + 24], [x + 21, ny + 13], [x + 19.6, ny + 1]], 1.1, 'rgb(150,58,62)', .8, .8); c.save(); c.translate(x + 18, ny + 20); c.rotate(.78); drawSpot(c, 'key', -10, -12, 56, { seed: 2 }); c.restore(); } },
  vial: { w: 34, draw(c, r, x, y) {
    const m = x + 17; sprig(c, r, [[m, y - 26], [m - 2, y - 50], [m + 5, y - 74], [m + 1, y - 92]], 11, 19); sprig(c, r, [[m + 1, y - 30], [m + 6, y - 46], [m + 13, y - 57]], 5, 13);
    const P = [[m - 4, y - 34], [m + 4, y - 34], [m + 4, y - 26], [m + 11, y - 18], [m + 11, y - 1], [m - 11, y - 1], [m - 11, y - 17], [m - 4, y - 26]]; poly(c, P); c.fillStyle = 'rgba(122,164,152,.62)'; c.fill(); wash(c, [[m - 10, y - 13], [m + 10, y - 14], [m + 10, y - 2], [m - 10, y - 2]], C.wine, .7, 2, .6, r); ink(c, [...P, P[0]], 1.3, INK, .8, .8); shape(c, r, [[m - 6, y - 36], [m + 6, y - 36.5], [m + 6, y - 33], [m - 6, y - 33]], [150, 184, 170], 1); ink(c, [[m - 7, y - 16], [m - 7.6, y - 10], [m - 7, y - 5]], 1.6, 'rgba(244,246,222,.8)');
  } },
  guineapig: { w: 58, draw: (c, r, x, y) => drawSpot(c, 'guineapig', x - 1, y - 49, 60, { seed: 3 }) },
  bat: { w: 46, draw(c, r, x, y) { c.save(); c.translate(x + 23, y - 176); c.rotate(Math.PI); drawSpot(c, 'bat', -24, -46, 48, { seed: 2 }); c.restore(); } },
  moth: { w: 44, draw(c, r, x, y) { c.save(); c.translate(x + 22, y - 84 - r() * 40); c.rotate(r.pm(.5)); drawSpot(c, 'moth', -20, -20, 40, { seed: 4 }); c.restore(); } },
};
const ORDER = ['candle', 'ivy', 'moth', 'key', 'guineapig', 'candle', 'vial', 'bat', 'ivy'];

/** Deals the finished books out along the boards: [{books:[{m,x,a}], things:[{name,x}]}]. */
function bookcase(books, wide) {
  const rows = [], left = POST + 5, right = wide - POST - 5; let i = 0;
  const all = books.map(b => measure(b));
  while (i < all.length) {
    const k = rows.length, r = dice(k * 31 + 7), name = ORDER[k % ORDER.length], T = THINGS[name], after = 1 + (r() * 3 | 0), row = { books: [], things: [] }; let x = left, put = k % 4 === 3 ? 'later' : '', prev = null;
    while (i < all.length) {
      const m = all[i];
      if (!put && row.books.length === after && x + T.w + m.w < right) { row.things.push({ name, x: x + 1 }); x += T.w + 2; put = 'done'; prev = null; }
      let a = 0, push = 0;
      if (prev && hash(m.b.id + 'lean') % 5 === 0) { a = .075 + hash(m.b.id + 'far') % 5 * .016; push = Math.sin(a) * m.h; if (prev.h < m.h * Math.cos(a) + 2 || x + push + m.w > right) a = push = 0; }
      if (x + push + m.w > right) break;
      row.books.push({ m, x: x + push, a: -a }); x += push + m.w * Math.cos(a) + r.in(.4, 1.8); prev = a ? null : m; i++;
    }
    let room = right - x; const last = row.books[row.books.length - 1];
    if (i >= all.length) for (const n of ['candle', 'guineapig', 'ivy'].filter(n => !row.things.some(t => t.name === n)).sort((a, b) => (a === ORDER[(k - 1) % ORDER.length]) - (b === ORDER[(k - 1) % ORDER.length]))) { if (room > THINGS[n].w + 8) { row.things.push({ name: n, x: x + 5 }); x += THINGS[n].w + 12; room = right - x; } }
    else if (!last.a && room > 9 && row.books.length > 1 && row.books[row.books.length - 2].m.h > last.m.h && last.x - row.books[row.books.length - 2].x - row.books[row.books.length - 2].m.w < 4) { const a = Math.min(.12, Math.asin(Math.min(.9, (room - 1) / last.m.h))); last.x += Math.sin(a) * last.m.h; last.a = -a; }
    else if (room > 40 && room > THINGS.vial.w + 5) { const n = row.things.some(t => t.name === 'vial') || room > 43 && k % 2 ? 'key' : 'vial'; if (room > THINGS[n].w + 3) row.things.push({ name: n, x: x + (room - THINGS[n].w) / 2 }); }
    else if (row.things.length && room > 12) { const t = row.things[0]; t.x += room / 2; row.books.forEach(q => { if (q.x > t.x - room / 2) q.x += room; }); }
    else if (room > 6) { const s = room / row.books.length; if (s < 3) row.books.forEach((q, n) => { q.x += s * n; }); }
    rows.push(row);
  }
  if (!all.length) rows.push({ books: [], things: ['ivy', 'candle', 'guineapig'].map((name, k) => ({ name, x: [left + 14, wide / 2 - THINGS.candle.w / 2, right - THINGS.guineapig.w - 14][k] })) }); // waiting for the first one
  const top = 20;
  return { cls: 'book-spine', high: top + rows.length * ROWH + 16, tiles: rows.map((row, k) => ({
    key: ['case', wide, k, k === rows.length - 1, ...row.books.map(q => sig(q.m.b) + q.x.toFixed(1) + q.a.toFixed(3))].join('|'), cls: 'book-back', x: 0, y: k ? top + k * ROWH : 0, w: wide, h: ROWH + (k ? 0 : top) + (k === rows.length - 1 ? 16 : 0),
    *draw(c, r) {
      if (!k) { c.translate(0, top); }
      c.drawImage(caseBack(wide, k % 3), 0, 0, wide, ROWH); yield;
      const base = ROWH - BOARD + 2;
      c.save(); c.beginPath(); c.rect(POST + 2, 0, wide - POST * 2 - 4, ROWH - BOARD); c.clip(); for (const t of row.things) if (THINGS[t.name].light) glow(c, r, t.x + THINGS[t.name].light[0], base + THINGS[t.name].light[1] - 4); c.restore();
      yield; plank(c, r, 1, ROWH - BOARD - 1, wide - 4, BOARD - 2); yield;
      if (k % 5 === 1) web(c, r, wide - POST - 2, 0);
      // where one thing stands on another the wood is dark
      wash(c, [[left, base - 1], [wide * .5, base - 2], [endOf(row), base - 1], [endOf(row) + 7, base + 2.4], [left, base + 2.8]], [20, 12, 10], .6, 2, .6, r);
      for (const q of row.books) { drawSpine(c, q.m, q.x, base, q.a); yield; }
      for (const t of row.things) { THINGS[t.name].draw(c, dice(k * 13 + 5), t.x, base); yield; }
      if (!k) { plank(c, r, -1, -14, wide, 15); for (const s of [0, 1]) sprig(c, r, [[s ? wide - 8 : 8, -13], [s ? wide - 30 : 30, -17], [s ? wide - 56 : 56, -13.6]], 8, 11); }
    } })),
    seats: rows.flatMap((row, k) => row.books.map(q => ({ b: q.m.b, x: q.x, y: top + k * ROWH + ROWH - BOARD + 2 - q.m.h, w: q.m.w, h: q.m.h, a: q.a, col: rgb(q.m.B.col) }))) };
}
const endOf = row => { const l = row.books[row.books.length - 1]; return l ? l.x + l.m.w : POST + 12; };
/** An old web in the corner, not quite whole. */
function web(c, r, x, y) { const A = [1.62, 1.95, 2.35, 2.75, 3.1], R = A.map(() => r.in(24, 40)), at = (i, t) => [x + Math.cos(A[i]) * R[i] * t, y + Math.sin(A[i]) * R[i] * t], col = 'rgba(226,220,190,.5)'; A.forEach((a, i) => ink(c, [[x, y], at(i, .5), at(i, 1)], .6, col)); for (const t of [.3, .52, .74, .93]) for (let i = 0; i < 4; i++) if (r() > .12) { const p = at(i, t), q = at(i + 1, t); ink(c, [p, [(p[0] + q[0]) / 2 + (x - p[0]) * .07, (p[1] + q[1]) / 2 - 2 * t], q], .5, col, .8, .8); } }
const sig = b => [b.id, b.title, b.author, stars(b)].join('~');

/** Books she is in the middle of: the latest lies open, the rest stand with their ribbons out. */
function desk(books, wide, open) {
  const seats = [], tiles = [], lie = 208, stand = 190; let y = 0;
  if (open && books.length) {
    const b = books[0], w = Math.min(wide - 22, 372), x = Math.round((wide - w) / 2), h = Math.round(w * .56);
    tiles.push({ key: ['open', wide, sig(b)].join('|'), x: 0, y: 0, w: wide, h: h + 48, *draw(c, r) { plank(c, r, 1, h + 7, wide - 5, BOARD); yield; drawOpen(c, b, x, 6, w, h); } });
    seats.push({ b, x, y: 6, w, h, a: 0, open: true, col: 'transparent' }); y = h + 52; books = books.slice(1);
  }
  const per = Math.max(2, Math.min(4, Math.floor((wide - 14) / 115)));
  for (let i = 0, k = 0; i < books.length; i += per, k++) {
    const row = books.slice(i, i + per), spare = wide - 14 - row.length * 112, full = row.length === per, gap = full ? spare / (per - 1 || 1) : 9, top = y, at = row.map((b, n) => 7 + n * (112 + Math.min(gap, 30)) + (full && gap > 30 ? (gap - 30) * (per - 1) / 2 : 0)), name = ['candle', 'ivy', 'guineapig'][k % 3], tx = at[at.length - 1] + 124;
    tiles.push({ key: ['stand', wide, k, ...row.map(sig)].join('|'), x: 0, y: top, w: wide, h: stand + 12, *draw(c, r) {
      const thing = !full && tx + 54 < wide; if (thing && name === 'candle') glow(c, r, tx + 25, 106, Math.min(1, (wide - tx - 25) / 105)); plank(c, r, 1, 159, wide - 5, BOARD); yield;
      for (const [n, b] of row.entries()) { drawCover(c, b, at[n], 7 + hash(b.id + 'low') % 2, open); yield; }
      if (thing) { THINGS[name].draw(c, dice(k + 3), tx, 162); if (tx + 114 < wide) THINGS.vial.draw(c, dice(k + 8), tx + 66, 162); }
    } });
    row.forEach((b, n) => seats.push({ b, x: at[n], y: top + 8, w: 106, h: 156, a: 0, col: rgb(binding(b).col) })); y += stand + 12;
  }
  return { cls: 'book-cover', high: y, tiles, seats };
}

/** The books she means to read, tied up by the handful. */
function piles(books, wide) {
  const seats = [], tiles = []; let y = 0;
  for (let i = 0, k = 0; i < books.length; k++) {
    const left = books.length - i, n = left === 6 ? 3 : Math.min(5, left), row = books.slice(i, i + n), top = y, head = 42; let at = head; i += n;
    const long = row.map(b => Math.round((wide - 34) * (.86 + hash(b.id + 'long') % 6 * .026))), left0 = row.map((b, j) => Math.round((wide - long[j]) / 2 + (hash(b.id + 'lean') % 13 - 6) * (j ? 1 : .6))), band = Math.max(...left0) + 34;
    const pile = row.map((b, j) => {
      const B = binding(b), w = 45 + hash(b.id + 'wide') % 4 * 3, h = long[j], from = Math.max(64, band + 17 - left0[j]), room = h - from - 17, by = text(b.author).trim();
      let t = fit(b.title, room, w - 12, 20, 15, B.slant, 1), a = by && fit(by, room * .44, 18, 15, 13, true, 1), two = false;
      if (a && t.wide + a.wide + 16 > room) { two = true; t = fit(b.title, room, 21, 18, 14.5, B.slant, 1); a = fit(by, room, 17, 14, 13, true, 1); }
      if (t.lines[0] && t.lines[t.lines.length - 1].endsWith('…') && !text(b.title).trim().endsWith('…')) { two = false; a = null; t = fit(b.title, room, w - 8, 16, 13.5, B.slant, 2); }
      const o = { m: { b, B, w, h, set: { t, a, two, from } }, x: left0[j], y: at }; at += w; return o;
    });
    const foot = at;
    tiles.push({ key: ['pile', wide, k, ...row.map(sig)].join('|'), x: 0, y: top, w: wide, h: foot + 32, *draw(c, r) {
      plank(c, r, 1, foot - 3, wide - 5, BOARD); yield;
      for (const q of [...pile].reverse()) { drawLying(c, q.m, q.x, q.y + q.m.w); yield; }
      tie(c, dice(k * 7 + 3), band, head, foot, pile, k);
      const first = pile[0], rest = first.x + first.m.h; // something small sits on top, where there is no title
      const guest = ['moth', 'snail', 'key', 'sprig'][k % 4]; if (guest === 'snail') snail(c, r, rest - 70, head); else drawSpot(c, guest, rest - (guest === 'moth' ? 92 : 100), head - (guest === 'key' ? 27 : 34), guest === 'key' ? 36 : 42, { seed: 2 + k % 3 });
    } });
    pile.forEach(q => seats.push({ b: q.m.b, x: q.x, y: top + q.y, w: q.m.h, h: q.m.w, a: 0, col: rgb(q.m.B.col) })); y += foot + 34;
  }
  return { cls: 'book-flat', high: y, tiles, seats };
}
function tie(c, r, x, top, foot, pile, k) {
  const col = k % 2 ? C.gold : C.rose, dark = mix(col, [60, 14, 24], .5), lit = mix(col, [255, 236, 214], .5), E = side => pile.flatMap(q => [[x + side + r.pm(.5), q.y + 1.5], [x + side + (side > 0 ? .9 : -.9), q.y + q.m.w * .5], [x + side + r.pm(.5), q.y + q.m.w - 1]]), P = [...E(-6), ...E(6).reverse()];
  poly(c, P.map(p => [p[0] + 2.4, p[1] + 1])); c.fillStyle = 'rgba(8,8,10,.38)'; c.fill(); poly(c, P); c.fillStyle = rgb(col); c.fill();
  c.save(); poly(c, P); c.clip(); wash(c, [[x + 2, top], [x + 9, top], [x + 9, foot], [x + 2.6, foot]], dark, .5, 2, .8, r); for (const q of pile) wash(c, [[x - 8, q.y + q.m.w - 5], [x + 8, q.y + q.m.w - 6], [x + 8, q.y + q.m.w + 2], [x - 8, q.y + q.m.w + 2]], dark, .5, 2, .8, r); ink(c, [[x - 3, top], [x - 2.6, (top + foot) / 2], [x - 3, foot]], 1.2, rgb(lit, .8), .8, .8); c.restore();
  ink(c, E(-6), 1.1, INK, .8, .8); ink(c, E(6), 1.5, INK, .8, .8);
  // the bow
  const b = top - 1, tail = P => { shape(c, r, P, col, 1.3); };
  tail([[x - 3, b - 4], [x - 18, b - 3], [x - 30, b + 1], [x - 33, b - 6], [x - 18, b - 11], [x - 2, b - 9]]); tail([[x + 3, b - 4], [x + 16, b - 1], [x + 31, b + .6], [x + 29, b - 6], [x + 16, b - 9], [x + 2, b - 9]]);
  for (const k of [-1, 1]) { const L = [[x, b - 7], [x + k * 9, b - 20], [x + k * 21, b - 29 - k * 2], [x + k * 29, b - 23], [x + k * 25, b - 11], [x + k * 11, b - 5]]; shape(c, r, L, col, 1.5); c.save(); blob(c, L); c.clip(); wash(c, [[x + k * 7, b - 12], [x + k * 18, b - 20], [x + k * 24, b - 20], [x + k * 21, b - 12]], dark, .8, 2, .8, r); wash(c, [[x, b - 5], [x + k * 11, b - 4], [x + k * 24, b - 9], [x + k * 8, b - 9]], dark, .35, 2, .8, r); ink(c, [[x + k * 6, b - 15], [x + k * 14, b - 23], [x + k * 21, b - 26]], 1.4, rgb(lit, .85)); c.restore(); for (const t of [0, 4]) ink(c, [[x + k * 2, b - 8 + t * .4], [x + k * 7, b - 11 + t], [x + k * 11, b - 13 + t * 1.2]], .7); }
  shape(c, r, [[x - 4.6, b - 12], [x + 4.2, b - 12.6], [x + 5.4, b - 6], [x + 4, b - .6], [x - 4.4, b - .4], [x - 5.4, b - 6]], col, 1.4); ink(c, [[x - 1, b - 11], [x - 1.6, b - 6], [x - .8, b - 2]], .7);
}
function snail(c, r, x, y) {
  shape(c, r, [[x - 6, y], [x - 2, y - 5], [x + 20, y - 6], [x + 27, y - 16], [x + 33, y - 15], [x + 32, y - 6], [x + 26, y]], [206, 178, 130], 1.2); shape(c, r, ring(x + 11, y - 14, 11.5, 11, 10, 0, r, .04), [176, 98, 72], 1.4);
  const S = []; for (let i = 0; i < 26; i++) { const a = 1 - i * .56, d = 9.4 * (1 - i / 27); S.push([x + 11 + Math.cos(a) * d, y - 14 + Math.sin(a) * d]); } ink(c, S, 1.2, INK, .7, .5); for (const k of [0, 4]) ink(c, [[x + 29 + k * .6, y - 15], [x + 31 + k, y - 20], [x + 32 + k * 1.3, y - 23]], 1); c.fillStyle = INK; blob(c, ring(x + 30, y - 11.4, .9, .9, 6)); c.fill();
}

/* ---------- the library card ---------- */
const smudge = (c, r, w, h) => wash(c, [[1, 3], [w * .5, 2], [w - 2, 3], [w - 1, h - 4], [w * .5, h - 3], [2, h - 4]], [253, 248, 230], .62, 2, 1, r);
function libraryCard(c, w, h, r) {
  const P = sheetOfPaper(c, r, 4, 3, w - 9, h - 10, { edges: 'worn', tint: [250, 241, 214, .46], outline: 1 });
  c.save(); poly(c, P); c.clip(); blooms(c, r, 0, 0, w, h, [[222, 196, 146], [246, 234, 204]], 9, .12);
  rule(c, r, [5, 13], [w - 6, 12.4], 1.1, 'rgba(150,52,56,.7)', 1, .4); rule(c, r, [5, 15.8], [w - 6, 15.4], .5, 'rgba(150,52,56,.7)', 1, .6); rule(c, r, [11.6, 5], [11, h - 8], .7, 'rgba(150,52,56,.5)', 1.2, .4);
  const cup = ring(w * .84, h - 74, 34, 33, 13, 0, r, .03); ink(c, cup.slice(1, 11), 2.6, 'rgba(150,104,56,.2)', .3, .2); ink(c, cup.slice(4, 13), 1.2, 'rgba(150,104,56,.22)', .3, .2); // somebody's tea
  c.restore();
  const m = w / 2 + r.pm(5), H = ring(m, h - 19, 5.4, 5.2, 9, 0, r, .06); blob(c, H); c.fillStyle = '#8d7a58'; c.fill(); c.save(); blob(c, H); c.clip(); wash(c, ring(m + 1.6, h - 17, 5, 5, 8), [214, 196, 154], .9, 2, .5, r); c.restore(); ink(c, [...H, H[0]], 1.1, INK, .8, .6);
  grain(c, .8);
}
function written(c, w, h, r) { smudge(c, r, w, h); rule(c, r, [1, h - 5], [w - 2, h - 5.4], 1.5, INK, 1, .5); rule(c, r, [w * .03, h - 2.6], [w * .7, h - 2.4], .5, INK, 1, .8); ink(c, [[1.4, h - 5], [1.8, h - 11], [1.2, h - 17]], .9); ink(c, [[w - 2, h - 5], [w - 2.4, h - 10], [w - 1.8, h - 15]], .8); grain(c, .5); }
/** Ruled like a card, to match the line height of what she writes. */
function ruled(c, w, h, r) { smudge(c, r, w, h); for (let y = 36; y < h - 8; y += 27) rule(c, r, [5, y], [w - 6, y + r.pm(1)], .6, 'rgba(66,96,104,.62)', 1, .6); rule(c, r, [1, 3], [1.6, h - 4], .9); rule(c, r, [w - 2, 3], [w - 1.6, h - 4], .9); rule(c, r, [1, 3], [w - 2, 2.4], .8); rule(c, r, [1, h - 4], [w - 2, h - 4.4], 1.5); grain(c, .5); }
/** Her choice, gone round with the pen. */
function ringed(c, w, h, r) {
  const at = (a, k) => [w / 2 + Math.cos(a) * (w / 2 - 4) * k * (1 + r.pm(.02)), h / 2 + Math.sin(a) * (h / 2 - 5) * k * (1 + r.pm(.05))], flat = a => Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .72, P = [], Q = [];
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; Q.push([w / 2 + flat(a) * (w / 2 - 6), h / 2 + Math.sin(a) * (h / 2 - 7) + r.pm(1)]); } wash(c, Q, [150, 172, 98], .62, 3, 1.8, r);
  for (let i = 0; i <= 15; i++) { const a = -2.1 + i / 13 * TAU, k = 1 - i * .006, p = at(a, k); P.push([w / 2 + flat(a) * (w / 2 - 4) * k, p[1]]); } ink(c, P, 1.9, INK, .3, .15); grain(c, .6);
}
function unringed(c, w, h, r) { rule(c, r, [9, h - 9], [w - 9, h - 9.6], .7, 'rgba(70,46,24,.75)', 1, .9); }
function offerSlip(c, w, h, r) { sheetOfPaper(c, r, 3, 2, w - 8, h - 9, { edges: ['cut', 'cut', 'worn', 'cut'], tint: [250, 242, 218, .5], outline: 1.1 }); for (let y = 52; y < h - 30; y += ROW) rule(c, r, [10, y], [w - 14, y + r.pm(1)], .6, 'rgba(70,46,24,.6)', 1, .7); grain(c, .8); }
/** One leaf of the rating: empty and coloured lie on top of each other. */
function leafMark(n) {
  const draw = on => (c, w, h, r) => {
    c.translate(w / 2, h / 2); c.rotate([-.3, .16, -.1, .26, .05][n - 1]); c.scale(1.2, 1.14);
    const R = [[0, -18], [5, -11], [8.6, -2], [7, 6], [0, 13.6]], L = [[0, 13.6], [-7.4, 5], [-8, -3], [-4.6, -11], [0, -18]], P = [...R, ...L.slice(1, 4)];
    if (on) { const k = [.56, .62, .5, .68, .58][n - 1]; wash(c, P, LEAF(k), 1.3, 3, .9, r); c.save(); blob(c, P); c.clip(); wash(c, [[0, -19], [12, -12], [12, 10], [0, 15], [1.4, 0]], LEAF(k - .22), .55, 2, .8, r); blooms(c, r, -9, -18, 18, 32, [[232, 220, 140], LEAF(k - .1), [206, 150, 96]], 5, .3); c.restore(); }
    ink(c, R, on ? 1.7 : 1.1, INK, .4, .8); ink(c, L, on ? 1.3 : 1, INK, .8, .3); ink(c, [[0, -13], [.6, 0], [0, 13], [-1.4, 20]], on ? 1.3 : .9, INK, .2, .9);
    for (let i = 0; i < 4; i++) { const y = 8 - i * 5.4, l = 6 - Math.abs(i - 1) * 1.1; ink(c, [[0, y], [l * .5, y - 2], [l, y - 4.4]], .5); if (on || i % 2) ink(c, [[0, y - 1], [-l * .5, y - 3], [-l, y - 5]], .5); } grain(c, .7);
  };
  return h('span', { class: 'book-leaf' }, [false, true].map(on => h('i', { class: on ? 'book-on' : null, style: `background-image:url(${picture('own:books:leaf' + on, 46, 46, draw(on), n)})` })));
}

/* ---------- hanging the paintings ---------- */
/** Buttons in their places over a painting. */
function furniture(plan, onclick, easel) {
  return h('div', { class: 'book-wood', style: `height:${plan.high}px` },
    h('div', { 'aria-hidden': 'true' }, plan.tiles.map(t => easel.add(t))),
    h('ul', { role: 'list' }, plan.seats.map(s => h('li', {}, h('button', { type: 'button', class: plan.cls + (s.open ? ' book-open' : ''), 'data-id': s.b.id, 'aria-label': spoken(s.b), onclick: () => onclick(s.b),
      style: `left:${s.x.toFixed(1)}px;top:${s.y}px;width:${s.w}px;height:${s.h}px;--c:${s.col}${s.a ? `;transform:rotate(${s.a.toFixed(4)}rad)` : ''}` })))));
}
const group = (title, books, plan, easel) => books.length > 0 && h('section', { class: 'book-group' },
  h('h2', {}, title, ' ', h('span', { class: 'book-count' }, String(books.length))), furniture(plan(books), b => openBook(b.id), easel));

const KEEP = 32e6; // bytes of finished paintings held for when she scrolls back
/**
 * Paints only what is near the screen, a few milliseconds at a time, and lets go of what she left longest ago. What she
 * can see goes on while the page scrolls; the rest waits for calm. The first screenful is never let go of, so it is
 * there whenever the page slides in, and while she is on another page it is all that is kept.
 */
function paintings(panel, shown) {
  let jobs = new Map(), old = new Map(), frame = 0, later = 0, clock = 0;
  const free = j => { if (j.e) j.e.width = j.e.height = 0; j.e = j.run = null; j.done = false; j.el.replaceChildren(); };
  const spare = keep => {
    let held = 0; const done = [...jobs.values()].filter(j => j.done); for (const j of done) held += j.e.width * j.e.height * 4;
    for (const j of done.filter(j => !j.top && (!j.near || !keep)).sort((a, b) => a.left - b.left)) { if (held <= keep) break; held -= j.e.width * j.e.height * 4; free(j); }
  };
  const eye = new IntersectionObserver(L => {
    for (const x of L) { const j = jobs.get(x.target); if (!j) continue; j.near = x.isIntersecting; j.left = j.near ? 0 : ++clock; if (!j.near && !j.top && j.run) free(j); }
    spare(shown() ? KEEP : 0); wake();
  }, { root: panel, rootMargin: '700px 0px' });
  const wake = () => { if (!frame && !later) frame = requestAnimationFrame(work); };
  const doze = ms => { later = setTimeout(() => { later = 0; wake(); }, ms); };
  const step = j => { // one more stroke. True when it hangs on the wall
    if (!j.run) { const [e, c] = canvas(j.t.w, j.t.h, dpr()); j.e = e; j.c = c; j.run = j.t.draw(c, dice(hash(j.t.key))); }
    let v; try { v = j.run.next(); } catch (e) { console.error(e); v = { done: true }; } // one bad shelf must not stop the rest
    if (v.done) { grain(j.c, .9); j.done = true; j.run = null; j.el.append(j.e); } return v.done;
  };
  function work() {
    frame = 0; const here = shown();
    const list = [...jobs.values()].filter(j => !j.done && (here ? j.near : j.top)).map(j => { const b = j.el.getBoundingClientRect(); return [Math.max(0, b.top - innerHeight, -b.bottom), b.top, j]; }).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (!list.length) return;
    const seen = here && !list[0][0]; if (isGliding() || !seen && !isCalm()) return doze(80);
    const until = performance.now() + (seen ? 9 : 6);
    for (const [, , j] of list) { while (performance.now() < until) if (step(j)) break; if (performance.now() >= until) break; }
    if (seen) wake(); else doze(10);
  }
  return {
    begin() { eye.disconnect(); old = new Map([...jobs.values()].filter(j => j.done).map(j => [j.t.key, j])); for (const j of jobs.values()) if (!j.done) free(j); jobs = new Map(); },
    add(t) {
      const kept = old.get(t.key), el = h('div', { class: 'book-art' + (t.cls ? ' ' + t.cls : '') + (kept ? ' kept' : ''), style: `left:${t.x}px;top:${t.y}px;width:${t.w}px;height:${t.h}px` }, kept && kept.e);
      if (kept) old.delete(t.key);
      jobs.set(el, { t, el, e: kept ? kept.e : null, c: null, run: null, done: !!kept, near: false }); return el;
    },
    hang() {
      for (const j of old.values()) free(j); old.clear(); const edge = panel.clientHeight - panel.scrollTop;
      for (const j of jobs.values()) j.top = j.el.getBoundingClientRect().top < edge; for (const el of jobs.keys()) eye.observe(el); wake();
    },
    /** The first screenful, now. */
    hurry() { for (const j of jobs.values()) if (j.top && !j.done) { j.el.classList.add('kept'); while (!step(j)); } },
    wake, rest() { for (const j of jobs.values()) if (!j.top && !j.done) free(j); spare(0); },
  };
}

/* ---------- the tab ---------- */
/** Fits the lettering of every spine ahead of time, a few books at a time. */
export function* warm() { const { books } = store.get(); yield; lettering(books); yield; for (const b of books) if (b.status === 'finished') { measure(b); yield; } }
/** Its sheets, laid out once unseen. */
export const rehearsals = [() => addBook(), () => { const b = store.get().books.find(b => b.status === 'finished'); if (b) openBook(b.id); }, () => { suggest('').catch(() => {}); }]; // and the list of titles, fetched
export function mount(el, { shown, change }) {
  const line = h('p', { class: 'dim' });
  const search = h('input', { type: 'search', 'aria-label': 'Search your books', placeholder: 'Find a title or an author', autocomplete: 'off', enterkeyhint: 'search', oninput: () => shelves() });
  const searchBox = h('div', { class: 'book-search', hidden: true }, search);
  searchBox.style.setProperty('--clear', `url(${picture('books:clear', 22, 22, (c, w, hh, r) => { ink(c, [[4, 4.6], [10, 10.4], [18, 17.6]], 2.2, '#5b4a35', .5, .3); ink(c, [[17.6, 4], [11.4, 10.8], [4.6, 18]], 1.9, '#5b4a35', .4, .6); })})`);
  const shelf = h('div', {});
  const easel = paintings(el.parentNode, shown);

  function shelves() {
    const all = store.get().books;
    const find = searchBox.hidden ? '' : plain(search.value);
    const books = find ? all.filter(b => plain(b.title + ' ' + text(b.author)).includes(find)) : all;
    const of = s => books.filter(b => b.status === s);
    const back = shelf.contains(document.activeElement) && document.activeElement.dataset.id;
    const wide = Math.max(280, shelf.clientWidth + 24); // the furniture reaches a little into the margins
    easel.begin();
    if (!all.length) shelf.replaceChildren(welcome(wide, easel));
    else if (!books.length) shelf.replaceChildren(h('p', { class: 'book-none', role: 'status' }, 'Nothing on your shelf by that name.'));
    else shelf.replaceChildren(...[
      group('Reading now', of('reading').sort((a, b) => text(b.addedAt).localeCompare(text(a.addedAt))), b => desk(b, wide, true), easel),
      group('Finished', of('finished').sort(newest), b => bookcase(b, wide), easel),
      group('Want to read', books.filter(b => b.status !== 'reading' && b.status !== 'finished').reverse(), b => piles(b, wide), easel),
    ].filter(Boolean));
    easel.hang();
    if (back) { const b = [...shelf.querySelectorAll('button')].find(x => x.dataset.id === back); if (b) b.focus({ preventScroll: true }); }
  }
  function render() {
    const all = store.get().books;
    const done = all.filter(b => b.status === 'finished').length;
    line.textContent = !all.length ? 'Nothing here yet.'
      : done ? `${plural(done, 'book', 'books')} finished, ${plural(done, 'leaf', 'leaves')} on your willow.`
        : 'Finish a book and your tree gets its first leaf.';
    if (all.length < SEARCH_FROM && !search.value) searchBox.hidden = true;
    else searchBox.hidden = false;
    shelves();
  }
  el.append(h('header', { class: 'book-head' }, h('h1', {}, 'Your books'),
    h('button', { type: 'button', class: 'btn', onclick: () => addBook() }, 'Add a book')), line, searchBox, shelf);
  render();
  let was = shelf.clientWidth;
  lettering(store.get().books).then(late => { if (late) shelves(); });
  const turn = new ResizeObserver(() => { if (shelf.clientWidth !== was) { was = shelf.clientWidth; shelves(); } });
  turn.observe(shelf);
  store.subscribe(() => change(render));
  return {
    hurry: easel.hurry, come: easel.wake,
    rest() { easel.rest(); if (search.value) { search.value = ''; change(render); } }, // she comes back to all of them
  };
}

const welcome = (wide, easel) => h('section', { class: 'book-welcome' },
  h('p', { class: 'dim' }, 'Add the book you’re reading now, or one you loved.'),
  h('div', { class: 'book-waiting', onclick: () => addBook() }, furniture(bookcase([], wide), () => {}, easel)));

/* ---------- matching titles while she types ---------- */
const ROW = 48;
let offerId = 0;
/**
 * A list of up to five known books under a title field. It lies over what is below it,
 * so nothing moves. Put the returned node in a positioned parent. onpick gets {title, author}.
 */
export function offers(input, onpick) {
  const id = `book-offers-${++offerId}`;
  let found = [], at = -1, turn = 0;
  const list = h('ul', { class: 'book-offers', id, role: 'listbox', 'aria-label': 'Books by that name', hidden: true,
    onmousedown: e => e.preventDefault() }); // keeps the field, and so the keyboard, as it is
  const hide = () => { turn++; found = []; at = -1; draw(); };
  const choose = b => { hide(); onpick({ title: b.title, author: b.author }); };
  function draw() {
    list.hidden = !found.length;
    list.replaceChildren(...found.map((b, i) => h('li', { role: 'option', id: `${id}-${i}`, 'aria-selected': String(i === at), onclick: () => choose(b) },
      h('span', {}, b.title), h('small', {}, b.author))));
    input.setAttribute('aria-expanded', String(!list.hidden));
    if (found.length) dress(list, offerSlip, { key: 'books:offers', seed: 2 });
    if (at < 0) input.removeAttribute('aria-activedescendant'); else input.setAttribute('aria-activedescendant', `${id}-${at}`);
  }
  async function look() {
    const mine = ++turn, typed = input.value;
    let books = typed.trim().length < 2 ? [] : await suggest(typed).catch(() => []);
    if (mine !== turn || document.activeElement !== input) return;
    // Only as many as fit above the keyboard.
    const view = window.visualViewport;
    const room = (view ? view.offsetTop + view.height : innerHeight) - input.getBoundingClientRect().bottom - 12;
    found = books.slice(0, Math.max(2, Math.floor(room / ROW)));
    at = -1;
    draw();
  }
  for (const [k, v] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-controls': id, 'aria-expanded': 'false' })) input.setAttribute(k, v);
  input.addEventListener('focus', () => { suggest('').catch(() => {}); }); // fetches the list ahead of the first letter
  input.addEventListener('input', look);
  input.addEventListener('blur', hide);
  input.addEventListener('keydown', e => {
    if (list.hidden || e.isComposing) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const n = found.length + 1; // one step past the end is her own words again
      at = (at + 1 + (e.key === 'ArrowDown' ? 1 : n - 1)) % n - 1;
      draw();
    } else if (e.key === 'Enter' && at >= 0) choose(found[at]);
    else if (e.key === 'Escape') { e.stopPropagation(); hide(); }
    else { if (e.key === 'Enter') hide(); return; }
    e.preventDefault();
  });
  return list;
}

/* ---------- the sheets ---------- */
/** Safari lays the keyboard over the page. This lifts the sheet clear of it, with the save button and the field she is in. */
export function aboveKeys(form) {
  const view = window.visualViewport, page = form.closest('.sheet-page'), box = form.closest('.sheet'), bar = form.lastElementChild;
  if (!view || !page) return () => {};
  let later = 0;
  const fit = () => {
    const under = page.parentNode.getBoundingClientRect().bottom - view.offsetTop - view.height, up = view.scale < 1.01 && under > 90;
    page.style.marginBottom = up ? `${Math.round(under)}px` : '';
    page.style.maxHeight = up ? `${Math.round(view.height - 24)}px` : '';
    form.classList.toggle('book-typing', up);
    const f = document.activeElement;
    if (!f || !form.contains(f) || !f.matches('input:not([type=radio]),textarea')) return;
    const at = f.getBoundingClientRect(), low = at.bottom + 8 - bar.getBoundingClientRect().top, high = box.getBoundingClientRect().top + 34 - at.top;
    if (high > 0) box.scrollTop -= high; else if (low > 0) box.scrollTop += Math.min(low, -high);
  };
  const soon = () => { clearTimeout(later); later = setTimeout(fit, 60); };
  view.addEventListener('resize', fit); view.addEventListener('scroll', soon); form.addEventListener('focusin', soon);
  return () => { clearTimeout(later); view.removeEventListener('resize', fit); view.removeEventListener('scroll', soon); };
}
/** New book sheet. prefill may hold any book fields. Nothing is stored until she saves. */
export const addBook = (prefill = {}) => form(null, { status: 'reading', ...prefill });
/** One book: edit, quotes, delete. */
export function openBook(id) {
  const b = store.get().books.find(x => x.id === id);
  if (b) form(b, b);
}

const radios = (name, options, value, draw, onchange) => options.map(([v, label]) => h('label', {},
  h('input', { type: 'radio', name, value: String(v), checked: v === value, 'aria-label': label, onchange: () => onchange(v) }), draw(v, label)));

const TOUCH = () => matchMedia('(pointer:coarse)').matches;
function form(book, from, unsaved = false) {
  const d = {
    title: text(from.title), author: text(from.author), thoughts: text(from.thoughts), rating: stars(from),
    status: STATUS.some(s => s[0] === from.status) ? from.status : 'want', finishedOn: text(from.finishedOn),
  };
  if (d.status === 'finished' && !d.finishedOn) d.finishedOn = today();
  const was = JSON.stringify(d);
  let settled = false; // saved, deleted or let go
  let s;

  // On a phone, Enter goes to the next field, then puts the keyboard away. It does not save a half filled card.
  const onward = (e, next) => { if (e.key !== 'Enter' || e.isComposing || !TOUCH()) return; e.preventDefault(); if (next && !next.value.trim() && title.value.trim()) next.focus(); else e.target.blur(); };
  const field = (key, props, tag = 'input') => dress(h(tag, { value: d[key], oninput: e => { d[key] = e.target.value; check(); }, ...props }), tag === 'input' ? written : ruled, { key: 'books:' + tag, seed: 1 + key.length % 3, step: tag === 'input' ? 4 : 27 });
  const title = field('title', { type: 'text', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'next', maxlength: 300, onkeydown: e => onward(e, author), 'aria-describedby': 'book-notice book-problem', 'aria-required': 'true' });
  const author = field('author', { type: 'text', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', maxlength: 200, onkeydown: e => onward(e) });
  const thoughts = field('thoughts', { placeholder: 'What did you think?', rows: 3 }, 'textarea');
  const date = field('finishedOn', { type: 'date', max: today() });
  const known = offers(title, b => {
    title.value = d.title = b.title;
    author.value = d.author = b.author;
    check();
    if (TOUCH()) title.blur(); // puts the keyboard away, so the rest of the card is there to see
  });
  const notice = h('p', { class: 'book-notice', id: 'book-notice', role: 'status' });
  const problem = h('p', { class: 'book-problem', id: 'book-problem', role: 'alert' });
  const face = book && h('div', { class: 'book-face', 'aria-hidden': 'true' });
  let shown = '';

  const word = h('span', { class: 'book-word', 'aria-hidden': 'true' });
  const WORDS = ['Not rated', 'Not for me', 'It was okay', 'I liked it', 'I loved it', 'One of my favorites'];
  const leaves = h('fieldset', { class: 'book-leaves' }, h('legend', {}, 'Your rating'), h('div', { class: 'book-leaf-row' },
    radios('book-rating', [0, 1, 2, 3, 4, 5].map(n => [n, n ? plural(n, 'leaf', 'leaves') + ': ' + WORDS[n] : 'Clear, no rating']), d.rating,
      n => n ? leafMark(n) : h('span', { class: 'book-zero' }, 'Clear'), n => { d.rating = n; check(); })), word);
  const dateBox = h('label', {}, 'Finished on', date);
  const state = h('fieldset', { class: 'book-status' }, h('legend', {}, 'Are you reading it?'), h('div', {},
    radios('book-status', STATUS, d.status, (v, label) => h('span', { 'data-v': v }, label), v => {
      d.status = v;
      if (v === 'finished' && !d.finishedOn) date.value = d.finishedOn = today();
      check();
    })));

  function check() {
    problem.textContent = '';
    title.removeAttribute('aria-invalid');
    date.removeAttribute('aria-invalid');
    dateBox.hidden = d.status !== 'finished';
    leaves.hidden = d.status === 'want';
    leaves.querySelectorAll('label').forEach((l, i) => l.classList.toggle('book-lit', i > 0 && i <= d.rating));
    word.textContent = WORDS[d.rating];
    state.querySelectorAll('span').forEach((x, i) => dress(x, x.dataset.v === d.status ? ringed : unringed, { key: x.dataset.v === d.status ? 'books:ringed' : 'books:unringed', seed: i + 1 }));
    const me = plain(d.title), by = plain(d.author);
    const twin = me && store.get().books.find(b => (!book || b.id !== book.id) && plain(b.title) === me && (!by || !plain(b.author) || plain(b.author) === by));
    const say = twin ? `${short(text(twin.title), 40)} is already on your shelf. You can still add it again.` : '';
    if (notice.textContent !== say) notice.textContent = say;
    if (face && shown !== d.title + '\n' + d.author) {
      shown = d.title + '\n' + d.author;
      const [e, c] = canvas(98, 142);
      c.scale(98 / 112, 98 / 112);
      drawCover(c, { ...book, title: d.title, author: d.author }, 0, 0, false);
      grain(c, .8);
      if (face.firstChild) face.firstChild.width = 0;
      face.replaceChildren(e);
    }
  }
  function fail(message, input) {
    problem.textContent = message;
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  }
  function save(e) {
    e.preventDefault();
    const name = d.title.trim();
    if (!name) return fail('Add a title first.', title);
    const finished = d.status === 'finished';
    const on = d.finishedOn || today();
    if (finished && on > today()) return fail('That date is in the future.', date);
    const item = { title: name, author: d.author.trim(), status: d.status, rating: d.rating, thoughts: d.thoughts.trim(), finishedOn: finished ? on : null };
    if (!(book ? store.update('books', book.id, item) : store.add('books', item))) return fail(NOT_SAVED);
    settled = true;
    s.close();
    const label = short(name, 46);
    toast(finished && (!book || book.status !== 'finished') ? `A new leaf for ${label}` : book ? 'Saved' : `${label} is on your shelf`);
  }
  async function remove() {
    const own = store.get().quotes.filter(q => q.bookId === book.id).length;
    if (!await ask('Remove this book?', `${short(book.title, 80)} and what you wrote about it will be deleted.${own ? ' The quotes you saved from it will stay.' : ''}`, 'Remove it')) return;
    // Quotes outlive their book: they keep its name as their source.
    const source = [text(book.title), text(book.author)].filter(Boolean).join(', ');
    const kept = store.get().quotes.map(q => q.bookId === book.id ? { ...q, bookId: null, source } : q);
    if ((own && !store.set('quotes', kept)) || !store.remove('books', book.id)) return fail('That didn’t work. Try again.');
    settled = true;
    s.close();
    toast('Book removed');
  }

  const quotes = h('div', {});
  const listQuotes = () => {
    const own = store.get().quotes.filter(q => q.bookId === book.id).reverse();
    quotes.replaceChildren(own.length
      ? h('ul', { role: 'list' }, own.map((q, i) => dress(h('li', {}, h('blockquote', {}, text(q.text)), text(q.note) && h('p', {}, q.note)), 'slip', { seed: 1 + i % 3, step: 8 })))
      : h('p', { class: 'dim' }, 'No quotes from this one yet.'));
  };
  const card = dress(h('div', { class: 'book-card' },
    h('div', { class: book ? 'book-top' : null }, face, h('div', {}, h('div', { class: 'book-title-box' }, h('label', {}, 'Title', title), known), h('label', {}, 'Author', author))),
    notice, state, leaves, dateBox, h('label', {}, 'Your thoughts', thoughts)), libraryCard, { key: 'books:card', seed: 1 + (book ? hash(book.id) % 3 : 0), step: 12 });
  const body = h('form', { class: 'book-form', novalidate: true, onsubmit: save }, card,
    book && h('section', { class: 'book-quotes' }, h('h3', {}, 'Your quotes'), quotes,
      h('button', { type: 'button', class: 'btn soft', onclick: () => openQuote({ bookId: book.id }) }, 'Add a quote')),
    book && h('button', { type: 'button', class: 'book-remove', onclick: remove }, 'Remove this book'),
    h('div', { class: 'book-save' }, h('hr', {}), problem, h('button', { type: 'submit', class: 'btn' }, book ? 'Save' : 'Add to my shelf')));

  let unsub = null;
  if (book) { listQuotes(); unsub = store.subscribe(listQuotes); }
  check();
  s = sheet({ title: book ? 'Your book' : 'A new book', body, onClose: async () => {
    letGo();
    if (unsub) unsub();
    if (face && face.firstChild) face.firstChild.width = 0;
    if (settled || (!unsaved && JSON.stringify(d) === was)) return;
    if (!await ask('Close without saving?', 'What you just wrote isn’t saved yet.', 'Don’t save')) form(book, d, true);
  } });
  const letGo = aboveKeys(body);
  if (!book && !d.title) title.focus({ preventScroll: true });
}

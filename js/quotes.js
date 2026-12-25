// Quotes: a commonplace book of torn page scraps with her notes in the margin.
// The words are ordinary text. The paper, her marks and whatever is tucked in are painted on
// one canvas behind each scrap, only while it is near the screen (see hang, below).
import { store } from './store.js';
import { h, sheet, ask, toast, hash } from './ui.js';
import { aboveKeys } from './books.js';
import { INK, C, LEAF, N, lerp, clamp, mix, rgb, ramp, dice, canvas, spot, drawSpot, spline, pen, ink, line, blob, poly, wash, shape, ring, hatch, blooms, sprig, tube, layPaper, grain, frame, drain, patient, pictureSlowly, spotSlowly, isCalm, isGliding } from './ink.js';

const { min, max, sin, cos, abs, hypot, exp, PI, sqrt, ceil, floor, round, atan2 } = Math;
const LOOKS = 6;                 // which book it was torn from, see BOOKS and .quote-look-* in the CSS
const MARKS = ['gold', 'green', 'rose', 'line', 'lead'];
const words = x => typeof x === 'string' ? x.trim() : '';
const same = x => x.toLocaleLowerCase();

const bookOf = q => q.bookId ? store.get().books.find(b => b.id === q.bookId) : null;
/** Where a quote came from, even when its book has since been deleted. */
function origin(q) {
  const b = bookOf(q);
  if (b) return { key: 'b:' + b.id, title: words(b.title) || 'Untitled', author: words(b.author) };
  const s = words(q.source);
  return s ? { key: 's:' + same(s), title: s, author: '' } : { key: 'none', title: '', author: '' };
}
const cite = o => o.title ? h('footer', { class: 'quote-from' }, h('cite', {}, o.title), o.author ? ', ' + o.author : '') : null;

const newest = list => list.map((q, i) => [q, i])
  .sort((a, b) => String(b[0].addedAt || '').localeCompare(String(a[0].addedAt || '')) || b[1] - a[1]).map(x => x[0]);

const LONG = 320;
const papers = new WeakMap();    // scrap element -> how to paint it
const onPaper = (el, how) => { papers.set(el, how); return el; };

function scrap(q) {
  const n = hash(q.id);
  const text = words(q.text), note = words(q.note);
  const long = text.length > LONG, beside = note && text.length <= 220 && note.length <= 70;
  const size = text.length < 60 ? ' quote-short' : long ? ' quote-long' : '';
  // What is tucked in with it. The larger things need the corner a note beside the words would use.
  const extra = (beside ? ['tape', 'clip', 'stitch', 'tape', 'bite'] : ['flower', 'tape', 'flower', 'clip', 'doodle', 'stitch', 'flower', 'bite'])[(n >>> 12) % (beside ? 5 : 8)];
  const rare = extra === 'bite' && (n >>> 25) % 3 ? '' : extra; // she should have to look for that one
  const look = n % LOOKS;
  return onPaper(h('div', { class: `quote-scrap on-paper quote-look-${look} quote-tilt-${(n >>> 9) % 3}${size}` },
    h('div', { class: `quote-page${note ? ' quote-noted' : ''}${beside ? ' quote-beside' : ''}${extra === 'flower' || extra === 'doodle' ? ' quote-corner' : ''}` },
      h('blockquote', { class: 'quote-text' }, h('span', { class: 'quote-ink' }, text)),
      note ? h('p', { class: 'quote-note' }, h('span', { class: 'quote-sr' }, 'Your note: '), note) : null,
      cite(origin(q)))), { n, look, mark: MARKS[(n >>> 5) % MARKS.length], extra: rare, run: text.length > 200, arrow: !!(n >>> 17 & 1), key: JSON.stringify([q.id, text, note, origin(q)]) });
}

/* ---------- the paper ---------- */
const PAD = 16; // room round the page for the shadow, tape and anything that sticks out
/** edges: top, right, bottom, left. ghost: print showing through from the other side. */
const BOOKS = [
  { edges: ['cut', 'torn', 'torn', 'cut'], tint: [246, 234, 204, .4], laid: 1, ghost: .075, fox: 16 },      // an old novel
  { edges: ['torn', 'cut', 'cut', 'cut'], tint: [240, 240, 226, .62], ruled: 1, fox: 3 },                   // a notebook
  { edges: ['cut', 'cut', 'torn', 'torn'], tint: [214, 178, 112, .34], tone: 1, ghost: .08, fox: 9 },        // a cheap paperback
  { edges: ['cut', 'cut', 'cut', 'torn'], tint: [252, 246, 228, .55], border: 1, fox: 6 },                  // a book of poems
  { edges: ['cut', 'cut', 'torn', 'cut'], tint: [186, 202, 186, .46], laid: 1, crease: 1, fox: 5 },         // letter paper
  { edges: ['torn', 'torn', 'cut', 'cut'], tint: [226, 202, 160, .4], marbled: 1, cup: 1, ghost: .05, fox: 8 }, // by the endpapers
];
const MARKER = { gold: [250, 206, 70], green: [164, 200, 116], rose: [240, 150, 146] };
const PENCIL = { line: [158, 44, 46], lead: [70, 66, 66] };
const PEN_BLUE = '#274468';

/** One side of the page from a to b, as [the pale core, the printed skin], which part company where it was torn. */
function side(r, a, b, torn) {
  const l = hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = r() * 250, core = [], skin = [];
  for (let d = 0; d < l; d += torn ? 1.8 : 7) {
    const f = min(1, d / 14, (l - d) / 14);
    let k, g = 0;
    if (torn) {
      k = ((N(d * .55 + s, s) - .5) * 17 + (N(d * 2.6 + s, 40) - .5) * 6 + (N(d * 11 + s, 80) - .5) * 3.2) * f + 1.5;
      g = 1.2 + max(0, N(d * .8 + s, 140 + s) - .3) * 15 * f + (N(d * 9, s + 20) - .5) * 2.4;
    } else k = (N(d * .8 + s, s) - .5) * 2 + (N(d * 6, s) - .5) * .6;
    const at = q => [a[0] + u[0] * d - u[1] * q, a[1] + u[1] * d + u[0] * q];
    core.push(at(k)); skin.push(at(k + g));
  }
  return [core, skin];
}

function* layPage(c, r, w, h, B, n, block) {
  const j = () => r.pm(1.6), K = [[j(), j()], [w + j(), j()], [w + j(), h + j()], [j(), h + j()]];
  const S = B.edges.map((e, i) => side(r, K[i], K[(i + 1) % 4], e === 'torn')), core = S.flatMap(x => x[0]), skin = S.flatMap(x => x[1]);
  c.fillStyle = 'rgba(5,16,19,.12)';
  for (const [x, y] of [[.6, 1.2], [1.4, 3], [2.2, 5], [3, 7.4]]) { c.save(); c.translate(x, y); poly(c, core); c.fill(); c.restore(); }
  poly(c, core); c.fillStyle = '#f7f0d9'; c.fill();
  // fibres: the core frays into the air, and the skin lifts off it
  for (const [i, [a, b]] of S.entries()) {
    if (B.edges[i] !== 'torn') continue;
    const q = [[0, -1], [1, 0], [0, 1], [-1, 0]][i];
    for (const [P, len, col, every] of [[a, 3.6, 'rgba(250,243,220,.7)', .7], [a, 2.4, 'rgba(176,156,116,.5)', .3], [b, 4, 'rgba(120,94,58,.34)', .5]]) {
      c.fillStyle = col; c.beginPath();
      for (const p of P) if (r() < every * max(0, N(p[0] * 2.2 + len * 30, p[1] * 2.2) - .3) * 2) { const m = len * r.in(.2, 1) * (r() < .06 ? 2.4 : 1), t = r.pm(4.5); pen(c, [p, [p[0] + q[0] * m * .6 + q[1] * t * .3, p[1] + q[1] * m * .6 + q[0] * t * .3], [p[0] + q[0] * m + q[1] * t, p[1] + q[1] * m + q[0] * t]], r.in(.25, .6), p[0], 1, .2); }
      c.fill();
    }
    yield;
  }
  c.save(); poly(c, skin); c.clip();
  layPaper(c, -8, -8, w + 16, h + 16, B.tint, n % 9); yield;
  if (B.laid) {
    c.lineWidth = .5; const tilt = r.pm(2);
    c.strokeStyle = 'rgba(96,76,46,.085)'; c.beginPath(); for (let y = -4; y < h + 4; y += 2.3) { c.moveTo(-8, y); c.lineTo(w + 8, y + tilt); } c.stroke();
    c.strokeStyle = 'rgba(96,76,46,.13)'; c.lineWidth = .9; c.beginPath(); for (let x = r.in(6, 24); x < w; x += r.in(25, 28)) { c.moveTo(x, -8); c.lineTo(x + tilt, h + 8); } c.stroke();
  }
  if (B.ghost) { // the other side of the leaf, back to front
    const word = () => { let t = ''; for (let i = ceil(r() * r() * 9) + 1, v = r() < .4; i > 0; i--, v = !v) t += v ? r.pick('eeaaioouy') : r.pick('ttnnsshrrdlcmfwgpbvk'); return t; };
    c.save(); c.translate(w, 0); c.scale(-1, 1); c.rotate(r.pm(.012)); c.font = '15px Fell,serif'; c.fillStyle = `rgba(58,38,20,${B.ghost})`;
    for (let y = r.in(20, 30), first = 0; y < h - 14; y += 21.5) { const x = 28 + first, to = r() < .14 ? w * r.in(.3, .75) : w - 30; let t = ''; while (x + c.measureText(t).width < to) t += word() + ' '; c.fillText(t, x, y, w - 26 - x); first = to < w - 30 ? 16 : 0; }
    c.restore();
  }
  yield; if (B.ruled && block.lines.length) {
    const lh = block.lh, y0 = block.lines[0].base + 5; c.save(); c.globalCompositeOperation = 'multiply';
    for (let y = y0 % lh; y < h - 6; y += lh) if (y > 22) line(c, r, [-4, y], [w + 4, y + r.pm(.7)], .9, 'rgba(84,122,140,.5)', .5, .25);
    for (const x of [15, 17.4]) line(c, r, [x, -4], [x + r.pm(1), h + 4], .8, 'rgba(186,72,76,.5)', .5, .2); c.restore();
  }
  yield; if (B.tone) for (let k = 0; k < 9; k++) { c.fillStyle = 'rgba(134,86,34,.055)'; const g = k * 2.6; c.beginPath(); c.rect(-9, -9, w + 18, h + 18); const I = []; for (let i = 0; i < 30; i++) { const t = i / 30 * 4, e = t | 0, f = t - e, p = lerp3(K[e], K[(e + 1) % 4], f), z = g + (N(i * 23 + k * 5, n % 99) - .5) * 12; I.push([clamp(p[0], z, w - z), clamp(p[1], z, h - z)]); } I.reverse().forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); c.fill('evenodd'); }
  yield; if (B.crease) { const y = h * r.in(.42, .6); wash(c, [[-9, y], [w * .5, y - 1], [w + 9, y + 1], [w + 9, y + 9], [w * .5, y + 6], [-9, y + 8]], [90, 100, 84], .12, 3, 1, r); line(c, r, [-6, y], [w + 6, y + r.pm(2)], .8, 'rgba(84,82,62,.4)', .8); line(c, r, [-6, y - 1.3], [w + 6, y - 1.3], 1, 'rgba(255,252,236,.7)', .8); }
  if (B.border) { frame(c, r, 9, 9, w - 18, h - 18, { col: 'rgba(110,40,40,.72)', gap: 3.2, w1: 1, w2: .45 }); const x = w / 2; c.save(); c.translate(x, 11); for (const k of [-1, 1]) sprig(c, r, [[0, 2], [k * 9, -1], [k * 18, 2], [k * 27, 0]], 6, 7, { col: () => [120, 52, 48], line: '#5c2a28' }); shape(c, r, ring(0, 1.4, 2.8, 2.6, 7, 0, r, .15), C.brass, .8); c.restore(); }
  yield; if (B.marbled) { marble(c, r, h, n); yield; }
  if (B.cup) { const x = w * r.in(.55, .8), y = h * r.in(.5, 1), R = 33, a = r() * 6; for (const [d, t, al] of [[0, 2.6, .2], [1.6, 1, .22], [-2.4, 5, .07]]) { const P = Array.from({ length: 24 }, (_, i) => { const g = a + i / 23 * r.in(5.5, 5.7), q = R + d + (N(i * 9, a * 30) - .5) * 2.4; return [x + cos(g) * q, y + sin(g) * q * .97]; }); ink(c, P, t, `rgba(120,72,30,${al})`, .3, .1); } }
  yield; // foxing, thickest where thumbs and damp got in
  for (let i = 0; i < B.fox; i++) {
    const out = r() < .75, x = out ? (r() < .5 ? r() * r() * 26 : w - r() * r() * 26) : r() * w, y = out ? r() * h : r() < .5 ? r() * 18 : h - r() * 18, z = r.in(.5, 1.5) * (r() < .15 ? 2.2 : 1);
    if (z > 1) wash(c, ring(x, y, z * 2.7, z * 2.3, 7, 0, r, .4), [176, 118, 58], .16, 2, 1, r);
    c.fillStyle = `rgba(132,78,34,${r.in(.18, .42)})`; blob(c, ring(x, y, z, z * .85, 6, r(), r, .4)); c.fill();
  }
  c.restore(); yield;
  // the edge itself: ink where it was cut, only a shadow where it was torn
  S.forEach(([a, b], i) => {
    if (B.edges[i] === 'torn') { c.fillStyle = 'rgba(84,60,34,.55)'; c.beginPath(); for (let k = 0; k < b.length - 6;) { const m = floor(r.in(8, 40)); pen(c, b.slice(k, k + m), r.in(.5, 1.1), k, .3, .2); k += m + (r() < .4 ? 3 : 0); } pen(c, a, .5, 3, .6, .6); c.fill(); }
    else { c.fillStyle = 'rgba(27,18,12,.85)'; c.beginPath(); pen(c, [...a, S[(i + 1) % 4][0][0]], i === 1 || i === 2 ? 1.35 : .8, i * 7, .7, .7); c.fill(); }
  });
}
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** A strip of combed endpaper down the inside edge. */
function marble(c, r, h, n) {
  const cols = [[44, 80, 78], [116, 44, 52], [200, 158, 82], [236, 220, 184], [84, 122, 88]], W = 17, E = []; for (let y = -8; y <= h + 8; y += 6) E.push([W + (N(y * .8, n % 200) - .5) * 5, y]);
  c.save(); poly(c, [[-9, -9], ...E, [-9, h + 9]]); c.clip(); c.fillStyle = rgb(cols[0]); c.fillRect(-9, -9, 40, h + 18);
  for (let y = -14, i = 0; y < h + 14; i++) { const t = r.in(1.6, 5.4), P = []; for (let x = -3; x < 26; x += 2) P.push([x, y + (N(y * .7, 50 + n % 90) + .35) * 6 * sin(x * .36 + (N(y * .55, 9) - .5) * 7) + (N(x * 4, y * 1.4) - .5) * 5]); ink(c, P, t, rgb(cols[(i * 2 + (r() < .3)) % 5]), 1, 1); if (r() < .5) ink(c, P.map(p => [p[0], p[1] + t * .5]), .4, 'rgba(20,14,10,.6)', 1, 1); y += t * .82; }
  c.restore(); ink(c, E, 1.1, INK, .8, .8); ink(c, E.map(p => [p[0] + 2, p[1]]), 2.4, 'rgba(70,48,24,.2)', 1, 1);
}

/* ---------- her marks ---------- */
/** A felt marker pulled across a line: it rests at both ends, skips, and never runs quite level. */
function swipe(c, r, x0, x1, y, t, col) {
  x0 -= r.in(1, 6); x1 += r.in(-2, 7); const s = r() * 200, drop = r.pm(3), bow = r.pm(1.6), l = x1 - x0, tip = r.in(-.5, 2.2);
  const at = x => drop * (x / l - .5) + bow * sin(x / l * PI) + (N(x * .8 + s, s) - .5) * 2.4;
  c.save(); c.globalCompositeOperation = 'multiply';
  for (const [a, k, e, from, to] of [[.52, 1, 0, 0, l], [.2, r.in(.5, .75), r.pm(t * .2), l * r.in(0, .2), l * r.in(.75, .98)]]) {
    const T = [], B = []; for (let x = from; ; x = min(to, x + 6)) {
      const end = min(1, .8 + min(x - from, to - x) * .07), hi = t * .5 * k * end; // the corners of the tip are worn round
      T.push([x0 + x + tip, y + e + at(x) - hi + (N(x * 5, s) - .5) * 1.8]); B.push([x0 + x - tip, y + e + at(x) + hi + (N(x * 5, s + 50) - .5) * 1.8]); if (x >= to) break;
    }
    poly(c, [...T, ...B.reverse()]); c.fillStyle = rgb(col, a); c.fill();
  }
  for (let i = 0; i < 5; i++) { const q = r.pm(t * .45), a = r.in(0, l * .6), b = min(l - 2, a + r.in(.2, .6) * l); ink(c, [a, (a + b) / 2, b].map(x => [x0 + x, y + q + at(x)]), r.in(.8, 2.8), rgb(mix(col, [150, 90, 40], .15), .2), .4, .2); }
  for (const [x, a] of [[2.5, .3], [l - 3, .2]]) wash(c, ring(x0 + x, y + at(x), r.in(2, 3.4), t * .42, 8, tip * .06, r, .16), mix(col, [150, 80, 40], .15), a, 1, .6, r); // where it rested
  c.restore();
}
/** A pencil stroke: a couple of passes, darker where she leaned on it. */
function lead(c, r, P, w, col, a = .75) {
  const S = spline(P, 2); for (const [k, d] of [[1, 0], [.55, .5]]) { c.fillStyle = rgb(col, a * k); c.beginPath(); for (let i = 0; i < S.length - 2;) { const m = floor(r.in(14, 46)); pen(c, S.slice(i, i + m + 1).map(p => [p[0] + r.pm(.12), p[1] + d + r.pm(.12)]), w * r.in(.7, 1.3), i, i ? .8 : .4, .7); i += m; } c.fill(); }
}
function markUp(c, r, o, B, w) {
  const L = B.lines, pencil = PENCIL[o.mark], col = MARKER[o.mark]; if (!L.length) return;
  if (o.run) { // too much to go over word by word: she ran down the side of it instead
    const x = (o.look === 5 ? 23 : 11), a = L[0].top + 3, b = L[L.length - 1].bot - 2;
    for (const d of pencil ? [0, 4] : [0]) { const P = []; for (let y = a + r.pm(5); y < b; y += 34) P.push([x - d + r.pm(1.3), y]); P.push([x - d + r.pm(1), b + r.pm(5)]); if (pencil) lead(c, r, P, 1.5, pencil); else { c.save(); c.globalCompositeOperation = 'multiply'; for (const [t, al] of [[8, .62], [6, .3]]) ink(c, P, t * 1.25, rgb(col, al), .9, .8); c.restore(); } }
    return;
  }
  L.forEach((l, i) => {
    if (!pencil) return swipe(c, r, l.x, l.x + l.w, l.base - B.fs * .27, B.fs * 1.16, col);
    const y = l.base + B.fs * .24, s = r.pm(1.6), x = l.x - r.in(0, 3), e = l.x + l.w + r.in(-2, 5), P = []; for (let k = 0; k <= 5; k++) P.push([lerp(x, e, k / 5), y + s * k / 5 + r.pm(.9)]);
    lead(c, r, P, 1.6, pencil); if (i === L.length - 1 && l.w > 24) lead(c, r, P.slice(1).map(p => [p[0] - r.in(0, 4), p[1] + 3 + r.pm(.5)]), 1.2, pencil, .6);
  });
}
/** From her note to the words it is about. */
function pointer(c, r, o, B, note, beside) {
  const L = B.lines; if (!L.length) return; const top = L[0].top + 3, bot = L[L.length - 1].bot - 2, right = max(...L.map(l => l.x + l.w));
  const head = (P, a) => { ink(c, P, 1.7, PEN_BLUE, .4, .8); const e = P[P.length - 1]; for (const k of [-.55, .5]) ink(c, [e, [e[0] - cos(a + k) * 5, e[1] - sin(a + k) * 5 + .6], [e[0] - cos(a + k * 1.15) * 9.5, e[1] - sin(a + k * 1.15) * 9.5]], 1.6, PEN_BLUE, .9, .2); };
  if (!beside) { const y = note.y + min(22, note.h * .5), x = note.x - 7, X = max(L[0].x + 14, min(x - 52, L[L.length - 1].x + L[L.length - 1].w - 8)), t = bot + 9; head([[x, y], [lerp(x, X, .3), y + 7], [lerp(x, X, .75), y + 1], [X, lerp(y, t, .55)], [X + 2, t]], -1.45 ); return; }
  if (note.x - right > 46) { const l = L[floor((L.length - 1) / 2)], y = l.base - 5, x = note.x - 5, X = max(...L.map(q => q.x + q.w)) + 10, Y = note.y + 13; head([[x, Y], [lerp(x, X, .35), Y + 6], [lerp(x, X, .75), lerp(Y, y, .7) + 3], [X, y]], PI + .2); return; }
  if (o.arrow && note.y - top > 26) { const x = note.x + min(30, note.w * .5), l = L[min(L.length - 1, 1)], y = l.base - 5, X = min(note.x - 3, l.x + l.w + 9); head([[x, note.y - 3], [x - 3, note.y - 15], [lerp(x, X, .6), y - 4], [X, y]], PI + .12); return; }
  const m = clamp(note.y + note.h / 2, top + 12, bot - 12), a = max(top, m - 88), b = min(bot, m + 88), x = min(note.x - 9, right + 10);
  ink(c, [[x - 5, a], [x + .5, a + 5], [x + 1, lerp(a, m, .5)], [x + 1.4, m - 7], [x + 6.5, m]], 1.9, PEN_BLUE, .4, .6); ink(c, [[x + 6.5, m], [x + 1.8, m + 7], [x + .4, lerp(m, b, .5)], [x + 1, b - 5], [x - 4, b + 1]], 1.7, PEN_BLUE, .6, .2);
}

/* ---------- things kept with it ---------- */
const TAPES = [[C.rose, C.cream], [C.willow, C.cream], [C.brass, C.wine], [C.teal, C.gold], [C.plum, C.blush]];
const KEPT = {
  tape(c, r, w, h, n) {
    const [col, dot] = TAPES[(n >>> 3) % 5], corner = n >>> 6 & 1, L = corner ? r.in(62, 72) : r.in(70, 94), t = 19; c.save(); if (corner) { c.translate(w - 24, 10); c.rotate(.6 + r.pm(.1)); } else { c.translate(w * r.in(.32, .68), 1); c.rotate(r.pm(.09)); }
    const end = (x, k) => Array.from({ length: 8 }, (_, i) => [x + (i % 2 ? 2.4 : 0) * k * r.in(.5, 1.3) + r.pm(1), -t / 2 + t * i / 7]), P = [[-L / 2, -t / 2], [0, -t / 2 + r.pm(.8)], ...end(L / 2, 1), [0, t / 2 + r.pm(.8)], ...end(-L / 2, -1).reverse()];
    c.fillStyle = 'rgba(20,18,14,.16)'; c.save(); c.translate(.8, 1.8); poly(c, P); c.fill(); c.restore(); poly(c, P); c.fillStyle = rgb(mix(col, [240, 226, 192], .3), .84); c.fill(); c.save(); poly(c, P); c.clip();
    blooms(c, r, -L / 2, -t / 2, L, t, [mix(col, [255, 246, 220], .5), mix(col, [40, 30, 30], .2)], 9, .2);
    const kind = (n >>> 20) % 3; c.fillStyle = rgb(dot, .9);
    if (kind === 0) for (let x = -L / 2 + 4; x < L / 2; x += 8.5) for (const y of [-4.5, 4]) { blob(c, ring(x + (y > 0 ? 4 : 0) + r.pm(.8), y + r.pm(.8), r.in(1.1, 1.7), 1.4, 6, 0, r, .3)); c.fill(); }
    else if (kind === 1) for (let x = -L / 2 - 6; x < L / 2 + 8; x += 7.4) ink(c, [[x + r.pm(.6), 11], [x + 3.6, 0], [x + 7 + r.pm(.6), -11]], r.in(1.6, 2.6), rgb(dot, .85), 1, 1);
    else sprig(c, r, [[-L / 2, 2], [-L / 4, -2.6], [0, 2], [L / 4, -2.4], [L / 2 + 4, 1]], 17, 8, { col: () => dot, line: rgb(dot, .9) });
    c.fillStyle = 'rgba(255,250,230,.3)'; c.fillRect(-L / 2, -t / 2 + 1, L, 1.6); for (let i = 0; i < 3; i++) { const x = r.pm(L * .4); ink(c, [[x, -t / 2], [x + r.pm(3), 0], [x + r.pm(4), t / 2]], .7, 'rgba(40,26,20,.35)'); } c.restore();
    c.fillStyle = 'rgba(27,18,12,.75)'; c.beginPath(); pen(c, spline(P.slice(0, 3), 3), .8, 2, .8, .8); pen(c, P.slice(2, 10), .7, 4, .8, .8); pen(c, spline(P.slice(9, 12), 3), 1.1, 5, .8, .8); pen(c, P.slice(11), .7, 4, .8, .8); c.fill(); c.restore();
  },
  clip(c, r, w) {
    c.save(); c.translate(w * r.in(.7, .84), 0); c.rotate(r.pm(.2)); const col = r() < .6 ? C.brass : [138, 146, 142];
    for (const [x, y] of [[1.4, 2.4], [2, 3.4]]) ink(c, [[-6, 0], [-6, 24], [-4, 31], [1, 33], [6, 30], [6.4, 22], [6, 0]].map(p => [p[0] + x, p[1] + y]), 2.4, 'rgba(30,22,14,.18)', 1, 1);
    tube(c, [[-3, 23], [-2.8, 6], [-2.6, -6], [0, -10.4], [4, -10], [6.4, -6], [6.6, 8], [6.4, 24], [5, 31], [0, 34], [-5, 32], [-7, 26], [-7, 10], [-6.8, 1]], 2, col); c.restore();
  },
  stitch(c, r, w) {
    const a = [w - r.in(50, 60), -2], b = [w + 2, r.in(30, 36)], at = (t, d) => { const x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t); return [x - d * .5, y + d * .8]; }, P = []; for (let t = 0; t <= 1.001; t += .05) P.push(at(t, (N(t * 70, w) - .5) * 6));
    c.save(); poly(c, [...P, [w + 9, -9], [a[0], -9]]); c.clip(); c.globalCompositeOperation = 'source-atop'; wash(c, [[a[0] - 4, -6], [w + 8, -6], [w + 8, b[1] + 6], [w - 20, 22]], [176, 138, 84], .28, 3, 2, r); c.restore();
    ink(c, P.map(p => [p[0] - .6, p[1] + 1.3]), 2.6, 'rgba(252,246,224,.9)', 1, 1); ink(c, P, 1.2, 'rgba(50,32,20,.85)', .8, .8);
    const th = r.pick([C.wine, C.dusk, C.rose]); for (let i = 0; i < 7; i++) { const t = .1 + i * .13 + r.pm(.02), A = at(t - .025, -5 + r.pm(1.4)), B = at(t + .03 + r.pm(.02), 5.6 + r.pm(1.4)); for (const p of [A, B]) { c.fillStyle = 'rgba(40,24,16,.8)'; blob(c, ring(p[0], p[1], .9, .8, 5, 0, r, .3)); c.fill(); } ink(c, [A, lerp3(A, B, .5).map(v => v + .5), B], 2.3, 'rgba(24,12,12,.75)', 1, 1); ink(c, [A, lerp3(A, B, .5), B], 1.35, rgb(mix(th, [255, 236, 214], .2)), 1, 1); }
    const e = at(.93, 5); ink(c, [e, [e[0] - 6, e[1] + 6], [e[0] - 3, e[1] + 13], [e[0] - 9, e[1] + 19]], 1.1, rgb(th), .9, .4);
  },
  /** Somebody has been at this page. */
  bite(c, r, w, h) {
    const x = w - r.in(34, 60), y = 13; wash(c, ring(x + 6, y, 13, 7, 9, 0, r, .3), [150, 66, 58], .12, 3, 2, r);
    for (const [d, l] of [[0, r.in(5, 8)], [12, r.in(10, 15)]]) { const X = x + d, Y = y + d * .1; c.fillStyle = '#2a0d10'; blob(c, ring(X, Y, 2, 2.3, 7, 0, r, .2)); c.fill(); ink(c, [[X - 2.4, Y - 1.4], [X, Y - 2.9], [X + 2.5, Y - 1]], .8, 'rgba(255,248,226,.9)'); ink(c, [[X, Y + 1], [X + .5, Y + l * .5], [X - .2, Y + l]], 1.7, 'rgb(134,24,34)', .8, 1); c.fillStyle = 'rgb(134,24,34)'; blob(c, ring(X - .2, Y + l, 1.6, 2, 7, 0, r, .12)); c.fill(); }
  },
  doodle(c, r, w, h, n) { const k = ['fox', 'bat', 'guineapig', 'moth', 'key', 'raven', 'fox', 'candle'][(n >>> 22) % 8]; c.save(); c.globalAlpha = .94; drawSpot(c, k, w - 74, h - 72, 58, { seed: 1 + n % 4, a: r.pm(.1), flip: !!(n & 1) && k !== 'candle' }); c.restore(); },
  flower(c, r, w, h, n) {
    c.save(); c.translate(w - 38, h - 5); c.rotate(r.in(-.05, .3)); wash(c, ring(0, -38, 25, 40, 10, .1, r, .22), [150, 108, 60], .1, 4, 3, r); // the stain it left
    PRESSED[(n >>> 21) % PRESSED.length](c, r); c.rotate(r.in(-.2, .1)); const P = [[-11, -13], [11, -14], [11.5, -7], [-10.6, -6]]; c.fillStyle = 'rgba(30,20,12,.2)'; c.save(); c.translate(.8, 1.4); poly(c, P); c.fill(); c.restore(); shape(c, r, P, [248, 240, 214], .7); c.restore();
  },
};
const petal = (c, r, x, y, a, l, w, col, al = .8, vein = 3, ln = 'rgba(60,26,30,.75)') => {
  const at = (t, q) => [x + cos(a) * l * t - sin(a) * w * q, y + sin(a) * l * t + cos(a) * w * q], P = [at(0, 0), at(.35, .8 + r.pm(.2)), at(.8, .9 + r.pm(.25)), at(1 + r.pm(.08), .3), at(.95, -.2 + r.pm(.3)), at(.75, -.9 + r.pm(.2)), at(.3, -.75)];
  wash(c, P, col, al, 3, .9, r); ink(c, [...P, P[0]], .75, ln, .6, .5); for (let i = 0; i < vein; i++) { const q = (i - (vein - 1) / 2) * .5; ink(c, [at(.12, q * .4), at(.5, q), at(r.in(.72, .9), q * 1.1)], .35, ln); }
};
const PRESSED = [
  function poppy(c, r) { // faded, a petal already loose
    ink(c, [[-2, 0], [2, -18], [-2, -36], [2, -52]], 1.8, '#2f3a22', .9, .7); ink(c, [[-2, 0], [2, -18], [-2, -36], [2, -52]], .9, '#7d8a55', .9, .7); for (const [a, l] of [[-.5, 22], [3.5, 18], [-.2, 13]]) petal(c, r, 1, -20 - l * .3, a, l, 3.6, [122, 138, 84], .85, 1, 'rgba(34,40,24,.8)');
    for (const [a, l, w] of [[-2.9, 23, 14], [-.2, 24, 14], [-1.1, 25, 15], [-2, 24, 15]]) petal(c, r, 2, -54, a, l, w, r.pick([[186, 76, 72], [200, 98, 86], [172, 62, 66]]), .72, 5); petal(c, r, -26, -14, 2.7, 13, 8, [190, 92, 82], .6, 3);
    shape(c, r, ring(2, -54, 4.4, 4, 8, 0, r, .12), [92, 100, 66], .9); c.fillStyle = '#231712'; for (let i = 0; i < 17; i++) { const a = r() * 6.3, d = r.in(6, 9.5); blob(c, ring(2 + cos(a) * d, -54 + sin(a) * d, .9, .8, 5, 0, r, .3)); c.fill(); }
  },
  function violets(c, r) {
    const V = (x, y, s, a) => { for (const [k, l, w] of [[-2.3, 11, 6], [-.85, 11, 6], [-3, 10, 5], [-.15, 10, 5], [1.57, 12, 7.4]]) petal(c, r, x, y, k + a, l * s, w * s, r.pick([[104, 84, 138], [124, 98, 150], [92, 78, 128]]), .75, 3, 'rgba(38,26,52,.8)'); c.fillStyle = rgb(C.gold); blob(c, ring(x, y, 1.8 * s, 1.5 * s, 6, 0, r, .2)); c.fill(); };
    for (const P of [[[0, 0], [-4, -24], [-12, -46]], [[0, 0], [4, -26], [10, -58]], [[0, 0], [10, -16], [20, -30]]]) ink(c, P, 1.3, '#4c5b36', .9, .7); for (const [x, y, a] of [[-6, -10, 3.5], [6, -9, -.4]]) petal(c, r, x * .4, y, a, 21, 9, [116, 136, 84], .85, 3, 'rgba(34,44,26,.8)'); V(20, -32, .8, .3); V(-13, -50, 1, -.2); V(10, -62, .92, .15);
  },
  function fern(c, r) {
    const S = [[0, 0], [-3, -24], [-1, -48], [8, -72]], M = spline(S, 1); ink(c, M, 1.5, '#3f4326', 1, .3); for (let i = 7; i < M.length - 3; i += 4.3) { const p = M[floor(i)], t = i / M.length, l = 21 * sin(PI * min(1, .2 + t * .8)) * r.in(.86, 1.1); for (const k of [-1, 1]) { const a = -1.5 + t * .3 + k * r.in(.95, 1.15); if (r() < .05) continue; petal(c, r, p[0], p[1], a, l, 1.7, r.pick([[132, 134, 78], [108, 122, 72], [152, 138, 84]]), .9, 1, 'rgba(44,44,24,.75)'); } }
  },
  function anemone(c, r) {
    ink(c, [[0, 0], [3, -20], [-1, -42]], 1.7, '#38432a', .9, .7); for (const a of [-2.6, -.5, -1.6]) petal(c, r, 2, -25, a, 17, 5, [120, 140, 92], .85, 2, 'rgba(34,44,26,.8)'); for (let i = 0; i < 7; i++) petal(c, r, -2, -50, i * .9 + r.pm(.12), r.in(19, 23), 8.4, r.pick([[238, 222, 208], [228, 196, 190], [244, 232, 214]]), .85, 3, 'rgba(96,60,56,.7)');
    shape(c, r, ring(-2, -50, 3.8, 3.6, 7, 0, r, .15), [92, 84, 60], .8); c.fillStyle = rgb(C.brass); for (let i = 0; i < 15; i++) { const a = r() * 6.3, d = r.in(4.5, 7.5); blob(c, ring(-2 + cos(a) * d, -50 + sin(a) * d, .8, .8, 5, 0, r, .3)); c.fill(); }
  },
  function willow(c, r) { sprig(c, r, [[0, 0], [-6, -26], [-2, -52], [12, -74]], 14, 21, { col: () => mix(LEAF(r.in(.4, .7)), [150, 124, 76], .4) }); sprig(c, r, [[-5, -20], [8, -34], [20, -40]], 7, 15, { col: () => mix(LEAF(r.in(.4, .7)), [150, 124, 76], .4) }); },
];

/* ---------- painting one scrap ---------- */
/** Where the words fell: each line's box and baseline, measured from the page's own corner. */
function measure(page, c) {
  const span = page.querySelector('.quote-ink'), at = page.getBoundingClientRect(), st = getComputedStyle(span);
  c.font = `${st.fontStyle} ${st.fontSize} ${st.fontFamily}`; const m = c.measureText('H'), up = m.fontBoundingBoxAscent, k = up / (up + m.fontBoundingBoxDescent) || .75;
  const lines = []; for (const q of span.getClientRects()) { if (q.width < 3) continue; const o = { x: q.left - at.left, w: q.width, top: q.top - at.top, bot: q.bottom - at.top, base: q.top - at.top + q.height * k }, p = lines[lines.length - 1]; if (p && abs(p.base - o.base) < 4) { const e = max(p.x + p.w, o.x + o.w); p.x = min(p.x, o.x); p.w = e - p.x; } else lines.push(o); }
  const note = page.querySelector('.quote-note'), said = document.createRange(); if (note) said.selectNodeContents(note.lastChild); const b = note && said.getBoundingClientRect(); // her words, not the whole column
  return { lines, fs: parseFloat(st.fontSize), lh: parseFloat(st.lineHeight) || 30, note: b && { x: b.left - at.left, y: b.top - at.top, w: b.width, h: b.height } };
}
/** Paints the page behind a scrap, resting between strokes. It is hung when finished. */
function* paint(el) {
  const o = papers.get(el), page = el.querySelector('.quote-page'), w = page.offsetWidth, h = page.offsetHeight; if (!o || !w) return;
  const W = w + PAD * 2, H = h + PAD * 2, [cv, c] = canvas(W, H, min(devicePixelRatio || 1, 2.5, sqrt(2.2e6 / (W * H)))), r = dice(o.n | 0), B = BOOKS[o.look];
  try {
    el.style.transform = 'none'; const block = measure(page, c), narrow = innerWidth <= 359; el.style.transform = ''; // measured flat, shown tilted
    c.translate(PAD, PAD); yield* layPage(c, r, w, h, B, o.n, block); yield; markUp(c, r, o, block, w); yield;
    if (block.note) pointer(c, r, o, block, block.note, page.classList.contains('quote-beside') && !narrow); // see the narrow rule in the CSS
    if (KEPT[o.extra]) KEPT[o.extra](c, r, w, h, o.n); yield; grain(c, .85); hang(el, cv, w + 'x' + h);
  } finally { if (!cv.parentNode) cv.width = cv.height = 0; }
}
function hang(el, cv, at) { drop(el); cv.className = 'quote-art'; cv.dataset.at = at; el.prepend(cv); el.classList.add('quote-drawn'); }
function drop(el) { const old = el.querySelector('.quote-art'); if (old) { old.width = old.height = 0; old.remove(); } el.classList.remove('quote-drawn'); }

const KEEP = 30e6; // bytes of painted scraps held for when she scrolls back
/**
 * Paints scraps as they come near the screen, and lets go of those she left longest ago. What she can see goes on while
 * the page scrolls; the rest waits for calm. The first screenful is always kept, so it is there whenever the page
 * slides in, and while she is on another page it is all that is kept.
 */
function gallery(panel, shown) {
  let near = new Set(), top = new Set(), ticking = 0, later = 0, seen = null, width = 0, now = null; // now: the one being painted, { e, g }
  const away = new Set(); // painted, but no longer near: the longest gone come first
  const art = e => e.querySelector('.quote-art'), size = e => { const a = art(e); return a ? a.width * a.height * 4 : 0; };
  const spare = keep => { let held = 0; for (const e of away) held += size(e); for (const e of away) { if (held <= keep) break; held -= size(e); away.delete(e); drop(e); } };
  const mid = e => { const b = e.getBoundingClientRect(); return abs((b.top + b.bottom) / 2 - innerHeight / 2); };
  const onScreen = e => { const b = e.getBoundingClientRect(); return b.bottom > 0 && b.top < innerHeight; };
  const stroke = () => { let over = true; try { over = now.g.next().done; } catch (e) { console.error(e); now.e.classList.add('quote-drawn'); } if (over) now = null; return over; }; // a bad one keeps its plain paper
  const bare = e => e.isConnected && !e.classList.contains('quote-drawn') && !(now && now.e === e);
  const wake = () => { if (!ticking && !later) ticking = requestAnimationFrame(tick); }, doze = ms => { later = setTimeout(() => { later = 0; wake(); }, ms); };
  function tick() {
    ticking = 0; if (isGliding()) return doze(80);
    const here = shown(); let e = now && now.e, urgent = here && !!e && onScreen(e);
    if (!e) { const list = [...(here ? near : top)].filter(bare).map(x => [mid(x), x]).sort((a, b) => a[0] - b[0]); if (!list.length) return; e = list[0][1]; urgent = here && onScreen(e); }
    if (!urgent && !isCalm()) return doze(80);
    now = now || { e, g: paint(e) }; const until = performance.now() + (urgent ? 9 : 6); while (performance.now() < until) if (stroke()) break;
    if (urgent) wake(); else doze(10);
  }
  const stop = () => { if (now) { now.g.return(); now = null; } };
  const hurry = () => { if (now && !top.has(now.e)) stop(); while (now) stroke(); for (const e of top) if (bare(e)) { now = { e, g: paint(e) }; while (!stroke()); } };
  const again = () => { stop(); away.forEach(drop); away.clear(); near.forEach(drop); top.forEach(drop); if (shown()) hurry(); wake(); };
  const resized = new ResizeObserver(L => { const w = round(L[0].contentRect.width); if (width && w !== width) again(); width = w; });
  if (document.fonts && !(document.fonts.status === 'loaded' && document.fonts.check('20px "Willow Hand"'))) document.fonts.load('20px "Willow Hand"').then(() => document.fonts.ready).then(again, () => {});
  return {
    /** A new list in box. was: the scraps before it, whose paintings still do if nothing about them changed. */
    hang(box, was) {
      stop(); if (seen) seen.disconnect(); resized.observe(box);
      const all = [...box.querySelectorAll('.quote-scrap')], old = new Map(was.filter(art).map(e => [papers.get(e).key, art(e)])), sizes = all.map(e => { const p = e.querySelector('.quote-page'); return p.offsetWidth + 'x' + p.offsetHeight; });
      all.forEach((e, i) => { const { key } = papers.get(e), cv = old.get(key); if (cv && cv.dataset.at === sizes[i]) { old.delete(key); hang(e, cv, sizes[i]); } }); old.forEach(cv => { cv.width = cv.height = 0; });
      const edge = panel.clientHeight - panel.scrollTop; near = new Set(); away.clear(); top = new Set(all.filter(e => e.getBoundingClientRect().top < edge)); all.forEach(e => { if (!top.has(e) && art(e)) away.add(e); });
      seen = new IntersectionObserver(L => { L.forEach(x => { const e = x.target; if (x.isIntersecting) { near.add(e); away.delete(e); } else if (near.delete(e) && !top.has(e) && art(e)) { away.delete(e); away.add(e); } }); spare(shown() ? KEEP : 0); wake(); }, { root: panel, rootMargin: '1000px 0px' });
      all.forEach(e => seen.observe(e)); if (shown()) hurry(); else wake();
    },
    hurry, wake, rest() { if (now && !top.has(now.e)) stop(); near.forEach(e => { if (!top.has(e) && art(e)) away.add(e); }); spare(0); },
  };
}

function legacyCopy(text) {
  const back = document.activeElement;
  const box = h('textarea', { class: 'quote-sr', readonly: true, 'aria-hidden': 'true', value: text });
  document.body.append(box);
  box.focus({ preventScroll: true });
  box.setSelectionRange(0, text.length);
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { /* reported by the caller */ }
  box.remove();
  if (back && back.isConnected) back.focus({ preventScroll: true });
  return ok;
}
async function copy(q) {
  const o = origin(q);
  const text = `\u201c${words(q.text)}\u201d` + (o.title ? `\n${o.title}${o.author ? ', ' + o.author : ''}` : '');
  let ok = false;
  try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { ok = legacyCopy(text); }
  if (ok) return toast('Copied');
  const box = h('textarea', { class: 'quote-copybox', readonly: true, rows: '6', 'aria-label': 'Quote to copy', value: text });
  sheet({ title: 'Copy it by hand', body: [h('p', { class: 'dim' }, 'Copying didn’t work. Press and hold the text to copy it.'), box] });
}

/** Sheet to add a quote, or edit one. openQuote({id}) edits, openQuote({bookId}) starts from a book. */
export function openQuote(arg) {
  const { id, bookId, draft } = arg || {};
  const old = id ? store.get().quotes.find(q => q.id === id) : null;
  if (id && !old) { toast('That quote is no longer here'); return; }
  const books = [...store.get().books].sort((a, b) => words(a.title).localeCompare(words(b.title)));
  // Without a hint, start with the one book she is reading, or the only one she has read.
  const opened = books.filter(b => b.status !== 'want'), reading = books.filter(b => b.status === 'reading'), likely = opened.length === 1 ? opened[0] : reading.length === 1 ? reading[0] : null;
  const wanted = old ? old.bookId : bookId || (likely && likely.id);
  const known = books.some(b => b.id === wanted);
  const start = { text: old ? old.text || '' : '', note: old ? old.note || '' : '', source: old && !known ? old.source || '' : '', book: known ? wanted : '' };
  const was = JSON.stringify(start);
  if (draft) Object.assign(start, draft);
  let settled = false; // saved, deleted or let go

  const text = h('textarea', { rows: '5', class: 'quote-field', placeholder: 'Type the quote here', autocapitalize: 'sentences', value: start.text });
  const note = h('textarea', { rows: '2', class: 'quote-field quote-hand', placeholder: 'What you thought about it', value: start.note });
  const source = h('input', { type: 'text', placeholder: 'A film, a script, a friend', autocomplete: 'off', value: start.source });
  const pick = h('select', {}, h('option', { value: '' }, 'Somewhere else'), books.map(b => h('option', { value: b.id }, words(b.title) || 'Untitled')));
  pick.value = start.book;
  const other = h('label', {}, books.length ? 'Where is it from?' : 'Where is it from? (optional)', source);
  const showOther = () => { other.hidden = !!pick.value; };
  pick.addEventListener('change', showOther);
  showOther();

  const wrong = h('p', { class: 'quote-wrong', id: 'quote-wrong', role: 'alert' });
  text.addEventListener('input', () => { wrong.textContent = ''; text.removeAttribute('aria-invalid'); });

  const save = e => {
    e.preventDefault();
    const line = text.value.trim();
    if (!line) {
      wrong.textContent = 'Type the quote first.';
      text.setAttribute('aria-invalid', 'true');
      text.setAttribute('aria-describedby', 'quote-wrong');
      text.focus();
      return;
    }
    // The title is kept in source too, so the quote remembers its book if the book is ever deleted.
    const book = store.get().books.find(b => b.id === pick.value);
    const item = { text: line, note: note.value.trim(), bookId: book ? book.id : null, source: book ? words(book.title) : source.value.trim() };
    const ok = old ? store.update('quotes', old.id, item) : store.add('quotes', item);
    if (!ok) return toast('That didn’t save. What you wrote is still here, so try again.');
    settled = true;
    s.close();
    toast(old ? 'Changed' : 'Quote saved');
  };
  const remove = async () => {
    if (!await ask('Delete this quote?', 'Your note about it will be deleted too.', 'Delete')) return;
    if (!store.remove('quotes', old.id)) return toast('That didn’t work. Try again.');
    settled = true;
    s.close();
    toast('Quote deleted');
  };

  const s = sheet({
    title: old ? 'Edit quote' : 'Add a quote',
    onClose: async () => {
      letGo();
      const now = { text: text.value, note: note.value, source: source.value, book: pick.value };
      if (settled || JSON.stringify(now) === was) return;
      if (!await ask('Close without saving?', 'What you just wrote isn’t saved yet.', 'Don’t save')) openQuote({ id, bookId, draft: now });
    },
    body: h('form', { class: 'quote-form', novalidate: true, onsubmit: save },
      h('label', {}, 'The quote', text), wrong,
      books.length ? h('label', {}, 'Which book?', pick) : null,
      other,
      h('label', {}, 'Your margin note (optional)', note),
      h('div', { class: 'row book-save quote-save' },
        h('button', { class: 'btn', type: 'submit' }, old ? 'Save changes' : 'Save quote'),
        old ? h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Delete') : null)),
  });
  const letGo = aboveKeys(text.form);
}

/* ---------- Surprise me: one quote as a full plate ---------- */
const DUSK = ramp([0, '#132f37'], [.2, '#1f474c'], [.42, '#3f6a68'], [.6, '#7f8278'], [.72, '#b98a7c'], [.8, '#a8756f'], [.83, '#3a5f62'], [.92, '#24494f'], [1, '#143038']);
const NIGHT_INK = '#10191b';

/** The painted part: a dusk that runs round the words and stops where the wash dried. */
function* duskRound(c, w, h, b, moon, s) {
  const f = min(1, sqrt(3.4e5 / (w * h))), W = ceil(w * f), H = ceil(h * f), e = document.createElement('canvas'); e.width = W; e.height = H; const g = e.getContext('2d'), im = g.createImageData(W, H), D = im.data, rad = 46;
  for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k += 4) {
    if (!i && j % 24 === 23) yield;
    const x = i / f, y = j / f, fine = N(x * 3.4, y * 3.4 + s), n = N(x * .62 + s, y * .62), m = N(x * .7 + 150, y * .7 + 90 + s), o = min(x - 9, w - 9 - x, y - 9, h - 9 - y) + (fine - .5) * 7 + (n - .5) * 5;
    if (o < 0) continue;
    const qx = max(b.l - x, x - b.r) + rad, qy = max(b.t - y, y - b.b) + rad, d = hypot(max(qx, 0), max(qy, 0)) + min(max(qx, qy), 0) - rad + (n - .5) * 30 + (m - .5) * 14 + (fine - .5) * 8;
    const u = y < b.b ? y / b.b * .8 : .8 + (y - b.b) / (h - b.b) * .2, A = DUSK(clamp(u + (n - .5) * .09)); let R = A[0], G = A[1], B = A[2], v = 1, a;
    if (d < 0) { a = exp(d / 13) * .16 + (d > -7 ? .1 : 0); R = 128; G = 142; B = 128; } // the damp that crept under the words
    else {
      a = d < 13 + (m - .5) * 14 ? .74 : 1; v -= exp(-d / 1.7) * .26; if (d > 13 + (m - .5) * 14 && d < 17 + (m - .5) * 14) v -= .07;
      const p = N(x * .5 + n * 34 + y * .3, y * .8 + 70 + s) * .8 + N(x * 1.3 + 9, y * 1.3 + m * 20) * .2 - .55, q = N(x * .45 + 90 + m * 34, y * .75 + 20) - .56;
      if (p > 0) { const t = .13 + exp(-p * 130) * .13; R += (176 - R) * t; G += (186 - G) * t; B += (156 - B) * t; }
      if (q > 0) { const t = .16 + exp(-q * 120) * .15; R += (14 - R) * t; G += (36 - G) * t; B += (44 - B) * t; }
      if (moon) { const z = hypot(x - moon[0], y - moon[1]) + (n - .5) * 40 + (fine - .5) * 7; for (const [Q, t] of [[2.6, .12], [1.75, .2]]) { const l = z - moon[2] * Q; if (l < 0) { const T = t + exp(l / 2.4) * .12; R += (196 - R) * T; G += (204 - G) * T; B += (166 - B) * T; } } }
      v += (N(x * 2.6 + 9, y * 2.6) - .5) * .16; v -= exp(-o / 1.6) * .22;
    }
    D[k] = R * v; D[k + 1] = G * v; D[k + 2] = B * v; D[k + 3] = a * 255 * min(1, o);
  }
  g.putImageData(im, 0, 0); yield; c.imageSmoothingQuality = 'high'; c.drawImage(e, 0, 0, w, h); e.width = 0;
}
function theMoon(c, r, x, y, R) {
  const P = ring(x, y, R, R, 18, 0, r, .012); blob(c, P, .8); c.fillStyle = '#f3e6bd'; c.fill(); c.save(); blob(c, P, .8); c.clip(); blooms(c, r, x - R, y - R, R * 2, R * 2, [[206, 188, 140], [255, 250, 224], [188, 176, 146]], 13, .2);
  for (const [u, v, a, q] of [[-.3, -.25, .26, .2], [.22, -.1, .3, .22], [-.05, .35, .34, .17], [.42, .4, .16, .12], [-.52, .24, .13, .16]]) wash(c, ring(x + u * R, y + v * R, a * R, q * R, 8, r(), r, .35), [150, 144, 124], .3, 3, 1.2, r);
  c.fillStyle = 'rgba(96,78,50,.5)'; c.beginPath(); for (let i = 0; i < R * 1.4; i++) { const a = 1.9 + i / R * 1.9, k = R * .985; pen(c, [[x + cos(a) * k, y + sin(a) * k], [x + cos(a + .1) * k * .94, y + sin(a + .1) * k * .94], [x + cos(a + .15) * k * r.in(.74, .9), y + sin(a + .15) * k * r.in(.74, .9)]], .6, i); } c.fill(); c.restore();
  ink(c, [...P.slice(5), ...P.slice(0, 3)], 1.1, 'rgba(46,34,22,.8)', .4, .3);
}
function stars(c, r, w, h, n) { for (let i = 0; i < n; i++) { const x = r.in(18, w - 18), y = r.in(14, h), z = r.in(.5, 1.1); c.fillStyle = 'rgba(248,238,204,.85)'; if (r() < .22) for (let k = 0; k < 4; k++) { const a = k * PI / 2 + .1; ink(c, [[x, y], [x + cos(a) * 3.6, y + sin(a) * 3.6]], .9, 'rgba(250,240,208,.9)', 1, .05); } else { blob(c, ring(x, y, z, z, 5, 0, r, .3)); c.fill(); } } }
/** A trunk, bough or root: points are [x, y, width]. Lit from the moon's side. */
function limb(c, r, P, lit = 1, col = [74, 56, 42]) {
  const S = spline(P, 3), n = S.length, off = (i, q) => { const a = S[max(0, i - 1)], b = S[min(n - 1, i + 1)], l = hypot(b[0] - a[0], b[1] - a[1]) || 1, k = S[i][2] / 2 * q * (1 + (N(i * 5 + q * 40, S[0][0] + 60) - .5) * .28); return [S[i][0] - (b[1] - a[1]) / l * k, S[i][1] + (b[0] - a[0]) / l * k]; };
  const L = S.map((_, i) => off(i, 1)), R = S.map((_, i) => off(i, -1)), O = [...L, ...R.slice().reverse()]; poly(c, O); c.fillStyle = rgb(col); c.fill(); c.save(); poly(c, O); c.clip();
  for (let k = 0; k < 7; k++) { const q = r.pm(1), a = floor(r() * n * .6), b = min(n - 1, a + floor(r.in(.25, .6) * n)), T = []; for (let i = a; i <= b; i += 3) T.push(off(i, q)); if (T.length > 2) ink(c, T, S[a][2] * r.in(.12, .3), rgb(r.pick([[46, 34, 28], [104, 80, 56], [58, 70, 52], [38, 32, 30]]), .5), .5, .3); }
  for (let q = -.92; q < .95; q += clamp(2.6 / S[0][2], .1, .5)) { let i = floor(r() * 9); while (i < n - 3) { const m = floor(r.in(7, 30)), T = []; for (let j = i; j < min(n, i + m); j += 2) T.push(off(j, q + (N(j * 6, q * 90 + 99) - .5) * .16)); if (T.length > 2) ink(c, T, r.in(.4, 1.3), 'rgba(18,12,9,.85)', .3, .2); i += m + floor(r() * 7); } }
  for (let k = 0; k < 6; k++) { const q = lit * r.in(.45, .9), a = floor(r() * n * .7), b = min(n - 1, a + floor(r.in(8, 40))), T = []; for (let i = a; i <= b; i += 2) T.push(off(i, q)); if (T.length > 2) ink(c, T, r.in(.7, 1.7), 'rgba(222,200,150,.6)', .3, .2); }
  c.restore(); ink(c, L, lit > 0 ? 1.3 : 2.1, NIGHT_INK, .9, .6); ink(c, R, lit > 0 ? 2.1 : 1.3, NIGHT_INK, .9, .6); return S;
}
const grass = (c, r, x0, x1, y, n, len) => { for (let i = 0; i < n; i++) { const x = r.in(x0, x1), l = len * r.in(.4, 1.2), q = r.pm(l * .6), v = y(x) + r.in(-1, 4); ink(c, [[x, v], [x + q * .3, v - l * .6], [x + q, v - l]], r.in(1, 2.4), rgb(mix(LEAF(r.in(.12, .5)), [30, 40, 30], .2)), 1, .05); if (r() < .3) ink(c, [[x + .8, v], [x + q * .3 + .8, v - l * .6], [x + q, v - l]], .5, NIGHT_INK, .8, .05); } };
function hills(c, r, w, y) { for (const [d, a, col] of [[-16, 26, [104, 112, 108]], [-3, 17, [58, 84, 86]]]) { const s = r() * 200, P = []; for (let x = 6; x <= w - 6; x += 7) P.push([x, y + d + (N(x * .7 + s, s) - .5) * a * 2 + (N(x * 5, s) - .5) * 4]); const foot = []; for (let x = w - 7; x > 6; x -= 6) foot.push([x, y + 19 + (N(x * .9, s + 40) - .5) * 6]); poly(c, [...P, ...foot]); c.fillStyle = rgb(col, .82); c.fill(); ink(c, P, .7, 'rgba(18,34,38,.5)', .8, .8); } }
function bat(c, x, y, s, a) { c.save(); c.translate(x, y); c.rotate(a); c.scale(s, s); poly(c, spline([[0, -3], [3, -6], [4, -2], [12, -9], [26, -6], [32, 4], [25, 1], [20, 7], [13, 3], [8, 9], [0, 6], [-8, 8], [-13, 3], [-21, 6], [-25, 0], [-33, 2], [-25, -8], [-12, -9], [-4, -2], [-3, -6], [0, -3]], .8)); c.fillStyle = '#141a20'; c.fill(); for (const k of [-1, 1]) for (const q of [[25, 1], [13, 3]]) ink(c, [[k * 12, -8], [k * q[0], q[1]]], .8, 'rgba(120,138,140,.7)'); c.restore(); }
function ivy(c, r, x, y, s, a) { const P = [[0, 0], [-.55, .12], [-.95, -.2], [-.52, -.42], [-.5, -.85], [-.16, -.72], [0, -1.25], [.18, -.7], [.55, -.8], [.5, -.4], [.95, -.14], [.5, .14]].map(([u, v]) => { u *= s * r.in(.86, 1.14); v *= s; return [x + u * cos(a) - v * sin(a), y + u * sin(a) + v * cos(a)]; }), col = LEAF(r.in(.2, .62)); poly(c, P); c.fillStyle = rgb(col); c.fill(); ink(c, [P[0], [lerp(P[0][0], P[6][0], .6), lerp(P[0][1], P[6][1], .6)], P[6]], .6, rgb(mix(col, [240, 236, 190], .5), .8)); c.strokeStyle = NIGHT_INK; c.lineWidth = .7; poly(c, P); c.stroke(); }
/** A strand of willow from the bough. */
function strand(c, r, x, y, l, lean, tone) { const P = [[x, y], [x + lean * .3, y + l * .3], [x + lean * .7 + r.pm(4), y + l * .7], [x + lean + r.pm(5), y + l]]; sprig(c, r, P, round(l / 5.6), r.in(10, 14), { col: () => LEAF(clamp(tone + r.pm(.2))), line: '#16302c' }); }

function rose(c, r, x, y, R, tone = 0) {
  const cols = [[[122, 40, 52], [146, 54, 62]], [[168, 78, 80], [186, 98, 96]]][tone], dark = '#2c0e14';
  for (const a of [.4, 2.2, 3.9, 5.2]) { const u = a + r.pm(.3), at = (t, q) => [x + cos(u) * R * t - sin(u) * R * q, y + sin(u) * R * t + cos(u) * R * q], P = [at(.6, 0), at(1, .34), at(1.4, .3), at(1.78, 0), at(1.4, -.32), at(1, -.3)]; wash(c, P, LEAF(r.in(.3, .55)), 1.2, 2, .5, r); ink(c, [...P, P[0]], .9, NIGHT_INK, .7, .7); ink(c, [at(.7, 0), at(1.2, .03), at(1.7, 0)], .6, NIGHT_INK); for (const q of [1, 1.25, 1.45]) for (const k of [-1, 1]) ink(c, [at(q, 0), at(q + .16, k * .2)], .4, NIGHT_INK); }
  for (const [d, z, n, t] of [[.56, .58, 5, 0], [.36, .5, 5, .12], [.19, .38, 4, .05], [.05, .24, 3, -.18]]) for (let i = 0; i < n; i++) {
    const a = i / n * 6.283 + d * 9 + r.pm(.2), px = x + cos(a) * R * d, py = y + sin(a) * R * d, col = mix(r.pick(cols), t > 0 ? [255, 214, 196] : [40, 8, 16], abs(t) * 2), P = ring(px, py, R * z, R * z * .82, 8, a + 1.57, r, .1); blob(c, P, .5); c.fillStyle = rgb(col); c.fill(); c.save(); blob(c, P, .5); c.clip(); wash(c, ring(x, y, R * (d + z * .45), R * (d + z * .4), 8, 0, r, .12), [70, 14, 28], .5, 3, 1.4, r); ink(c, [-.7, -.2, .3, .7].map(q => [px + cos(a + q) * R * z * .8, py + sin(a + q) * R * z * .72]), R * .1, 'rgba(250,200,184,.4)', .3, .3); c.restore();
    ink(c, [-1.35, -.8, -.2, .4, .95, 1.4].map(q => [px + cos(a + q) * R * z * (1 + r.pm(.05)), py + sin(a + q) * R * z * .92]), 1.2, dark, .3, .3);
  }
  ink(c, Array.from({ length: 13 }, (_, i) => [x + cos(i * .8) * R * .021 * i, y + sin(i * .8) * R * .02 * i]), .9, dark, .4, .5);
}
/** Dark water with the moon broken across it. */
function water(c, r, w, h, y, mx) {
  const P = []; for (let x = 8; x <= w - 8; x += 8) P.push([x, y + (N(x * 4, 7) - .5) * 2]); poly(c, [...P, [w - 9, h - 9], [w * .5, h - 8], [9, h - 9]]); c.fillStyle = 'rgba(26,62,68,.72)'; c.fill();
  for (let i = 0; i < 26; i++) { const x = r.in(12, w - 60), v = lerp(y + 3, h - 14, r()), l = r.in(14, 54); ink(c, [[x, v], [x + l * .3, v - 1], [x + l * .7, v + 1], [min(w - 11, x + l), v]], r.in(.6, 2), r.pick(['rgba(12,32,38,.7)', 'rgba(140,170,160,.4)', 'rgba(196,128,116,.4)']), .1, .1); }
  for (let v = y + 4; v < h - 14; v += r.in(3.6, 6)) { const l = r.in(6, 24) * (1 - (v - y) / (h - y) * .4), x = mx + r.pm(7); ink(c, [[x - l, v], [x, v + r.pm(1)], [x + l, v]], r.in(1.2, 2.6), 'rgba(246,234,190,.8)', .1, .1); }
}

const SCENES = [
  /** Under a willow, by the lake. */
  { moon: (w) => [w * .7, 74, 33], *draw(c, w, h, r, b, M) {
    const g = h - 58, land = x => g + 6 + (N(x * 1.2, 31) - .5) * 12 + max(0, x - w * .52) * .24;
    yield; hills(c, r, w, b.b + 28); water(c, r, w, h, b.b + 42, w * .74); theMoon(c, r, ...M); stars(c, r, w, 100, 22); bat(c, M[0] - 52, M[1] + 22, .42, -.2); bat(c, M[0] - 74, M[1] + 6, .3, .2);
    yield; for (let i = 0; i < 9; i++) strand(c, r, r.in(w * .1, w - 14), r.in(8, 26), r.in(30, 84), r.pm(8), .16);
    yield; const E = []; for (let x = 7; x <= w * .8; x += 5) E.push([x, land(x)]); poly(c, [...E, [w * .74, h - 12], [w * .4, h - 9], [8, h - 9]]); c.fillStyle = '#24402f'; c.fill(); c.save(); c.clip(); blooms(c, r, 0, g - 10, w * .8, 70, [[70, 96, 58], [18, 40, 36], [104, 84, 50]], 22, .3); c.restore(); ink(c, E, 1, NIGHT_INK, .6, .2);
    yield; limb(c, r, [[30, g - 30, 26], [52, g + 4, 17], [92, g + 16, 9], [134, g + 21, 3]], -1); limb(c, r, [[24, g - 26, 24], [22, g + 8, 18], [38, g + 28, 10], [66, g + 38, 3]], -1);
    yield; limb(c, r, [[16, h - 14, 44], [23, g - 40, 36], [19, lerp(b.t, g, .55), 30], [25, lerp(b.t, g, .25), 29], [20, b.t - 20, 30], [32, 66, 25], [62, 36, 18], [116, 22, 12], [182, 26, 8], [238, 19, 5], [282, 28, 2.4]], -1);
    yield; limb(c, r, [[24, b.t + 4, 17], [36, 92, 12], [70, 74, 8], [108, 80, 5], [136, 74, 2]], -1); limb(c, r, [[124, 22, 7], [140, 38, 5], [172, 46, 3], [196, 42, 1.6]], -1);
    yield; for (let y = b.t + 40; y < g - 40; y += r.in(5, 9)) if (N(y * 1.4, 88) > .42) ivy(c, r, 20 + sin(y / 21) * 11 + r.pm(5), y, r.in(5, 8), r.pm(1.2));
    yield; drawSpot(c, 'raven', 136, 1, 50, { seed: 2 });
    const over = (x) => x < 62 ? 60 : x < 190 ? 26 : 24; // strands fall longest at the right, clear of the words
    yield; for (let i = 0; i < 17; i++) { const x = lerp(60, w * .72, i / 16) + r.pm(6); strand(c, r, x, over(x), r.in(20, max(30, b.t - over(x) - 26)), r.pm(9), r.in(.35, .6)); }
    yield; for (let i = 0; i < 11; i++) { const x = lerp(w * .74, w - 12, i / 10) + r.pm(3), out = x > b.r + 4; strand(c, r, x, r.in(6, 22), out ? r.in(.35, .92) * (g - 60) : r.in(24, b.t - 46), out ? r.pm(4) : r.pm(9), r.in(.3, .66)); }
    yield; grass(c, r, 14, w * .66, land, 70, 15); drawSpot(c, 'book', 112, g - 31, 48, { seed: 4, a: -.05 }); drawSpot(c, 'candle', 76, g - 40, 46, { seed: 2 }); drawSpot(c, 'guineapig', 166, g - 16, 34, { seed: 3 });
    yield; drawSpot(c, 'lily', w - 92, h - 58, 46, { seed: 2 }); drawSpot(c, 'lily', w - 54, h - 44, 32, { seed: 5, flip: true }); grass(c, r, 14, w * .56, x => land(x) + 14, 40, 13);
  } },
  /** A ruined chapel. The priest is out; the fox is in. */
  { moon: w => [w * .5, 88, 30], *draw(c, w, h, r, b, M) {
    const g = h - 56, land = x => g + (N(x * 1.1, 61) - .5) * 12, stone = () => mix(r.pick([[126, 134, 120], [112, 122, 114], [142, 142, 122], [98, 112, 108]]), [40, 60, 62], .16);
    yield; hills(c, r, w, b.b + 28); water(c, r, w, h, b.b + 42, w * .5); theMoon(c, r, ...M); stars(c, r, w, 120, 26); for (const [x, y, s, a] of [[M[0] - 44, M[1] - 22, .62, -.25], [M[0] + 40, M[1] + 14, .46, .3], [M[0] + 12, M[1] - 40, .34, .1], [M[0] - 62, M[1] + 12, .3, .1]]) bat(c, x, y, s, a);
    yield; const E = []; for (let x = 7; x <= w - 7; x += 5) E.push([x, land(x)]); poly(c, [...E, [w - 9, h - 9], [9, h - 9]]); c.fillStyle = '#26402f'; c.fill(); c.save(); c.clip(); blooms(c, r, 0, g - 10, w, 70, [[74, 98, 60], [18, 40, 36], [96, 84, 54]], 26, .3); c.restore(); ink(c, E, 1, NIGHT_INK, .6, .6);
    const Ro = w * .73 - 13, turn = Math.acos(w * .23 / Ro), tall = (b.t - 20) / sin(turn), arch = (t, d) => [w * .73 - cos(turn * t) * (Ro - d), b.t - 4 - sin(turn * t) * (tall - d)]; // up one side of a pointed arch
    const block = K => { // squared once, weathered since
      const P = []; K.forEach((p, i) => { const q = K[(i + 1) % 4], l = hypot(q[0] - p[0], q[1] - p[1]), n = max(2, ceil(l / 5)), ch = min(.3, 1.8 / l); for (let j = 0; j <= n; j++) { const t = lerp(ch, 1 - ch, j / n); P.push([lerp(p[0], q[0], t) + r.pm(.8), lerp(p[1], q[1], t) + r.pm(.8)]); } });
      poly(c, P); c.fillStyle = rgb(stone()); c.fill(); c.save(); c.clip(); blooms(c, r, min(...K.map(p => p[0])), min(...K.map(p => p[1])), 30, 28, [[164, 166, 140], [70, 90, 88], [92, 110, 80]], 4, .32); c.restore(); c.save(); poly(c, P); c.clip(); c.fillStyle = 'rgba(22,28,28,.55)'; const x = min(...P.map(p => p[0])), y = min(...P.map(p => p[1])); hatch(c, r, x, y, 26, 24, 7, .9, 7, .7); c.restore(); c.fillStyle = NIGHT_INK; c.beginPath(); pen(c, [...P, P[0]], 1.25, K[0][0], .8, .8); c.fill(); ink(c, [[K[0][0] + 2.5, K[0][1] + 1.8], [K[1][0] - 2.5, K[1][1] + 1.8]], .8, 'rgba(236,228,190,.6)'); };
    yield; for (const k of [0, 1]) { // the two shafts, then the arch springing off them
      const X = v => k ? w - v : v; for (let y = g + 8, i = 0; y > b.t + 4; i++) { const t = r.in(19, 29), y1 = max(b.t, y - t), cut = r.in(10, 20); if (i % 2) block([[X(8 + r.pm(1)), y1], [X(33 + r.pm(1.4)), y1 + r.pm(1)], [X(33 + r.pm(1.4)), y], [X(8), y]]); else { block([[X(8), y1], [X(7 + cut), y1], [X(7 + cut), y], [X(8), y]]); block([[X(8 + cut), y1], [X(33 + r.pm(1.4)), y1 + r.pm(1)], [X(33 + r.pm(1.4)), y], [X(8 + cut), y]]); } y = y1; }
      block([[X(6), g + 18], [X(41), g + 18], [X(41), g + 7], [X(6), g + 6]]); block([[X(6), b.t - 5], [X(39), b.t - 5], [X(36), b.t + 5], [X(6), b.t + 5]]);
      const n = 10; for (let i = 0; i < n; i++) { if (k && (i === 6 || i === 7)) continue; const p = (t, R) => { const q = arch(t, R); return [X(q[0]), q[1]]; }; block([p(i / n, 0), p((i + .98) / n, 0), p((i + .98) / n, 22 + r.pm(2)), p(i / n, 22 + r.pm(2))]); }
      ink(c, Array.from({ length: 12 }, (_, i) => { const y = lerp(b.t + 12, g, i / 11); return [X(28 + r.pm(.5)), y]; }), .9, 'rgba(16,24,26,.7)', .8, .8);
    }
    yield; for (const [x0, a, z, s] of [[18, b.t - 16, g, 3], [w - 20, lerp(b.t, g, .3), g, 9]]) { const S = []; for (let y = z; y > a; y -= 9) S.push([x0 + sin(y / 27 + s) * 10, y]); ink(c, S, 2.4, '#2a2118', 1, .3); for (const p of S) for (let i = 0; i < 2; i++) if (r() < .86) ivy(c, r, p[0] + r.pm(12), p[1] + r.pm(7), r.in(5, 9), r.pm(1.6)); }
    yield; for (let i = 0; i < 15; i++) { const q = arch(i / 22, 4); ivy(c, r, q[0] + r.pm(6), q[1] + r.pm(6), r.in(5, 9), r.pm(2)); }
    const grave = (x, W, H, a) => { c.save(); c.translate(x, land(x) + 7); c.rotate(a); const P = [[-W, 0], [-W, -H * .66], [-W * .82, -H * .86], [-W * .4, -H * .9], [0, -H * 1.04], [W * .4, -H * .9], [W * .82, -H * .86], [W, -H * .66], [W, 0]]; poly(c, P.map(p => [p[0] + 4, p[1] - 1.6])); c.fillStyle = '#3c4c49'; c.fill(); wash(c, P, [138, 144, 126], 1.6, 3, .6, r); c.save(); poly(c, P); c.clip(); blooms(c, r, -W, -H, W * 2, H, [[92, 110, 84], [170, 168, 140], [84, 96, 96]], 9, .26); c.fillStyle = 'rgba(20,26,24,.6)'; hatch(c, r, W * .3, -H, W * .7, H, 24, 1.2, 8, .7); c.restore(); ink(c, P, 1.5, NIGHT_INK, .8, .8); for (let i = 0; i < 4; i++) ink(c, [[-W * .55, -H * .58 + i * 5], [0, -H * .59 + i * 5], [W * r.in(.3, .6), -H * .58 + i * 5]], .8, 'rgba(24,28,26,.75)'); c.restore(); };
    yield; grave(w * .3, 15, 46, -.07); grave(w * .76, 13, 36, .1); drawSpot(c, 'raven', w * .3 - 17, land(w * .3) - 73, 40, { seed: 3 }); grass(c, r, 14, w - 14, land, 90, 13);
    yield; drawSpot(c, 'fox', w * .45, g - 41, 62, { seed: 2 }); drawSpot(c, 'candle', w * .64, g - 14, 34, { seed: 4 }); grass(c, r, 14, w - 14, x => land(x) + 16, 80, 15); grass(c, r, 14, w - 14, x => land(x) + 32, 60, 13);
  } },
  /** Briars, and a house with one window lit. */
  { moon: w => [w * .3, 76, 34], *draw(c, w, h, r, b, M) {
    const g = h - 46; theMoon(c, r, ...M); stars(c, r, w, 110, 24); hills(c, r, w, b.b + 28); water(c, r, w, h, b.b + 42, w * .3); const x0 = w * .62, y0 = 128, wall = [40, 56, 64];
    const crag = [[x0 - 74, y0 + 34], [x0 - 48, y0 + 9], [x0 - 34, y0 + 4], [x0 - 20, y0 - 9], [x0 + 46, y0 - 11], [x0 + 62, y0 + 2], [x0 + 84, y0 + 9], [w - 9, y0 + 30], [w - 10, y0 + 78], [x0 - 74, y0 + 78]].map(p => [p[0] + r.pm(1), p[1]]);
    yield; { // the rock is painted by itself and washed out downwards, so its foot is lost in the mist
      const [e, k] = canvas(w, y0 + 80); poly(k, crag); k.fillStyle = 'rgba(40,62,66,.95)'; k.fill(); k.save(); k.clip(); blooms(k, r, x0 - 80, y0 - 10, 200, 90, [[74, 96, 90], [18, 36, 42], [120, 100, 90]], 22, .3); k.fillStyle = 'rgba(12,22,26,.7)'; hatch(k, r, x0 - 60, y0 - 6, 170, 56, 70, 1.3, 11, 1); k.restore();
      k.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 7; i++) { const P = []; for (let x = 0; x <= w; x += 6) P.push([x, y0 + 14 + i * 6 + (N(x * 1.1, i * 40 + 9) - .5) * 22]); poly(k, [...P, [w, y0 + 90], [0, y0 + 90]]); k.fillStyle = `rgba(0,0,0,${i === 6 ? 1 : .34})`; k.fill(); }
      c.drawImage(e, 0, 0, w, y0 + 80); e.width = e.height = 0;
    }
    yield; ink(c, crag.slice(1, 7), 1.4, NIGHT_INK, .1, .1);
    const tower = (x, W, H, cone, sag = 0) => { const y = y0 - 5, P = [[x - W, y], [x - W + 1, y - H], [x + W - 1, y - H], [x + W, y]]; poly(c, P); c.fillStyle = rgb(mix(wall, [90, 100, 96], r() * .3)); c.fill(); c.save(); poly(c, P); c.clip(); c.fillStyle = 'rgba(178,180,150,.35)'; c.fillRect(x - W, y - H, W * .5, H); c.fillStyle = 'rgba(8,16,20,.6)'; hatch(c, r, x - W * .1, y - H, W, H, H * .7, 1.5, 7, .7); c.restore(); ink(c, [P[0], P[1]], 1, NIGHT_INK, .8, .8); ink(c, [P[2], P[3]], 1.4, NIGHT_INK, .8, .8); if (cone) { const Q = [[x - W - 3, y - H + 1], [x - W * .3, y - H - cone * .55], [x + sag, y - H - cone], [x + W * .4, y - H - cone * .5], [x + W + 3, y - H + 1]]; poly(c, Q); c.fillStyle = '#5c3640'; c.fill(); c.save(); poly(c, Q); c.clip(); c.fillStyle = 'rgba(20,10,16,.7)'; hatch(c, r, x, y - H - cone, W + 4, cone, 20, 1.2, 7, .8); c.restore(); ink(c, [...Q, Q[0]], 1.1, NIGHT_INK, .8, .8); ink(c, [[x + sag, y - H - cone], [x + sag, y - H - cone - 7]], .9, NIGHT_INK); } else for (let q = x - W; q < x + W - 2; q += 5) { c.fillStyle = rgb(wall); c.fillRect(q, y - H - 3.6, 3, 4); } };
    yield; tower(x0 + 34, 9, 38, 22, 1); tower(x0 + 12, 19, 27, 0); tower(x0 - 12, 8, 47, 27, -1.5); tower(x0 + 20, 5.5, 57, 20, 1.5); tower(x0 + 49, 6, 22, 15);
    yield; for (const [x, y] of [[x0 - 12, y0 - 38], [x0 + 6, y0 - 20], [x0 + 34, y0 - 30]]) { c.fillStyle = '#0e171b'; poly(c, [[x - 1.6, y + 5], [x - 1.7, y], [x, y - 3], [x + 1.7, y], [x + 1.6, y + 5]]); c.fill(); } poly(c, [[x0 + 17.6, y0 - 45], [x0 + 17.5, y0 - 51], [x0 + 19.8, y0 - 54.6], [x0 + 22, y0 - 51], [x0 + 22, y0 - 45]]); c.fillStyle = '#f6cd6e'; c.fill(); ink(c, [[x0 + 19.8, y0 - 54], [x0 + 19.8, y0 - 45]], .6, NIGHT_INK);
    yield; for (const [x, y, s, a] of [[x0 - 40, y0 - 78, .5, .2], [x0 + 62, y0 - 84, .36, -.3], [M[0] + 8, M[1] - 6, .62, -.15], [x0 - 24, y0 - 100, .28, 0]]) bat(c, x, y, s, a);
    yield; const E = []; const land = x => g + (N(x * 1.1, 21) - .5) * 14; for (let x = 7; x <= w - 7; x += 5) E.push([x, land(x)]); poly(c, [...E, [w - 9, h - 9], [9, h - 9]]); c.fillStyle = '#203a30'; c.fill(); c.save(); c.clip(); blooms(c, r, 0, g - 10, w, 60, [[70, 96, 60], [16, 36, 34], [92, 54, 52]], 24, .3); c.restore(); grass(c, r, 14, w - 14, land, 70, 14);
    const heads = [], briar = (P, wd) => { const S = spline(P, 4); tube(c, S, wd, [84, 82, 56], NIGHT_INK); for (let i = 4; i < S.length - 3; i += floor(r.in(3, 7))) { const p = S[i], q = S[i + 1], a = atan2(q[1] - p[1], q[0] - p[0]), k = r() < .5 ? 1 : -1, n = a + k * 1.57; if (r() < .55) { const z = r.in(5, 8); poly(c, [[p[0] - cos(a) * 2.6, p[1] - sin(a) * 2.6], [p[0] + cos(n) * z - cos(a) * 2, p[1] + sin(n) * z - sin(a) * 2], [p[0] + cos(a) * 2.6, p[1] + sin(a) * 2.6]]); c.fillStyle = '#7a3a34'; c.fill(); c.strokeStyle = NIGHT_INK; c.lineWidth = .8; c.stroke(); } else sprig(c, r, [p, [p[0] + cos(n + .3) * 8, p[1] + sin(n + .3) * 8], [p[0] + cos(n) * 17, p[1] + sin(n) * 17 - 3]], 5, 14, { col: () => LEAF(r.in(.25, .6)), line: NIGHT_INK }); } return S; };
    yield; for (const k of [0, 1]) { const X = v => k ? w - v : v, P = [[X(40), h - 12]]; for (let y = h - 50, i = k; y > (k ? b.t + 60 : b.t - 10); y -= 56, i++) P.push([X(i % 2 ? 13 : 29) + r.pm(3), y]); if (!k) P.push([20, b.t - 40], [16, 60]); const top = briar(P, 4.4).pop(); sprig(c, r, [top, [top[0] + (k ? -3 : 3), top[1] - 14], [top[0] + (k ? -13 : 13), top[1] - 26], [top[0] + (k ? -22 : 22), top[1] - 24]], 8, 13, { col: () => LEAF(r.in(.25, .6)), line: NIGHT_INK }); const Q = [[X(12), h - 12]]; for (let y = h - 66, i = k; y > b.t + 90; y -= 64, i++) Q.push([X(i % 2 ? 30 : 12) + r.pm(3), y]); briar(Q, 3); for (let y = b.t + (k ? 88 : 34); y < g - 90; y += r.in(105, 150)) heads.push([X(r.in(19, 25)), y, r.in(11, 14), r() < .4 ? 1 : 0]); }
    yield; briar([[w * .1, h - 14], [w * .3, g + 6], [w * .5, g + 18], [w * .72, g + 4], [w * .92, h - 16]], 3.8); for (const p of heads) rose(c, r, ...p); for (const [x, y, R, t] of [[34, g - 16, 21, 0], [70, g + 11, 15, 1], [w - 36, g - 12, 20, 0], [w - 74, g + 13, 14, 0], [w - 24, g - 48, 12, 1]]) rose(c, r, x, y, R, t);
    yield; drawSpot(c, 'key', w * .42, g - 17, 52, { seed: 2, a: 1.1 }); drawSpot(c, 'moth', w * .57, b.b + 14, 44, { seed: 3, a: .25 }); for (const [x, y, a] of [[w * .33, g + 27, .3], [w * .62, g + 26, 2.5], [w * .52, g + 6, -.6]]) petal(c, r, x, y, a, 11, 6, [160, 60, 66], 1.2, 2, NIGHT_INK);
  } },
];
/** Fits a plate round the words already laid out in el, resting between strokes. */
function* paintPlate(el, scene) {
  const w = el.offsetWidth, h = el.offsetHeight, t = el.querySelector('.quote-words'), old = el.querySelector('canvas'); if (!w) return; el.dataset.at = `${w},${h}`;
  const [cv, c] = canvas(w + 12, h + 12, min(devicePixelRatio || 1, 3, sqrt(3e6 / (w * h)))), r = dice(scene * 71 + 5), S = SCENES[scene], M = S.moon(w), st = getComputedStyle(el), b = { l: t.offsetLeft - 19, r: t.offsetLeft + t.offsetWidth + 12, t: parseFloat(st.paddingTop) - 12, b: h - parseFloat(st.paddingBottom) + 12 };
  try {
    c.translate(6, 6); // leaves may hang a little outside
    yield* duskRound(c, w, h, b, M, scene * 53 + 11); yield; frame(c, r, 5, 5, w - 10, h - 10, { col: 'rgba(27,18,12,.85)', gap: 3.4, w1: 1.1, w2: .5 }); yield* S.draw(c, w, h, r, b, M); yield; grain(c, 1); if (old) { old.width = 0; old.remove(); } el.prepend(cv);
  } finally { if (!cv.parentNode) cv.width = cv.height = 0; }
}
function plateFor(q, scene) {
  const text = words(q.text), note = words(q.note);
  return h('div', { class: `quote-plate quote-plate-${scene}${text.length < 60 ? ' quote-short' : text.length > LONG ? ' quote-long' : ''}` }, h('div', { class: 'quote-words' },
    h('blockquote', { class: 'quote-text' }, text),
    note ? h('p', { class: 'quote-note' }, h('span', { class: 'quote-sr' }, 'Your note: '), note) : null, cite(origin(q))));
}
// The next plate is painted while she reads, or before she asks for the first one, out of sight in a sheet of its own.
let coming = null;
function drop1() { if (!coming) return; const { job, el, host } = coming; coming = null; job.stop(); const cv = el.querySelector('canvas'); if (cv && host.contains(el)) cv.width = cv.height = 0; host.remove(); }
function plateAhead(q, scene) {
  drop1(); const el = plateFor(q, scene), host = h('div', { class: 'aside', 'aria-hidden': 'true' }, h('div', { class: 'sheet-page' }, h('div', { class: 'sheet' }, h('div', { class: 'quote-stage' }, el))));
  document.body.append(host); coming = { q, scene, el, host, wide: innerWidth, high: innerHeight, job: patient(paintPlate(el, scene), () => false) };
}
const sceneOf = q => hash(q.id) % SCENES.length;

function surprise(list) {
  let bag = [], shown = null, scene = -1, plate = null, up = null, soon = 0;
  const place = h('div', { class: 'quote-stage', 'aria-live': 'polite' });
  const letGo = () => { const cv = plate && plate.querySelector('canvas'); if (cv) cv.width = cv.height = 0; };
  const fit = new ResizeObserver(() => { if (plate && plate.dataset.at !== `${plate.offsetWidth},${plate.offsetHeight}`) drain(paintPlate(plate, scene)); });
  const pick = () => { // which one is next
    if (!bag.length) {
      bag = list.map(q => q.id);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (shown && bag.length > 1 && bag[bag.length - 1] === shown.id) bag.unshift(bag.pop());
      if (!shown && coming && bag.includes(coming.q.id)) bag.push(...bag.splice(bag.indexOf(coming.q.id), 1)); // the one that is ready
    }
    const id = bag.pop(); return list.find(q => q.id === id);
  };
  const draw = () => {
    clearTimeout(soon); shown = up || pick(); up = null;
    scene = scene < 0 ? sceneOf(shown) : (scene + 1) % SCENES.length;
    letGo(); fit.disconnect();
    if (coming && coming.q === shown && coming.scene === scene && coming.wide === innerWidth && coming.high === innerHeight) { coming.job.finish(); plate = coming.el; coming.host.remove(); coming = null; } else { drop1(); plate = plateFor(shown, scene); }
    place.replaceChildren(plate); fit.observe(plate);
    const box = place.closest('.sheet'); if (box) box.scrollTop = 0;
    if (list.length > 1) soon = setTimeout(() => { up = pick(); plateAhead(up, (scene + 1) % SCENES.length); }, 700);
  };
  draw();
  sheet({ title: 'A quote you saved', onClose: () => { clearTimeout(soon); drop1(); fit.disconnect(); letGo(); firstPlate(); }, body: [place, h('div', { class: 'row quote-center' },
    list.length > 1 ? h('button', { class: 'btn', onclick: draw }, 'Another') : null,
    h('button', { class: 'btn soft', onclick: () => copy(shown) }, 'Copy'))] });
}
let firstPlate = () => {}; // gets one ready, set by mount

/** Copy and Edit: two leaves of paper, and a pencil. Three drawings of each, so a long list is not all the same. */
const ICONS = {
  copy(c, w, h, r) { for (const [x, y, col] of [[9, 3, [150, 172, 150]], [4, 7.5, C.cream]]) shape(c, r, [[x + r.pm(.8), y], [x + 12, y + r.pm(1)], [x + 12.4, y + 14], [x + r.pm(1), y + 14.6]], col, 1.1, 1.6); for (let i = 0; i < 4; i++) ink(c, [[6.4, 11.4 + i * 2.6], [10, 11 + i * 2.6], [r.in(12, 14), 11.4 + i * 2.6]], .8); },
  edit(c, w, h, r) { shape(c, r, [[17, 2.4], [21.4, 6.4], [9.4, 18.6], [5.4, 14.6]], C.brass, 1.1, 1.6); shape(c, r, [[5.4, 14.6], [9.4, 18.6], [3, 21]], C.cream, 1, 1.6); shape(c, r, [[17, 2.4], [18.6, 1], [22.8, 5], [21.4, 6.4]], C.rose, 1, 1.6); ink(c, [[15, 6.4], [11, 10.6], [7.6, 14.4]], .8, 'rgba(255,246,214,.9)'); ink(c, [[4.6, 18.6], [3, 21]], 1.6); ink(c, [[8, 22.4], [13, 21.4], [17, 22.6], [22, 21.6]], .9, 'rgba(240,228,188,.9)'); },
};
const iconSlowly = (name, n) => pictureSlowly('quotes:' + name, 24, 24, ICONS[name], n);
const icon = (name, q) => { const e = h('span', { class: 'quote-icon', 'aria-hidden': 'true' }); e.style.backgroundImage = `url(${drain(iconSlowly(name, 1 + hash(q.id) % 3))})`; return e; };
/** The small drawings of this page, painted ahead one by one. */
export function* warm() { yield* spotSlowly('quill', 92, { seed: 3 }); for (const n of [1, 2, 3]) for (const k of ['copy', 'edit']) yield* iconSlowly(k, n); }
/** Its sheet, laid out once unseen. */
export const rehearsals = [() => openQuote()];

function emptyPage() {
  return h('div', { class: 'quote-empty' },
    onPaper(h('div', { class: 'quote-scrap on-paper quote-look-0 quote-tilt-0' },
      h('div', { class: 'quote-page quote-noted quote-beside' },
        h('p', { class: 'quote-text' }, h('span', { class: 'quote-ink' }, 'A quote you like goes here.')),
        h('p', { class: 'quote-note' }, 'and your thoughts go here!'),
        h('footer', { class: 'quote-from' }, 'the book it came from'))), { n: 5, look: 0, mark: 'gold', extra: 'tape', arrow: true, key: 'none' }),
    h('p', {}, 'Save your favorite quotes here, with your own notes next to them.'),
    h('button', { class: 'btn', onclick: () => openQuote() }, 'Add your first quote'));
}

let chosen = ''; // filter, remembered while the app is open

export function mount(el, { shown, change }) {
  const body = h('div');
  const add = h('button', { class: 'btn quote-add', onclick: () => openQuote() }, 'Add a quote');
  const lucky = h('button', { class: 'btn soft', onclick: () => surprise(visible()) }, 'Surprise me');
  const tools = h('div', { class: 'row quote-tools' }, add, lucky);
  const filter = h('select', { onchange: () => { chosen = filter.value; draw(); } });
  const filterRow = h('label', { class: 'quote-filter' }, 'Show quotes from', filter);
  const count = h('p', { class: 'dim' });
  el.append(h('h1', {}, 'Quotes'), spot('quill', 92, { seed: 3, cls: 'quote-quill' }), count, tools, filterRow, body);

  const visible = () => newest(store.get().quotes).filter(q => !chosen || origin(q).key === chosen);

  function card(q) {
    const start = words(q.text).slice(0, 40);
    return h('li', { class: 'quote-item' }, scrap(q),
      h('div', { class: 'quote-acts' },
        h('button', { 'aria-label': 'Copy quote: ' + start, onclick: () => copy(q) }, icon('copy', q), 'Copy'),
        h('button', { 'aria-label': 'Edit quote: ' + start, onclick: () => openQuote({ id: q.id }) }, icon('edit', q), 'Edit')));
  }
  function draw() {
    const all = store.get().quotes;
    const from = new Map();
    for (const q of all) { const o = origin(q); from.set(o.key, o.title || 'Source unknown'); }
    if (from.size < 2 || !from.has(chosen)) chosen = '';
    tools.hidden = count.hidden = !all.length;
    filterRow.hidden = from.size < 2;
    filter.replaceChildren(h('option', { value: '' }, 'Everything'),
      ...[...from].sort((a, b) => (a[0] === 'none') - (b[0] === 'none') || a[1].localeCompare(b[1])).map(([k, t]) => h('option', { value: k }, t)));
    filter.value = chosen;
    const list = visible();
    count.textContent = all.length === 1 ? '1 quote' : `${all.length} quotes`;
    const was = [...body.querySelectorAll('.quote-scrap')]; body.replaceChildren(all.length ? h('ul', { class: 'quote-list', role: 'list' }, list.map(card)) : emptyPage());
    wall.hang(body, was);
  }
  const wall = gallery(el.parentNode, shown);
  let soon = 0; firstPlate = () => { clearTimeout(soon); soon = setTimeout(() => { const list = visible(); if (shown() && list.length && !coming && !document.querySelector('.shade')) { const q = list[Math.floor(Math.random() * list.length)]; plateAhead(q, sceneOf(q)); } }, 900); };
  draw();
  store.subscribe(() => change(() => { if (!document.querySelector('.shade .quote-stage')) drop1(); draw(); firstPlate(); }));
  return { hurry: wall.hurry, come() { wall.wake(); firstPlate(); }, rest() { clearTimeout(soon); drop1(); wall.rest(); } };
}

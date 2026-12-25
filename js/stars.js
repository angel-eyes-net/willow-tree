import { store } from './store.js';
import { h, sheet, toast, today, hash } from './ui.js';
import { openRec, deckBack } from './recs.js';
import { offers } from './books.js';
import { moodsOf } from './known.js';
import { dress, picture, canvas, dice, ink, line, pen, hatch, tube, wash, shape, blooms, blob, poly, ring, rgb, sheetOfPaper, frame, grain, DRAW, C, INK, patient, drain, pictureSlowly, spotSlowly } from './ink.js';
import { MOODS, SUNS, MOONS, RISINGS, PISCES, HOUSES, APOLOGIES } from '../data/chart.js';
import { CARDS } from '../data/cards.js';

const MAX = 5;

/** Repeatable number from 0 up to 1 for a piece of text. Mixed again because hash() keeps similar texts close. */
function rnd(text) {
  let n = hash(text);
  n = Math.imul(n ^ (n >>> 16), 2246822507);
  n = Math.imul(n ^ (n >>> 13), 3266489909);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const norm = t => t.trim().toLowerCase().replace(/\s+/g, ' ');
const basis = loved => loved.map(norm).sort().join('|');
const find = (list, id) => list.find(x => x.id === id) || list[0];

/* ---------- the reader's chart: choosing ---------- */

/** Weighted, repeatable pick: a mood she tapped counts four, one found in her books two at most. */
function choose(list, moods, found, text, not) {
  const top = Math.max(1, ...Object.values(found));
  let best = null, low = Infinity;
  for (const x of list) {
    if (x.id === not) continue;
    const hits = x.tags.filter(t => moods.includes(t)).length;
    const score = -Math.log(1 - rnd(`${text}/${x.id}`)) / (1 + 4 * hits + x.tags.reduce((n, t) => n + 2 * (found[t] || 0) / top, 0));
    if (score < low) { low = score; best = x; }
  }
  return best.id;
}
function castChart({ loved, authors, moods, found }, seed = 0, old = {}) {
  const b = `${basis(loved)}/${[...moods].sort()}/${seed}`;
  return {
    loved, authors, moods, found, seed, madeOn: today(),
    picks: {
      sun: choose(SUNS, moods, found, b + '/sun', old.sun),
      moon: choose(MOONS, moods, found, b + '/moon', old.moon),
      rising: choose(RISINGS, moods, found, b + '/rising', old.rising),
    },
  };
}
/** The moods in her books, most frequent first: {mood: number of books}. Takes 5 seconds at the very most. */
async function readMoods(loved, authors) {
  const count = {};
  const books = await moodsOf(loved.map((title, i) => ({ title, author: authors[i] || '' })));
  books.forEach(b => b.moods.forEach(m => { count[m] = (count[m] || 0) + 1; }));
  return Object.fromEntries(Object.entries(count).sort((a, b) => b[1] - a[1]));
}
/** What an earlier drawing found, or null for a chart from before there was any of this. */
const foundIn = c => c && c.found && typeof c.found === 'object' && !Array.isArray(c.found)
  ? Object.fromEntries(Object.entries(c.found).filter(([, n]) => n > 0)) : null;
const authorsIn = c => c.loved.map((t, i) => Array.isArray(c.authors) && typeof c.authors[i] === 'string' ? c.authors[i] : authorOnShelf(t));
function authorOnShelf(title) {
  const b = store.get().books.find(x => norm(String(x.title || '')) === norm(title) && x.author);
  return b ? String(b.author) : '';
}

// How the stars speak of each mood. Every phrase must also read well inside a list.
const NOTICED = {
  slowburn: ['slow burns', 'people who take forever to kiss'], enemies: ['enemies who become lovers', 'people who hate each other at first'],
  gothic: ['gothic houses', 'creepy old houses'], magic: ['dark magic', 'magic that goes wrong'],
  academia: ['dark academia', 'students with secrets'], ache: ['books that make you cry', 'sad endings'],
  wit: ['funny women', 'good jokes'], messy: ['messy women', 'women making bad decisions'],
  tender: ['people being kind to each other', 'sweet characters'], myth: ['myths and fairy tales', 'gods and old stories'],
  mystery: ['secrets', 'people hiding things'], dream: ['strange books', 'dreamy books'],
  family: ['found families', 'friends who become family'], epic: ['very long series', 'books with maps in them'],
  fangs: ['vampires', 'very old, very handsome men'], heat: ['spice', 'spicy chapters'],
};
const OPENINGS = ['The stars see ', 'Your books have a lot of ', 'You really like ', 'In your books there are '];
/** Printers' quote marks, where the words are typed with straight ones. */
const curly = t => t.replace(/"(.*?)"/g, '“$1”').replace(/'/g, '’');
/** One line on what the stars saw in her books, or null when they saw nothing they know. */
function noticed(chart) {
  const found = foundIn(chart) || {}, b = `${basis(chart.loved)}/${chart.seed}/saw`;
  const ids = Object.keys(found).filter(id => NOTICED[id]).slice(0, 3);
  if (!ids.length) return null;
  const say = ids.map(id => NOTICED[id][Math.floor(rnd(`${b}/${id}`) * 2)]);
  const last = ids.length - 1;
  return OPENINGS[Math.floor(rnd(b) * OPENINGS.length)] + (last ? say.slice(0, last).join(', ') + ' and ' + say[last] : say[0]) + '.';
}
const readable = c => !!c && Array.isArray(c.loved) && c.loved.length > 0 && !!c.picks;

/* ---------- the pens at work: glyphs, figures and faces ---------- */

// Aries to Pisces as pen strokes, each on a 24 by 24 square.
const SIGNS = [
  [[[4, 10], [3, 5], [7, 3], [11, 7], [12, 21]], [[20, 10], [21, 5], [17, 3], [13, 7], [12, 20]]],
  [[[4, 3], [7, 8], [12, 10], [17, 8], [20, 3]], [[12, 10], [6.5, 12], [7, 19], [12, 21.5], [17.4, 19], [17.4, 12.4], [11.6, 10]]],
  [[[4, 3], [12, 5.4], [20, 3]], [[4, 21], [12, 18.8], [20, 21]], [[9, 5], [8.6, 12], [9, 19]], [[15, 5], [15.4, 12], [15, 19]]],
  [[[21, 8], [13, 4], [5, 7], [4, 11], [8, 12], [9, 8.4], [5, 7.4]], [[3, 16], [11, 20], [19, 17], [20, 13], [16, 12], [15, 15.6], [19, 16.6]]],
  [[[9, 14], [4, 15], [5, 20], [9, 19.6], [9.4, 14.6], [6.4, 8], [9, 3.6], [15, 4], [16.4, 9], [13.6, 16], [15.6, 21], [20, 18]]],
  [[[3, 5], [5, 7], [5, 18]], [[5, 8], [7.6, 5], [10, 8], [10, 18]], [[10, 8], [12.6, 5], [15, 8], [15, 17], [19, 21.6]], [[15, 11], [19, 9], [19.6, 14], [12, 21]]],
  [[[3.6, 20.4], [12, 20], [20.4, 20.4]], [[3.6, 15.6], [9, 15.4], [6, 10.6], [8, 5.6], [12, 4], [16, 5.6], [18, 10.6], [15, 15.4], [20.4, 15.6]]],
  [[[3, 5], [5, 7], [5, 18]], [[5, 8], [7.6, 5], [10, 8], [10, 18]], [[10, 8], [12.6, 5], [15, 8], [15, 17], [17.6, 20], [21.6, 18]], [[18.6, 16], [21.8, 18], [20, 21.4]]],
  [[[4, 20], [12, 11.6], [20, 4]], [[12, 4.4], [16, 4.2], [20, 4], [19.8, 8], [19.6, 12]], [[7, 11], [10, 13.6], [13, 17]]],
  [[[3, 5], [6, 7], [6.6, 16]], [[6.4, 9], [10, 4.4], [13, 8], [13, 16], [9, 21.6]], [[13, 15], [16, 11.4], [20.4, 14], [18, 18.6], [13, 15.6]]],
  [[[2.6, 10], [6.6, 6.6], [9.4, 10], [13, 6.6], [16, 10], [21.6, 6.4]], [[2.6, 17.4], [6.6, 14], [9.4, 17.4], [13, 14], [16, 17.4], [21.6, 13.8]]],
  [[[5.4, 3], [9, 8], [9.2, 15], [5, 21.4]], [[18.6, 3], [15, 8], [14.8, 15], [19, 21.4]], [[3.6, 12.2], [12, 11.7], [20.4, 12.3]]],
];
const DIGITS = [
  [[[1, 3.4], [4, 0], [4.2, 7], [4, 13]]],
  [[[.6, 3], [3.6, 0], [7, 2.6], [4.4, 7.6], [.4, 12.8]], [[.4, 12.6], [4, 12], [7.8, 12.8]]],
  [[[.8, 1.6], [4, 0], [6.6, 2.6], [3.4, 5.8]], [[3.4, 5.8], [7.4, 8], [5.6, 12.6], [.4, 12]]],
  [[[5, 0], [3, 4.6], [.2, 8.6]], [[.2, 8.6], [4, 8.4], [8.2, 8.6]], [[5.6, 4.4], [5.4, 9], [5.6, 13.6]]],
  [[[1.6, .4], [1.2, 3], [1, 5.6]], [[1.6, .5], [4.6, .8], [7.2, 0]], [[1, 5.8], [5.4, 4.8], [7.4, 8.6], [4.8, 12.6], [.4, 12]]],
];
const { sin, cos, PI } = Math;
const PALE = '#eadfb6', SEPIA = 'rgba(58,34,20,.85)', FUR = [186, 134, 88];
const strokes = (c, list, w, col) => list.forEach(P => ink(c, P, w, col, .55, .5));
const inside = (c, P, fn) => { c.save(); blob(c, P); c.clip(); fn(); c.restore(); };
const bow = (x, y, R, a, b, n = 10, k = 1) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [x + cos(t) * R, y + sin(t) * R * k]; });
/** A star as a pen makes one: long thin rays of different lengths, no two alike. */
function penStar(c, r, x, y, R, col, tint) {
  const turn = r.pm(.2);
  for (let k = 0; k < 8; k++) {
    const a = turn + k * PI / 4 + r.pm(.07), l = R * (k % 2 ? r.in(.3, .46) : r.in(.82, 1.12)), w = R * (k % 2 ? .15 : .3);
    c.fillStyle = col; poly(c, [[x + cos(a + 1.5) * w, y + sin(a + 1.5) * w], [x + cos(a) * l, y + sin(a) * l], [x + cos(a - 1.5) * w, y + sin(a - 1.5) * w]]); c.fill();
  }
  if (tint) { wash(c, ring(x, y, R * .24, R * .24, 6, 0, r, .2), tint, .8, 2, .3, r); }
}

/** Head and shoulders of somebody with her eyes closed. bob: short hair. */
function bust(c, r, { coat, hair, bob = 0, w = 1 }) {
  const M = P => P.concat([...P].reverse().filter(p => p[0] !== 50).map(([x, y]) => [100 - x, y])), dark = hair.map(v => v * .55);
  shape(c, r, M(bob ? [[50, 9], [30, 14], [20, 32], [19, 54], [27, 67], [50, 69]] : [[50, 8], [29, 14], [20, 34], [21, 56], [13, 74], [18, 92], [36, 88], [50, 80]]), hair, 3 * w);
  if (!bob) for (const k of [-1, 1]) for (const d of [0, 6]) ink(c, [[50 + k * (25 - d * .5), 52], [50 + k * (28 - d), 70], [50 + k * (25 - d), 86]], 1.5 * w, rgb(dark), .3, .2);
  shape(c, r, M([[50, 80], [42, 73], [28, 80], [21, 98], [50, 99]]), coat, 3 * w); shape(c, r, M([[50, 82], [43, 75], [44, 60], [50, 60]]), C.blush, 2 * w);
  ink(c, [[38, 76], [50, 87], [62, 76]], 2 * w, rgb(C.cream), .6, .6);
  shape(c, r, M([[50, 22], [37, 26], [32, 42], [37, 58], [50, 67]]), [240, 208, 184], 2.6 * w);
  for (const k of [-1, 1]) {
    const X = v => 50 + k * v; wash(c, ring(X(11), 53, 4.4, 3.4, 7, 0, r, .1), C.rose, .55, 2, .6, r);
    ink(c, [[X(4.6), 44.6], [X(8.6), 47.4], [X(13), 44.4]], 2.5 * w, INK, .6, .6); ink(c, [[X(5.4), 38.6], [X(9.4), 36.8], [X(13), 38.4]], 1.4 * w, rgb(dark), .4, .4);
    shape(c, r, [[50, 17], [X(13), 17], [X(22), 32], [X(20), bob ? 54 : 48], [X(16), 40], [X(9), 29], [50, 23]], hair, 2.2 * w); ink(c, [[X(3), 20], [X(12), 24], [X(18), 36]], 1.2 * w, rgb(dark), .3, .2);
  }
  ink(c, [[50, 47], [51.4, 52], [49.4, 53.4]], 1.4 * w, SEPIA); ink(c, [[45.6, 58], [50, 60.4], [54.4, 58]], 2 * w, rgb(C.wine), .5, .5);
}
// Each figure is made in a space 100 across and shown about 36 wide, so its lines are heavy.
const FIGURES = [
  (c, r) => { // ram
    shape(c, r, [[50, 22], [66, 30], [67, 50], [60, 74], [50, 86], [40, 74], [33, 50], [34, 30]], C.cream, 3.2);
    for (const k of [-1, 1]) { const X = v => 50 + k * v, H = [[X(6), 22], [X(24), 12], [X(42), 24], [X(44), 48], [X(30), 58], [X(22), 46], [X(30), 36]]; ink(c, H, 13, INK, .9, .4); ink(c, H, 8.6, rgb(C.brass), .9, .4); for (let i = 1; i < 6; i++) { const p = H[i]; ink(c, [[p[0] - 4, p[1] - 3], [p[0] + 1, p[1]], [p[0] + 4, p[1] + 4]], 1.5); } ink(c, [[X(6), 46], [X(10), 43], [X(14), 47]], 3); }
    ink(c, [[44, 72], [50, 76], [56, 72]], 2.6); ink(c, [[50, 76], [50, 82]], 2); c.fillStyle = SEPIA; hatch(c, r, 40, 24, 20, 14, 16, 1.4, 8, 1.6);
  },
  (c, r) => { // bull
    for (const k of [-1, 1]) { const X = v => 50 + k * v; shape(c, r, [[X(14), 32], [X(30), 28], [X(38), 14], [X(36), 3], [X(48), 18], [X(42), 36], [X(18), 42]], C.cream, 3); shape(c, r, [[X(18), 42], [X(34), 44], [X(40), 52], [X(22), 53]], FUR, 2.6); }
    const P = [[50, 26], [68, 34], [70, 52], [62, 74], [63, 88], [50, 95], [37, 88], [38, 74], [30, 52], [32, 34]]; shape(c, r, P, FUR, 3.4); inside(c, P, () => { wash(c, [[36, 78], [64, 78], [66, 96], [34, 96]], C.blush, .9, 2, 2, r); c.fillStyle = SEPIA; hatch(c, r, 36, 26, 28, 20, 34, 1.5, 9, 1.7); });
    for (const x of [39, 61]) ink(c, [[x - 5, 53], [x, 50], [x + 5, 54]], 3.4); for (const x of [44, 56]) ink(c, [[x - 2, 86], [x, 83.6], [x + 2, 86]], 3); 
  },
  (c, r) => { // twins, their heads together
    for (const [k, coat, hair, bob] of [[1, C.rose, [206, 160, 88], 0], [-1, C.teal, [92, 56, 40], 1]]) {
      c.save(); c.translate(50 + k * 21, 58); c.rotate(-k * .17); c.scale(.7, .7); c.translate(-50, -48); bust(c, r, { coat, hair, bob, w: 1.35 }); c.restore();
    }
    penStar(c, r, 50, 11, 12, INK); penStar(c, r, 50, 11, 8.4, rgb(C.gold));
  },
  (c, r) => { // crab
    for (const k of [-1, 1]) { const X = v => 50 + k * v; for (let i = 0; i < 4; i++) ink(c, [[X(22), 54 + i * 6], [X(38 - i * 3), 50 + i * 9], [X(44 - i * 6), 66 + i * 9]], 4.4, INK, 1, .3); ink(c, [[X(20), 44], [X(34), 38], [X(32), 26]], 7, INK, 1, .8); shape(c, r, [[X(30), 28], [X(20), 18], [X(24), 5], [X(31), 15], [X(40), 6], [X(44), 20]], C.rose, 3); ink(c, [[X(8), 38], [X(9), 30]], 3); }
    const P = [[50, 36], [70, 40], [78, 54], [66, 72], [50, 78], [34, 72], [22, 54], [30, 40]]; shape(c, r, P, C.rose, 3.4); inside(c, P, () => { wash(c, [[20, 60], [50, 66], [80, 60], [70, 80], [30, 80]], C.wine, .5, 2, 2, r); }); ink(c, [[36, 50], [42, 58], [50, 60], [58, 58], [64, 50]], 2.2); c.fillStyle = SEPIA; hatch(c, r, 36, 62, 28, 8, 14, .4, 6, 1.6);
  },
  (c, r) => { // lion
    for (let i = 0; i < 17; i++) { const a = i / 17 * 2 * PI + r.pm(.09), d = r.in(40, 48), q = .24; shape(c, r, [[50 + cos(a - q) * 26, 50 + sin(a - q) * 26], [50 + cos(a - .1) * 38, 50 + sin(a - .1) * 38], [50 + cos(a + .1) * d, 50 + sin(a + .1) * d], [50 + cos(a + q) * 26, 50 + sin(a + q) * 26]], i % 2 ? [190, 112, 58] : C.brass, 2); }
    shape(c, r, [[50, 24], [68, 28], [74, 46], [66, 64], [50, 76], [34, 64], [26, 46], [32, 28]], C.gold, 3); for (const k of [-1, 1]) { const X = v => 50 + k * v; ink(c, [[X(6), 40], [X(13), 36], [X(20), 42]], 3); ink(c, [[X(7), 42], [X(14), 45], [X(19), 43]], 1.8); ink(c, [[X(4), 34], [X(6), 48], [X(5), 56]], 2); ink(c, [[50, 62], [X(6), 67], [X(13), 63]], 2.6); for (const d of [0, 4]) ink(c, [[X(12), 58 + d], [X(24), 57 + d * 1.6]], 1.2); }
    shape(c, r, [[43, 54], [57, 54], [50, 62]], C.wine, 2.2);
  },
  (c, r) => { // maiden, with corn in her hair
    bust(c, r, { coat: C.leaf, hair: [156, 84, 48], w: 1 });
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) { const a = -PI / 2 + k * (.3 + i * .36), x = 50 + cos(a) * 31, y = 40 + sin(a) * 31; shape(c, r, [[x - cos(a) * 3, y - sin(a) * 3], [x + cos(a + .8) * 7, y + sin(a + .8) * 7], [x + cos(a + k * .35) * 15, y + sin(a + k * .35) * 15], [x + cos(a - .8) * 7, y + sin(a - .8) * 7]], C.gold, 1.9); }
    ink(c, [[76, 98], [80, 82], [88, 66]], 3.4, INK, .9, .7); ink(c, [[76, 98], [80, 82], [88, 66]], 1.6, rgb(C.gold), .9, .7);
    for (let i = 0; i < 5; i++) { const x = 83 + i * 1.7, y = 77 - i * 6.4, k = i % 2 ? 1 : -1; shape(c, r, [[x, y], [x + k * 7, y - 3], [x + k * 9, y - 11], [x + k * 2, y - 7]], C.gold, 1.8); }
  },
  (c, r) => { // scales
    tube(c, [[50, 12], [50.6, 50], [50, 90]], 5, C.brass); tube(c, [[10, 30], [30, 22], [50, 25], [70, 26], [90, 20]], 4.4, C.brass); shape(c, r, [[34, 95], [40, 88], [60, 88], [67, 95]], C.brass, 3); shape(c, r, ring(50, 11, 6, 6, 7, 0, r, .1), C.rose, 2.6);
    for (const [x, y] of [[12, 30], [88, 21]]) { ink(c, [[x, y], [x - 6, y + 20], [x - 12, y + 38]], 1.8); ink(c, [[x, y], [x + 6, y + 20], [x + 12, y + 38]], 1.8); shape(c, r, [[x - 16, y + 38], [x, y + 40], [x + 16, y + 38], [x + 9, y + 49], [x, y + 52], [x - 9, y + 49]], C.gold, 2.8); }
    shape(c, r, [[5, 65], [12, 60], [20, 65], [12, 69]], C.wine, 2); // a small heart's weight
  },
  (c, r) => { // scorpion
    const T = [[44, 62], [58, 74], [76, 74], [86, 58], [82, 38], [68, 26], [60, 30]]; for (let i = 0; i < T.length - 1; i++) { const a = T[i], b = T[i + 1], s = 11 - i * 1.1, x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; shape(c, r, ring(x, y, s, s * .84, 7, Math.atan2(b[1] - a[1], b[0] - a[0]), r, .08), i % 2 ? C.wine : [136, 58, 56], 2.6); }
    ink(c, [[62, 28], [54, 28], [50, 40]], 6, INK, 1, .05); for (let i = 0; i < 3; i++) { ink(c, [[30 + i * 7, 60], [28 + i * 9, 76], [20 + i * 12, 90]], 3.2, INK, 1, .3); ink(c, [[24 + i * 7, 46], [32 + i * 6, 34], [42 + i * 4, 30 + i * 5]], 2.8, INK, 1, .3); }
    shape(c, r, [[16, 50], [28, 42], [46, 52], [52, 66], [38, 70], [20, 62]], C.wine, 3); ink(c, [[28, 46], [26, 54], [30, 64]], 2); ink(c, [[37, 49], [35, 58], [40, 68]], 2);
    for (const [y, k] of [[36, -1], [66, 1]]) { ink(c, [[20, 54 + k * 4], [10, 54 + k * 12], [12, 54 + k * 24]], 5, INK, 1, .8); shape(c, r, [[12, 54 + k * 22], [3, 54 + k * 32], [9, 54 + k * 43], [13, 54 + k * 33], [22, 54 + k * 40], [21, 54 + k * 27]], [136, 58, 56], 2.6); }
  },
  (c, r) => { // bow
    const B = [[22, 8], [44, 14], [54, 34], [66, 46], [86, 56], [92, 78]]; tube(c, B, 6.4, C.bark); ink(c, [[22, 8], [32, 68], [92, 78]].map((p, i) => i === 1 ? [36, 64] : p), 1.8);
    tube(c, [[16, 84], [50, 50], [84, 16]], 3.6, C.brass); shape(c, r, [[92, 8], [88, 26], [82, 18], [74, 12]], C.slate, 2.8); for (let i = 0; i < 4; i++) { ink(c, [[14 + i * 5, 86 - i * 5], [8 + i * 5, 82 - i * 5], [5 + i * 5, 74 - i * 5]], 3.2, rgb(C.wine)); ink(c, [[14 + i * 5, 86 - i * 5], [18 + i * 5, 92 - i * 5], [26 + i * 5, 95 - i * 5]], 3.2, rgb(C.wine)); }
  },
  (c, r) => { // sea goat
    const T = [[46, 54], [66, 50], [78, 62], [76, 78], [86, 84], [96, 74], [94, 92], [78, 94], [62, 84], [44, 78]]; shape(c, r, T, C.teal, 3); inside(c, T, () => { for (let x = 48; x < 82; x += 8) for (let y = 54; y < 92; y += 7) ink(c, bow(x + (y % 2) * 4, y, 4, -1.1, 1.3, 4), 1.6); });
    const P = [[30, 34], [44, 42], [54, 54], [50, 76], [36, 74], [26, 60]]; shape(c, r, P, C.cream, 3); ink(c, [[30, 68], [18, 76], [22, 88]], 5.6, INK, 1, .7); ink(c, [[42, 74], [36, 86], [42, 94]], 5.6, INK, 1, .7);
    shape(c, r, [[30, 20], [40, 28], [38, 42], [26, 46], [8, 46], [8, 38], [18, 28]], C.cream, 3); for (const d of [0, 8]) ink(c, [[28 + d, 24], [38 + d, 6], [58 + d, 10], [62 + d, 24]], 5, INK, 1, .1); ink(c, [[14, 47], [12, 56], [18, 62]], 4, INK, 1, .1); ink(c, [[20, 35], [25, 34]], 3); shape(c, r, [[36, 28], [50, 28], [44, 36]], C.blush, 2);
  },
  (c, r) => { // the water jug
    c.save(); c.translate(50, 34); c.rotate(.75); c.translate(-50, -34); const P = [[38, 8], [62, 8], [58, 18], [74, 32], [70, 54], [58, 62], [42, 62], [30, 54], [26, 32], [42, 18]]; const Q = P.map(p => [p[0], 70 - p[1]]); shape(c, r, Q, [184, 108, 76], 3.2); inside(c, Q, () => { wash(c, [[54, 0], [80, 0], [80, 70], [60, 70]], C.wine, .5, 2, 2, r); }); for (const y of [28, 34]) ink(c, [[27, y + 4], [50, y + 6], [73, y + 4]], 2); ink(c, [[70, 46], [86, 40], [82, 20], [68, 18]], 4); c.restore();
    for (let i = 0; i < 5; i++) ink(c, [[28 - i, 58 + i * 2], [20 + i * 3, 70 + i], [28 + i * 6, 82 + i], [20 + i * 10, 95 - i % 2 * 5]], i % 2 ? 3.6 : 2.2, i % 2 ? rgb(C.teal) : INK, .8, .3);
  },
  (c, r) => DRAW.fish(c, r),
];
/** The sun, with a face, as old maps have it. A space 100 across, like the rest. */
function sunFace(c, r, half) {
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * 2 * PI + r.pm(.03), l = r.in(43, 49), at = (d, s) => [50 + cos(a) * d - sin(a) * s, 50 + sin(a) * d + cos(a) * s];
    if (i % 2) ink(c, [at(27, 0), at(33, 2.4), at(38, -2), at(l - 3, 1)], 2, '#6f4218', 1, .1);
    else shape(c, r, [at(25, -5), at(36, -2.6), at(l, 0), at(36, 2.6), at(25, 5)], i % 4 ? [214, 138, 70] : C.gold, 1.3);
  }
  const P = ring(50, 50, 27, 27, 12, .2, r, .02); shape(c, r, P, C.gold, 1.9);
  inside(c, P, () => { wash(c, [[58, 20], [82, 26], [82, 78], [50, 82], [64, 60], [66, 40]], [206, 132, 66], .55, 3, 2, r); wash(c, ring(37, 56, 6, 4, 7, 0, r, .3), C.rose, .5, 2, 1, r); wash(c, ring(63, 56, 6, 4, 7, 0, r, .3), C.rose, .6, 2, 1, r); c.fillStyle = 'rgba(92,48,20,.7)'; hatch(c, r, 60, 28, 16, 44, 34, 2.2, 7, .8, (x, y) => (x - 50) ** 2 + (y - 50) ** 2 < 660 && x + y * .2 > 72); });
  const L = '#3a1e10';
  for (const k of [-1, 1]) { const X = v => 50 + k * v; ink(c, [[X(4), 41], [X(10), 38], [X(17), 42]], 1.6, L); if (half) ink(c, [[X(5), 46], [X(10), 48.6], [X(15), 46]], 1.6, L, .6, .5); else { ink(c, [[X(5), 47], [X(10), 43.6], [X(16), 47]], 1.8, L); ink(c, [[X(6), 47.6], [X(10), 49.6], [X(15), 47.6]], .9, L); c.fillStyle = L; blob(c, ring(X(10) + .6, 46.8, 1.8, 2, 6, 0, r, .1)); c.fill(); } }
  ink(c, [[48, 42], [47.6, 50], [46, 56], [50, 57.6], [53, 56.4]], 1.3, L); ink(c, [[42, 63], [47, 61.6], [50, 62.8], [53, 61.6], [58, 62.6]], 1.6, L, .3, .3); ink(c, [[45, 65], [50, 67.6], [55, 64.6]], 1.4, rgb(C.wine)); ink(c, [[47, 71], [50, 72], [53, 71]], .9, L);
}
/** The moon in profile. She has one small fang. */
function moonFace(c, r) {
  const F = [[64, 5], [55, 15], [51, 26], [49.4, 36], [51, 42], [55, 48], [60, 54], [57, 57], [52.6, 57.4], [55.6, 61], [52, 64], [55, 67.6], [51.6, 71.6], [54.6, 77], [60, 84], [73, 91]], B = [[56, 95.6], [34, 91], [16, 76], [8, 54], [11, 32], [25, 14], [44, 5.4]], P = [...F, ...B];
  wash(c, P, C.cream, 1.4, 3, .7, r);
  inside(c, P, () => {
    blooms(c, r, 6, 6, 40, 86, [[214, 190, 138], [250, 242, 214], [196, 186, 156]], 14, .3); wash(c, [[4, 30], [20, 8], [24, 34], [22, 60], [40, 84], [60, 96], [30, 98], [4, 70]], [150, 140, 118], .5, 3, 2, r); wash(c, ring(43, 60, 7, 5, 7, 0, r, .3), C.rose, .45, 2, 1.4, r);
    c.fillStyle = 'rgba(58,40,24,.75)'; c.beginPath(); for (let i = 0; i < 40; i++) { const a = 1.5 + i * .078, d = 44.4, s = r.in(6, 17); pen(c, [[53 + cos(a) * d, 50 + sin(a) * d], [53 + cos(a + .09) * (d - s * .5), 50 + sin(a + .09) * (d - s * .5)], [53 + cos(a + .15) * (d - s), 50 + sin(a + .15) * (d - s)]], .9, i); } c.fill();
  });
  for (const [x, y, s] of [[24, 40, 4], [31, 68, 3.4], [40, 21, 3], [33, 30, 1.8]]) ink(c, bow(x, y, s, 2, 6.4, 8, .85), 1, SEPIA);
  ink(c, [...F], 1.9, INK, .3, .3); ink(c, [F[F.length - 1], ...B, F[0]], 2.3, INK, .3, .3);
  ink(c, [[38, 37], [43, 33.6], [49, 36]], 1.7); ink(c, [[37, 44], [42, 41.4], [48.6, 44]], 2); ink(c, [[38, 44.6], [43, 47], [48, 44.8]], 1.1); for (const x of [38.6, 41.4, 44.6]) ink(c, [[x, 46], [x - 1.6, 50]], .9); ink(c, [[53, 54], [51, 55.6], [52.4, 57]], 1.1); ink(c, [[52.6, 64], [47, 64.6], [44, 62.4]], 1.5, '#5e1f26', .9, .2);
  c.fillStyle = '#fffaf0'; poly(c, [[50.4, 63.4], [53, 63.4], [51.6, 68]]); c.fill(); ink(c, [[50.2, 63.6], [51.6, 68.2], [53.2, 63.6]], .7);
}
/** The sun coming up over the lake. */
function dawn(c, r) {
  const sky = [[6, 60], [10, 34], [26, 14], [50, 7], [74, 14], [90, 34], [94, 60]]; wash(c, [...sky, [50, 62]], C.blush, .8, 3, 2, r); wash(c, [[20, 60], [28, 40], [50, 30], [72, 40], [80, 60], [50, 62]], C.gold, .7, 3, 2, r);
  c.save(); c.beginPath(); c.rect(0, 0, 100, 60.5); c.clip(); c.translate(0, 10); sunFace(c, r, true); c.restore();
  const W = [[4, 60], [30, 60.6], [70, 60], [96, 60.4], [88, 78], [70, 90], [50, 94], [30, 90], [12, 78]]; wash(c, W, C.teal, 1.2, 3, 1.2, r); inside(c, W, () => { blooms(c, r, 4, 60, 92, 34, [[84, 130, 126], [30, 66, 72]], 10, .4); for (let i = 0; i < 9; i++) { const w = 26 - i * 2 + r.pm(5), y = 63.4 + i * 3.2, x = 50 + r.pm(5); ink(c, [[x - w * .6, y], [x, y + r.pm(1)], [x + w * .6, y]], 1.7, rgb(i % 3 ? C.gold : C.blush, .9), .2, .2); } });
  line(c, r, [3, 60.4], [97, 60.2], 1.7, INK, .8, .3); ink(c, [...sky], 1.7, INK, .4, .4); ink(c, [...W.slice(3), W[0]], 1.9, INK, .4, .4);
  for (const [x, h, d] of [[14, 30, -5], [19, 22, 2], [9, 18, -4], [84, 26, 5], [89, 17, 4]]) { ink(c, [[x, 86], [x + d * .3, 86 - h * .5], [x + d, 86 - h]], 1.7, INK, 1, .3); if (h > 21) ink(c, [[x + d * .7, 86 - h * .8], [x + d, 86 - h], [x + d * 1.3, 86 - h * 1.25]], 4.6, '#4a2c1a', .8, .8); }
}
// Small things for the moods. Those not here come from the shared drawings.
const LITTLE = {
  swords(c, r) { for (const k of [-1, 1]) { const X = v => 50 + k * v; shape(c, r, [[X(-42), 6], [X(-32), 9], [X(18), 66], [X(12), 71], [X(-40), 14]], C.slate, 3.2); ink(c, [[X(-34), 14], [X(-8), 42], [X(12), 66]], 1.6); tube(c, [[X(4), 76], [X(16), 68], [X(24), 58]], 5, C.brass); tube(c, [[X(17), 70], [X(26), 80], [X(35), 90]], 6, C.wine); } },
  heart(c, r) { const P = [[50, 28], [62, 12], [82, 12], [92, 30], [84, 54], [66, 76], [50, 92], [32, 76], [14, 54], [8, 30], [20, 12], [38, 13]]; shape(c, r, P, [176, 70, 72], 3.6); inside(c, P, () => { wash(c, [[60, 20], [96, 10], [96, 60], [50, 96], [64, 60]], C.wine, .6, 3, 2, r); }); ink(c, [[50, 28], [43, 40], [56, 50], [44, 62], [52, 72], [49, 88]], 4.6, INK, 1, .3); ink(c, [[20, 30], [24, 22], [32, 20]], 3.4, rgb(C.blush)); },
  wine(c, r) { c.save(); c.translate(50, 50); c.rotate(-1.18); c.translate(-50, -56); shape(c, r, [[30, 12], [70, 12], [71, 34], [62, 50], [50, 55], [38, 50], [29, 34]], [206, 214, 196], 3.2); wash(c, [[31, 14], [44, 12], [40, 48], [30, 36]], C.wine, 1, 2, 1, r); tube(c, [[50, 55], [50, 86]], 3, C.cream); shape(c, r, ring(50, 88, 17, 3.6, 8, 0, r, .06), C.cream, 2.8); c.restore(); wash(c, [[4, 80], [18, 70], [28, 78], [50, 80], [58, 90], [32, 95], [10, 92]], C.wine, 1.1, 3, 2, r); for (const [x, y] of [[66, 92], [74, 88], [8, 66]]) { c.fillStyle = rgb(C.wine); blob(c, ring(x, y, 2.6, 2, 6, 0, r, .3)); c.fill(); } },
  apple(c, r) { const P = [[50, 32], [66, 24], [84, 34], [86, 58], [72, 82], [50, 86], [28, 82], [14, 58], [16, 34], [34, 24]]; shape(c, r, P, C.brass, 3.6); inside(c, P, () => { wash(c, [[62, 20], [92, 30], [90, 80], [50, 92], [70, 60]], [160, 92, 44], .7, 3, 2, r); }); ink(c, [[50, 34], [50, 20], [58, 8]], 5); shape(c, r, [[54, 20], [68, 6], [86, 8], [74, 22]], C.leaf, 2.8); shape(c, r, [[14, 42], [27, 42], [32, 52], [27, 62], [12, 62]], C.cream, 2.6); ink(c, [[28, 32], [24, 36]], 3, rgb(C.cream)); },
  teapot(c, r) { ink(c, [[72, 44], [94, 40], [90, 66], [70, 72]], 7, INK, .9, .9); ink(c, [[72, 44], [93, 41], [89, 65], [70, 72]], 3, rgb(C.teal), .9, .9); shape(c, r, [[30, 60], [16, 52], [12, 34], [4, 32], [20, 28], [32, 44]], C.teal, 3.2); const P = [[36, 34], [62, 34], [78, 50], [76, 72], [62, 86], [36, 86], [24, 72], [24, 50]]; shape(c, r, P, C.teal, 3.6); inside(c, P, () => { wash(c, [[60, 30], [84, 40], [80, 90], [54, 90]], C.dusk, .7, 3, 2, r); }); shape(c, r, [[34, 34], [40, 24], [58, 24], [65, 34]], C.slate, 3); shape(c, r, ring(49, 19, 4, 4, 6, 0, r, .1), C.rose, 2.4); for (let i = 0; i < 5; i++) { const a = i * 1.257; c.fillStyle = rgb(C.blush); blob(c, ring(48 + cos(a) * 7, 60 + sin(a) * 7, 4.6, 4, 6, a, r, .1)); c.fill(); } ink(c, [[8, 24], [4, 16], [10, 8]], 2, 'rgba(90,80,64,.8)'); },
  peaks(c, r) { shape(c, r, [[2, 84], [20, 52], [34, 30], [44, 46], [58, 84]], C.slate, 3.2); shape(c, r, [[28, 86], [50, 44], [66, 14], [82, 48], [98, 86]], C.teal, 3.6); shape(c, r, [[54, 38], [66, 14], [76, 36], [70, 34], [66, 42], [60, 34]], C.cream, 2.4); c.fillStyle = SEPIA; hatch(c, r, 68, 40, 20, 42, 24, 1.1, 12, 2, (x, y) => y > 40 + (x - 70) * 2); ink(c, [[8, 92], [30, 88], [44, 94], [66, 89], [92, 93]], 2.6, rgb(C.wine), .8, .8); },
  match(c, r) { shape(c, r, [[62, 40], [48, 32], [50, 16], [66, 2], [68, 16], [80, 24], [76, 38]], [222, 122, 58], 3); wash(c, [[64, 38], [57, 30], [64, 14], [72, 28], [70, 37]], C.gold, 1.4, 2, .6, r); tube(c, [[18, 92], [40, 66], [60, 42]], 6, C.tan); ink(c, [[56, 46], [60, 41], [65, 36]], 11, '#3a1614', 1, 1); },
};
const MOOD_ART = { slowburn: 'candle', enemies: 'swords', gothic: 'raven', magic: 'moth', academia: 'book', ache: 'heart', wit: 'fox', messy: 'wine', tender: 'guineapig', myth: 'apple', mystery: 'key', dream: 'fish', family: 'teapot', epic: 'peaks', fangs: 'bat', heat: 'match' };
const OWN = {
  sun: sunFace, moon: moonFace, rising: dawn, ...LITTLE,
  seal: (c, r) => { // a paper seal for the numbers
    const P = Array.from({ length: 28 }, (_, i) => { const a = i / 28 * 2 * PI, d = (i % 2 ? 36 : 46) + r.pm(2); return [50 + cos(a) * d, 50 + sin(a) * d]; });
    c.fillStyle = 'rgba(60,40,20,.2)'; c.save(); c.translate(1.5, 4); poly(c, P); c.fill(); c.restore(); poly(c, P); c.fillStyle = rgb([226, 190, 112]); c.fill(); c.save(); poly(c, P); c.clip(); blooms(c, r, 0, 0, 100, 100, [C.gold, C.brass, C.cream], 14, .3); c.restore();
    c.fillStyle = INK; c.beginPath(); P.forEach((p, i) => pen(c, [p, P[(i + 1) % 28]], 2.6, i, .8, .8)); c.fill(); const Q = ring(50, 50, 30, 30, 10, r(), r, .02); wash(c, Q, C.cream, .9, 2, 1, r); ink(c, [...Q, Q[0]], 1.4, SEPIA);
  },
  star: (c, r) => { penStar(c, r, 50, 50, 46, INK); penStar(c, r, 50, 50, 37, rgb(C.gold), C.cream); },
};
/** One of the drawings above (or a shared one) as an element readers pass over. */
function pic(name, size, seed = 1, cls = '') {
  const e = h('span', { class: 'spot ' + cls, 'aria-hidden': 'true' });
  e.style.cssText = `width:${size}px;height:${size}px;background-image:url(${drain(picSlowly(name, size, seed))})`;
  return e;
}
const picSlowly = (name, size, seed = 1) => pictureSlowly('stars:' + name, size, size, (c, w, _, r) => { c.scale(w / 100, w / 100); (OWN[name] || DRAW[name])(c, r); grain(c, .7); }, seed);
/** The small drawings of this page, painted ahead one by one. */
export function* warm() {
  yield* picSlowly('moon', 88); if (!readable(store.get().chart)) return;
  for (const n of ['sun', 'moon', 'rising']) yield* picSlowly(n, 84); yield* picSlowly('fish', 62); for (let i = 1; i <= Math.min(MAX, store.get().chart.loved.length); i++) yield* picSlowly('seal', 46, i);
}
/** Its sheet, laid out once unseen. */
export const rehearsals = [() => { const was = draft; openForm(); if (!was) draft = null; }, () => openRec()];

/* ---------- papers of this screen ---------- */

const PLATE = (c, w, h, r) => { // the sheet the map is printed on, with the dent of the copper round it
  sheetOfPaper(c, r, 4, 3, w - 9, h - 11, { edges: 'worn' });
  frame(c, r, 10, 9, w - 21, h - 23, { gap: 4, w1: 1.3, w2: .5 }); grain(c, .8);
};
const PAGE = (c, w, h, r) => { sheetOfPaper(c, r, 4, 3, w - 9, h - 11, { edges: ['worn', 'cut', 'torn', 'cut'] }); grain(c, .8); };
/** A small cut label. Chosen ones are painted green and ticked. */
const chip = on => (c, w, h, r) => {
  const P = [[10, 4], [w * .5, 3.4 + r.pm(1)], [w - 10, 4], [w - 4, 10], [w - 3.6, h * .5], [w - 4, h - 13], [w - 10, h - 7], [w * .5, h - 6 + r.pm(1)], [10, h - 7], [4, h - 13], [3.6, h * .5], [4, 10]];
  const Q = P.flatMap((p, i) => { const q = P[(i + 1) % P.length]; return [p, [(p[0] + q[0]) / 2 + r.pm(.6), (p[1] + q[1]) / 2 + r.pm(.6)]]; });
  c.fillStyle = 'rgba(60,40,20,.14)'; for (const d of [1.4, 2.8]) { c.save(); c.translate(.7, d); poly(c, Q); c.fill(); c.restore(); }
  c.save(); poly(c, Q); c.clip(); c.fillStyle = on ? '#c3cf96' : '#f6edd3'; c.fillRect(0, 0, w, h);
  blooms(c, r, 0, 0, w, h, on ? [[150, 176, 104], [214, 218, 160], [128, 160, 98]] : [[238, 222, 184], [252, 246, 226], [222, 204, 160]], 12, on ? .34 : .24); c.restore();
  ink(c, [...Q, Q[0]], on ? 1.9 : 1, INK, .7, .7);
  if (on) { ink(c, [[w - 24, 7], [w - 19, 13], [w - 8, 1]], 6.4, '#f6edd3', .9, .8); ink(c, [[w - 24, 7], [w - 19, 13], [w - 8, 1]], 3, '#8a2c35', .6, .3); }
  grain(c, .7);
};

/* ---------- the reader's chart: drawing ---------- */

const MID = 180;
/** Where everything sits. The first house begins on the left, as on a real chart, and the Sun is always in Pisces. */
function layout(chart) {
  const b = `${basis(chart.loved)}/${chart.seed}`;
  // Always near the edge of a sign, so its marker never covers a symbol.
  const asc = Math.floor(rnd(b + '/asc') * 12) * 30 + Math.round(rnd(b + '/edge') * 8 - 4);
  const sun = 334 + rnd(b + '/s') * 22;
  const moon = (sun + 50 + rnd(b + '/m') * 260) % 360;
  const house = deg => Math.floor((((deg - asc) % 360 + 360) % 360) / 30);
  const taken = [house(sun), house(moon)];
  const books = chart.loved.slice(0, MAX).map((title, i) => {
    const free = HOUSES.map((_, n) => n).filter(n => !taken.includes(n));
    const n = free[Math.floor(rnd(`${b}/${norm(title)}`) * free.length)];
    taken.push(n);
    return { title, n, deg: asc + n * 30 + 11 + rnd(`${b}/${i}/d`) * 8, r: 82 + rnd(`${b}/${i}/r`) * 24 };
  });
  return { asc, sun, moon, books };
}
/** A ring drawn freehand: it wanders, swells and lifts here and there. */
function hoop(c, r, R, w, col = INK, wander = 1.2) {
  const s = r() * 200, d = R * 2 * PI; let a = r() * 6, end = a + 2 * PI + .04; c.fillStyle = col; c.beginPath();
  while (a < end) { const b = Math.min(end, a + r.in(60, 210) / R), P = []; for (let t = a; t < b; t += 3 / R) { const k = R + (rough(t, s) * wander); P.push([MID + cos(t) * k, MID + sin(t) * k]); } if (P.length > 2) pen(c, P, w * r.in(.75, 1.3), a * 9, .6, .5); a = b + (r() < .5 ? r.in(.6, 2.4) : -2) / R; }
  c.fill();
}
const rough = (t, s) => sin(t * 3 + s) * .5 + sin(t * 7 + s * 2) * .3 + sin(t * 17 + s * 3) * .16;

let atWork = null, here = () => true; // the wheel being painted, and whether she is on this page
let sheetsInUse = []; // canvases to let go of when the chart changes
const letGo = () => { if (atWork) atWork.stop(); atWork = null; sheetsInUse.forEach(e => { e.width = e.height = 0; }); sheetsInUse = []; };
function wheel(chart) {
  letGo();
  const L = chart ? layout(chart) : { asc: 318, books: [] };
  const [e, c] = canvas(360, 360), r = dice(chart ? hash(`${basis(chart.loved)}/${chart.seed}`) : 5);
  sheetsInUse.push(e);
  const box = h('div', { class: 'star-wheel' + (chart ? '' : ' blank') }), g = paintWheel(c, r, L, !!chart, chart ? Number(chart.seed) || 0 : 0);
  box.style.animation = here() ? '' : 'none'; if (here()) box.style.animationPlayState = 'paused'; // it fades in once it is drawn
  atWork = patient((function* () { yield* g; box.style.animationPlayState = ''; })(), here);
  const pts = L.books.map(k => polar(L.asc, k.deg, k.r));
  const stars = pts.map(([x, y], i) => {
    // The number stands by its star wherever the Sun, the Moon and the edge of the sky leave it room.
    const free = ([u, v]) => ![L.sun, L.moon].some(g => { const [a, b] = polar(L.asc, g, 100); return Math.hypot(a - x - u * 14, b - y - v * 12) < 26; }) && Math.hypot(x + u * 15 - MID, y + v * 13 - MID) < 114;
    const at = Math.max(0, [[1, -1], [-1, -1], [1, 1], [-1, 1]].findIndex(free));
    const s = h('span', { class: 'star-book' });
    s.style.cssText = `left:${(x - 20) / 3.6}%;top:${(y - 20) / 3.6}%;animation-delay:${.5 + i * .15}s;background-image:url(${picture(`stars:book${i}/${at}`, 40, 40, (c, w, _, r) => {
      penStar(c, r, 20, 20, 14.5, '#0f262c'); penStar(c, r, 20, 20, 12, PALE, [226, 150, 132]);
      c.translate(at % 2 ? 3 : 29, at > 1 ? 24 : 1); c.scale(.92, .92); strokes(c, DIGITS[i], 4.6, '#12292f'); strokes(c, DIGITS[i], 1.9, '#fbf3d6');
    }, i + 1)})`;
    return s;
  });
  for (const [k, v] of Object.entries({ role: 'img', 'aria-label': chart ? 'Your chart: a wheel of twelve houses with the Sun in Pisces, the Moon, and a star for each book you chose' : 'An empty chart wheel, waiting for your books' })) box.setAttribute(k, v);
  box.append(e, ...stars); return box;
}
const polar = (asc, deg, r) => { const t = (180 + deg - asc) * PI / 180; return [MID + r * cos(t), MID - r * sin(t)]; };
function* paintWheel(c, r, L, cast, turn) {
  const at = (deg, d) => polar(L.asc, deg, d), arcTo = (a, b, d, n = 8) => Array.from({ length: n + 1 }, (_, i) => at(a + (b - a) * i / n, d));
  const small = (x, y, size, fn, turn = 0) => { c.save(); c.translate(x, y); c.rotate(turn); c.scale(size / 100, size / 100); c.translate(-50, -50); fn(c, r); c.restore(); };
  const SKY = 125, OUT = 172;
  // The corners: a different company each time the stars are asked again.
  const [a, b, d, e] = [['moth', 'key', 'fox', 'guineapig'], ['bat', 'moth', 'candle', 'raven'], ['key', 'bat', 'guineapig', 'fox'], ['moth', 'bat', 'raven', 'lily']][turn % 4];
  small(27, 27, 45, DRAW[a], -.3); small(334, 27, 42, DRAW[b], .12); small(28, 333, 46, DRAW[d]); yield; small(331, 335, 44, DRAW[e]); yield;
  for (const [x, y, k] of [[56, 13, 1], [303, 13, -1], [60, 350, 1], [300, 350, -1]]) { penStar(c, r, x, y, 4.5, SEPIA); penStar(c, r, x + k * 13, y + r.pm(4), 2.6, SEPIA); }
  // The band of signs, tinted by hand and not always up to the line.
  const tints = [[214, 150, 84], C.leaf, [226, 206, 156], C.teal];
  poly(c, ring(MID, MID, OUT, OUT, 90, 0, r, .002)); c.fillStyle = 'rgba(247,238,212,.75)'; c.fill();
  for (let i = 0; i < 12; i++) {
    const hers = i === 11, S = [...arcTo(i * 30 + .8, i * 30 + 29.2, SKY + 1), ...arcTo(i * 30 + .8, i * 30 + 29.2, 163).reverse()];
    wash(c, S, hers ? [222, 128, 122] : tints[i % 4], hers ? .66 : .22, 3, 1.5, r);
    c.save(); poly(c, S); c.clip(); for (let k = 0; k < 4; k++) { const [x, y] = at(i * 30 + r() * 30, r.in(SKY, 164)); wash(c, ring(x, y, r.in(9, 22), r.in(6, 13), 7, r() * 3, r, .4), hers ? C.blush : k % 2 ? C.cream : tints[i % 4], .16, 2, 2, r); } c.restore(); yield;
  }
  // The sky inside.
  const sky = ring(MID, MID, SKY, SKY, 80, 0, r, .004); poly(c, sky); c.fillStyle = '#1b3f47'; c.fill();
  c.save(); poly(c, sky); c.clip();
  blooms(c, r, 50, 50, 260, 260, [[40, 88, 88], [16, 42, 52], [56, 98, 90], [24, 58, 68], [74, 92, 96]], 46, .26); yield;
  if (cast) { const [x, y] = at(L.moon, 104); for (const k of [46, 32]) wash(c, ring(x, y, k, k * .9, 9, 0, r, .16), [150, 176, 158], .2, 2, 3, r); const [u, v] = at(L.sun, 98); for (const k of [34, 27]) wash(c, ring(u, v, k, k * .92, 9, 0, r, .16), [178, 122, 104], .16, 2, 3, r); }
  c.fillStyle = 'rgba(8,24,30,.62)'; c.beginPath(); for (let i = 0; i < 260; i++) { const a = i / 260 * 2 * PI + r.pm(.02), d = r.in(5, 17); pen(c, [[MID + cos(a) * 126, MID + sin(a) * 126], [MID + cos(a + .03) * (126 - d * .5), MID + sin(a + .03) * (126 - d * .5)], [MID + cos(a + .045) * (126 - d), MID + sin(a + .045) * (126 - d)]], .75, i); } c.fill();
  yield; // a river of dots, and the scattered stars
  c.fillStyle = 'rgba(238,226,184,.55)'; const lean = r() * 3; for (let i = 0; i < 330; i++) { const u = r.in(-126, 126), v = r.pm(24) + sin(u * .03 + lean) * 26, z = r.in(.25, .75); c.beginPath(); c.ellipse(MID + u * cos(lean) - v * sin(lean), MID + u * sin(lean) + v * cos(lean), z, z * r.in(.7, 1.2), 0, 0, 7); c.fill(); }
  for (let i = 0; i < 38; i++) { const [x, y] = at(r() * 360, r.in(50, 120)); penStar(c, r, x, y, r.in(1.6, 4.4), `rgba(240,228,188,${r.in(.4, .85)})`); }
  c.restore();
  yield; // houses, numbered in the old way
  const pale = 'rgba(234,223,182,.55)';
  const busy = cast ? [L.sun, L.moon, ...L.books.map(b => b.deg)] : [];
  for (let i = 0; i < 12; i++) {
    line(c, r, at(L.asc + i * 30, 46), at(L.asc + i * 30, SKY), i % 3 ? .75 : 1.35, i % 3 ? pale : 'rgba(234,223,182,.8)', .8);
  }
  yield; // in a house nobody is using, a constellation that is on no other map.
  const gap = d => Math.min(...busy.map(b => { const k = Math.abs(((b - d) % 360 + 540) % 360 - 180); return k; }), 180), spare = [...Array(12).keys()].map(i => L.asc + i * 30 + 15).sort((a, b) => gap(b) - gap(a))[0];
  { const [x, y] = at(spare, 96); cavy(c, r, x, y); }
  hoop(c, r, 47, 1, pale); 
  if (cast) {
    const all = [at(L.sun, 98), ...L.books.map(k => at(k.deg, k.r)), at(L.moon, 104)];
    all.forEach((p, i) => all.slice(i + 1).forEach((q, j) => { if (j) line(c, r, p, q, .6, 'rgba(234,223,182,.42)', .7, .8); else { line(c, r, p, q, 2.6, 'rgba(12,32,38,.6)', .5, .5); line(c, r, p, q, 1.25, '#d9b469', .7, .4); } }));
  }
  for (let i = 0; i < 12; i++) { const [x, y] = at(L.asc + i * 30 + 15, 57.5); wash(c, ring(x, y, i === 7 ? 11 : 8.6, 6, 8, 0, r, .1), [22, 54, 62], .8, 2, .8, r); numeral(c, i + 1, x, y, '#f0e6c2'); }
  yield; // in the middle, her two fish
  const M = ring(MID, MID, 43, 43, 30, 0, r, .008); c.fillStyle = 'rgba(8,24,30,.4)'; c.save(); c.translate(1, 2); blob(c, M); c.fill(); c.restore();
  blob(c, M); c.fillStyle = '#efe3c0'; c.fill(); inside(c, M, () => { blooms(c, r, 137, 137, 86, 86, [[150, 186, 172], [222, 204, 158], [176, 200, 180]], 16, .3); for (let i = 0; i < 9; i++) { const y = 146 + i * 8.6 + r.pm(2), x = MID + r.pm(24); ink(c, [[x - 11, y], [x - 4, y - 1.6], [x + 3, y + .8], [x + 11, y - .4]], .6, 'rgba(40,84,84,.7)'); } });
  small(MID, MID, 74, DRAW.fish, -.12); hoop(c, r, 43, 1.7, INK, .7); hoop(c, r, 39.8, .55, SEPIA, .7);
  for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * PI; ink(c, [[MID + cos(a) * 40, MID + sin(a) * 40], [MID + cos(a) * 42.6, MID + sin(a) * 42.6]], .7); }
  yield; // rings and degrees
  hoop(c, r, SKY, 2, INK, .8); hoop(c, r, SKY + 2.8, .55, SEPIA, .8); hoop(c, r, 163, .9, INK, .8); hoop(c, r, 167.4, .5, INK, .6); hoop(c, r, OUT, 2.1, INK, .8);
  c.fillStyle = 'rgba(27,18,12,.88)'; for (let i = 0; i < 72; i += 2) { const j = r.pm(.35), P = [...arcTo(i * 5 + j, i * 5 + 5 + r.pm(.35), 167.6, 2), ...arcTo(i * 5 + j, i * 5 + 5, 171.4 + r.pm(.3), 2).reverse()]; poly(c, P); c.fill(); }
  c.beginPath(); for (let i = 0; i < 360; i++) { const d = i % 10 === 0 ? 4.2 : i % 5 === 0 ? 3.2 : 2, a = i + r.pm(.13); pen(c, [at(a, 163.2), at(a, 163.2 + d)], i % 5 ? .5 : .95, i, 1, .7); } c.fill(); yield;
  for (let i = 0; i < 12; i++) {
    line(c, r, at(i * 30, SKY + 1), at(i * 30, 163), 1.5, INK, .5, .2);
    const hers = i === 11, mid = i * 30 + 15, [x, y] = at(mid - 5.6, 145), [u, v] = at(mid + 8.6, 145), g = hers ? .86 : .68;
    small(x, y, hers ? 37 : 31.5, FIGURES[i], hers ? -.35 : (x - MID) / 144 * .3);
    c.save(); c.translate(u, v); c.rotate(r.pm(.08)); c.scale(g, g); c.translate(-12, -12); if (hers) strokes(c, SIGNS[i], 5, '#f6e6cc'); strokes(c, SIGNS[i], hers ? 3 : 2.3, hers ? '#7c1f2b' : INK); c.restore(); yield;
  }
  if (cast) {
    for (const [deg, fn] of [[L.sun, sunFace], [L.moon, moonFace]]) { const [x, y] = at(deg, fn === sunFace ? 98 : 104); if (fn === moonFace) { wash(c, ring(x + 1, y, 20, 20, 9, 0, r, .04), [18, 44, 52], 1, 2, .8, r); } small(x, y, fn === sunFace ? 45 : 37, fn); yield; }
    const [x, y] = at(L.asc, SKY), D = ring(x, y, 14.5, 14.5, 14, 0, r, .02); wash(c, D, C.cream, 1.4, 2, .4, r); inside(c, D, () => small(x, y + .6, 28, dawn)); ink(c, [...D, D[0]], 1.5, INK, .8, .8);
  }
  grain(c, .8);
}
/** I to XII in pen strokes, centred on x, y. */
function numeral(c, n, x, y, col) {
  const s = roman(n), W = { I: 2.6, V: 6, X: 6 }; let u = x - [...s].reduce((t, k) => t + W[k], 0) / 2;
  for (const k of s) { const m = u + W[k] / 2; if (k === 'I') ink(c, [[m, y - 3.6], [m + .1, y + 3.6]], 1.1, col, .9, .9); else { ink(c, [[m - 2.3, y - 3.6], [m + (k === 'V' ? 0 : 2.3), y + 3.6]], 1.25, col, .9, .9); ink(c, [[m + 2.3, y - 3.6], [m - (k === 'V' ? 0 : 2.3), y + 3.6]], .7, col, .9, .9); } u += W[k]; }
}
/** A guinea pig among the stars. */
function cavy(c, r, x, y) {
  const P = [[-19, 5], [-18, -5], [-8, -11], [4, -10.4], [9, -14], [13, -9], [19, -3], [20, 3], [13, 7], [-4, 8]].map(p => [p[0] * 1.3, p[1] * 1.3]), col = 'rgba(240,228,188,.85)'; c.save(); c.translate(x, y); x = y = 0;
  ink(c, [...P, P[0]], 1.05, col, .8, .8); ink(c, [[12, -14], [8, -7], [13, -6], [16, -11]], .8, col); for (const d of [-13, -9, 11, 16]) ink(c, [[d, 10], [d + 2, 13.4], [d + 4, 13]], .9, col); for (const [u, v] of [[-14, -5], [-3, -13]]) ink(c, [[u, v], [u + 4, v + 8], [u + 1, v + 19]], .6, 'rgba(240,228,188,.5)');
  for (const i of [0, 2, 4, 6, 7, 9]) penStar(c, r, P[i][0], P[i][1], i % 4 ? 3.4 : 4.6, '#f3e8c4'); penStar(c, r, 18, -4, 2.6, '#f3e8c4'); c.restore();
}

/* ---------- the reader's chart: asking ---------- */

let draft = null; // kept while the app is open, so closing the sheet loses nothing
function openForm() {
  const now = store.get().chart;
  if (!draft) draft = readable(now) ? { loved: [...now.loved], authors: authorsIn(now), moods: Array.isArray(now.moods) ? [...now.moods] : [], text: '' } : { loved: [], authors: [], moods: [], text: '' };
  const d = draft;
  const has = t => d.loved.some(x => norm(x) === norm(t));
  const finished = [];
  store.get().books.filter(b => b.status === 'finished' && b.title)
    .sort((a, b) => (b.rating || 0) - (a.rating || 0) || String(b.finishedOn || '').localeCompare(String(a.finishedOn || '')))
    .forEach(b => { if (!finished.some(t => norm(t) === norm(b.title))) finished.push(b.title); });
  finished.splice(12);

  const input = h('input', { type: 'text', value: d.text, maxlength: 120, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', placeholder: 'A book you loved', oninput: () => { d.text = input.value; } });
  const chosen = h('ul', { class: 'star-chosen', 'aria-label': 'Chosen books' });
  const shelf = h('div', { class: 'star-chips' });
  const count = h('p', { class: 'dim star-count', role: 'status' });
  const take = i => { d.loved.splice(i, 1); d.authors.splice(i, 1); };
  const add = (title, author) => {
    title = title.trim().replace(/\s+/g, ' ');
    if (!title || has(title)) return true;
    if (d.loved.length >= MAX) { toast('Five is the most. Take one out first.'); return false; }
    d.loved.push(title);
    d.authors.push(author || authorOnShelf(title));
    return true;
  };
  const addTyped = () => { if (!add(input.value)) return false; input.value = d.text = ''; paint(); return true; };
  const mark = (b, on) => { b.setAttribute('aria-pressed', String(on)); dress(b, chip(on), { key: 'stars:chip' + (on ? '-on' : ''), seed: 1 + b.textContent.length % 3 }); };
  function paint() {
    chosen.replaceChildren(...d.loved.map((t, i) => dress(h('li', {}, pic('star', 22, i + 1), h('span', {}, t),
      h('button', { type: 'button', class: 'x', 'aria-label': `Take out ${t}`, onclick: () => { take(i); paint(); input.focus({ preventScroll: true }); } }, '×')), 'under', { seed: 1 + i % 3 })));
    [...shelf.children].forEach(b => mark(b, has(b.textContent)));
    count.textContent = d.loved.length ? `${d.loved.length} of ${MAX} chosen` : 'You can pick up to five.';
  }
  shelf.append(...finished.map(t => h('button', { type: 'button', class: 'star-chip', onclick: () => {
    if (has(t)) take(d.loved.findIndex(x => norm(x) === norm(t))); else add(t);
    paint();
  } }, t)));
  const moods = h('div', { class: 'star-chips', role: 'group', 'aria-label': 'Moods you love' }, MOODS.map(m => {
    const b = h('button', { type: 'button', class: 'star-chip star-mood', onclick: () => {
      const on = d.moods.includes(m.id);
      d.moods = on ? d.moods.filter(x => x !== m.id) : [...d.moods, m.id];
      mark(b, !on);
    } }, MOOD_ART[m.id] ? pic(MOOD_ART[m.id], 30) : null, m.label);
    mark(b, d.moods.includes(m.id));
    return b;
  }));
  const known = offers(input, b => {
    if (add(b.title, b.author)) input.value = d.text = '';
    paint();
  });
  let open = true, busy = false;
  const draw = async () => {
    if (busy || !addTyped()) return;
    if (!d.loved.length) { toast('Pick at least one book first.'); input.focus(); return; }
    busy = true;
    const now = store.get().chart, loved = [...d.loved], authors = [...d.authors], moods = [...d.moods];
    // The same books keep what was found in them, so the same answers give the same sky.
    const same = readable(now) && basis(now.loved) === basis(loved) && loved.every((t, i) => authorsIn(now)[now.loved.findIndex(x => norm(x) === norm(t))] === authors[i]);
    const kept = (same && foundIn(now)) || {};
    const before = Object.keys(kept).length ? kept : null;
    const calm = before ? 0 : setTimeout(() => { // only when it takes a moment
      waiting.style.minHeight = Math.min(form.offsetHeight, innerHeight * .5) + 'px';
      form.hidden = true;
      form.parentNode.scrollTop = 0;
      waiting.hidden = false;
      waiting.append(h('p', { class: 'star-says' }, 'Looking at your books.'), h('p', { class: 'dim' }, 'One moment.'));
      waiting.focus({ preventScroll: true });
    }, 250);
    const found = before || await readMoods(loved, authors);
    clearTimeout(calm);
    if (!open) return; // she closed the sheet: her choices are kept, nothing is drawn
    form.hidden = false; waiting.hidden = true; waiting.replaceChildren(waiting.firstChild);
    busy = false;
    if (!store.set('chart', castChart({ loved, authors, moods, found }))) { toast("That didn't save, but your books are still here. Try again in a moment."); return; }
    draft = null;
    s.close();
    const el = document.querySelector('.star-result');
    if (el) { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'start' }); }
  };
  paint();
  const waiting = h('div', { class: 'star-waiting', role: 'status', tabindex: '-1', hidden: true },
    h('div', { class: 'star-three' }, [34, 52, 34].map((size, i) => { const e = pic('star', size, i + 1); e.style.animationDelay = i * .3 + 's'; return e; })));
  const form = h('div', { class: 'star-form' },
    count, chosen,
    h('form', { class: 'star-add', onsubmit: e => { e.preventDefault(); addTyped(); } }, h('label', {}, 'Add a book', input), h('button', { class: 'btn soft' }, 'Add'), known),
    finished.length ? [h('h3', {}, 'From your finished books'), shelf] : null,
    h('h3', {}, 'What you like in a book'), h('p', { class: 'dim star-small' }, 'Tap as many as you like, or none.'), moods,
    h('button', { type: 'button', class: 'btn star-wide', onclick: draw }, 'Draw my chart'));
  const s = sheet({ title: 'Books you have loved', body: [form, waiting], onClose: () => { open = false; } });
}

function chartSection(box, chart, again) {
  if (!readable(chart)) {
    box.replaceChildren(dress(h('div', { class: 'star-plate on-paper' }, h('h2', {}, "Your reader's chart"),
      h('p', { class: 'dim' }, curly("Pick a few books you love and see what the stars say about you.")),
      wheel(null)), PLATE, { key: 'stars:plate' }), h('button', { class: 'btn star-wide', onclick: openForm }, 'Draw my chart'));
    return;
  }
  const L = layout(chart), saw = noticed(chart);
  const part = (name, label, item) => h('article', { class: 'star-part' }, h('header', {}, pic(name, 84), h('h3', {}, h('span', {}, label + ' in '), item.name)), h('p', {}, curly(item.text)));
  const wrong = h('button', { class: 'btn soft', onclick: async () => {
    if (wrong.getAttribute('aria-disabled')) return;
    const c = store.get().chart;
    let found = foundIn(c);
    const authors = authorsIn(c);
    if (!found) { // a chart from before the stars read her books
      wrong.setAttribute('aria-disabled', 'true');
      wrong.textContent = 'Looking again';
      found = await readMoods(c.loved, authors);
      if (store.get().chart !== c) return;
    }
    const seed = (Number(c.seed) || 0) + 1;
    redrawn = true;
    const ok = store.set('chart', castChart({ loved: c.loved, authors, moods: Array.isArray(c.moods) ? c.moods : [], found }, seed, c.picks));
    redrawn = false;
    wrong.removeAttribute('aria-disabled');
    wrong.textContent = 'The stars were wrong';
    toast(ok ? APOLOGIES[(seed - 1) % APOLOGIES.length] : "That didn't save. You still have the old one.");
  } }, 'The stars were wrong');
  box.replaceChildren(
    dress(h('div', { class: 'star-result star-plate on-paper', tabindex: '-1' }, h('h2', {}, "Your reader's chart"), wheel(chart), saw ? h('p', { class: 'star-noticed' }, curly(saw)) : null), PLATE, { key: 'stars:plate' }),
    dress(h('div', { class: 'star-page on-paper' },
      part('sun', 'Sun', find(SUNS, chart.picks.sun)), h('hr'),
      part('moon', 'Moon', find(MOONS, chart.picks.moon)), h('hr'),
      part('rising', 'Rising', find(RISINGS, chart.picks.rising))), PAGE, { key: 'stars:page', seed: 1 }),
    dress(h('div', { class: 'star-page on-paper' },
      h('h3', { class: 'star-sub' }, 'Where your books landed'),
      h('ol', { class: 'star-houses' }, L.books.map((k, i) => dress(h('li', {}, h('b', { 'aria-hidden': 'true' }, pic('seal', 46, i + 1), h('i', {}, String(i + 1))),
        h('div', {}, h('cite', {}, k.title), h('small', {}, 'House of ' + HOUSES[k.n].name), h('span', {}, curly(HOUSES[k.n].text)))), 'under', { seed: 1 + i % 3 }))),
      h('p', { class: 'star-pisces' }, pic('fish', 62), h('span', {}, curly(PISCES[Math.floor(rnd(`${basis(chart.loved)}/${chart.seed}/p`) * PISCES.length)])))), PAGE, { key: 'stars:page', seed: 2 }),
    h('div', { class: 'row star-actions' }, wrong, h('button', { class: 'btn soft', onclick: () => { draft = null; openForm(); } }, 'Use other books')));
  if (again) { wrong.focus({ preventScroll: true }); box.firstChild.scrollIntoView({ block: 'start' }); }
}
let redrawn = false;

/* ---------- the daily card ---------- */

/** Steps through the whole deck before repeating. 11 shares no factor with the deck of 40, so every card gets its day. */
function cardFor(date, redraws) {
  const [y, m, d] = date.split('-').map(Number);
  const day = Math.round(Date.UTC(y, m - 1, d) / 864e5);
  let step = 11;
  while (gcd(step, CARDS.length) > 1) step++;
  return CARDS[(day * step + redraws * 17) % CARDS.length];
}
const gcd = (a, b) => b ? gcd(b, a % b) : a;
function roman(n) {
  let s = '';
  for (const [v, r] of [[50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; }
  return s;
}
// The painted deck. If it can't be had, a plain card stands in.
let paintCard = null; // resting now and then
const painted = import('./cardart.js').then(m => { if (typeof m.paintCardSlowly === 'function') paintCard = m.paintCardSlowly; }).catch(() => {});
/** A face of the card, painted if possible. null is the back. */
function* cardSide(card) {
  if (paintCard) try {
    const e = h('canvas', { 'aria-hidden': 'true' }), q = Math.min(3, Math.max(2, devicePixelRatio || 1));
    e.width = 220 * q; e.height = 340 * q;
    yield* paintCard(e, card);
    return e;
  } catch (e) { console.error(e); }
  return plainCard(card);
}
/** A plain card, for a phone with no memory left to paint one: paper, a small drawing and its name. */
function plainCard(card) {
  return card ? dress(h('span', { class: 'star-plain on-paper' }, pic('book', 96)), 'panel', { seed: 2 })
    : dress(h('span', { class: 'star-plain on-night' }, pic('moon', 96)), 'night', { seed: 2 });
}
let backArt = null; // the same for every card, so it is painted once
function cardSection(box) {
  let date, up, timer = 0;
  const saved = () => { const c = store.get().card; return c && c.date === today() && CARDS.some(x => x.id === c.cardId) ? c : null; };
  let shown = null; // what is on the table, even if saving failed
  let turnedAt = -1e4; // a double tap turns it once
  // While she is on another page the painting waits for calm, or until she is on her way here.
  let late = [];
  const soon = g => { if (here()) drain(g); else late.push(patient(g, here)); };
  const back = h('span', { class: 'star-face back' }), face = h('span', { class: 'star-face front' }), name = h('span', { class: 'star-name' });
  const button = h('button', { class: 'star-card', onclick: () => {
    if (date !== today()) { start(); return; }
    if (performance.now() - turnedAt < 600) return;
    turnedAt = performance.now();
    if (!shown) { shown = { date, cardId: cardFor(date, 0).id, redraws: 0 }; keep(); }
    up = !up; paint();
  } }, h('span', { class: 'star-flip' }, back, face));
  const free = el => el.querySelectorAll('canvas').forEach(e => { e.width = e.height = 0; });
  let faceUp = ''; // which card is painted on the front
  // The card she may turn next is painted while she looks at the back, so it turns without a wait.
  let ahead = null, wait = 0, early = null; // early: the painting of it, as { id, job }
  const nextCard = () => !shown ? cardFor(date, 0) : !shown.redraws && up ? cardFor(date, 1) : null;
  const drop = () => { clearTimeout(wait); if (ahead && ahead.art.matches('canvas')) ahead.art.width = ahead.art.height = 0; ahead = null; };
  function paintAhead() {
    clearTimeout(wait);
    const next = nextCard();
    if (!next || !paintCard || (ahead && ahead.id === next.id) || (early && early.id === next.id)) return;
    wait = setTimeout(() => { if (next.id === faceUp || early) return; early = { id: next.id }; early.job = patient((function* () { const art = yield* cardSide(next); early = null; drop(); ahead = { id: next.id, art }; })(), () => false); }, up ? 1500 : 500);
  }
  const artOf = card => { if (early && early.id === card.id) early.job.finish(); if (!ahead || ahead.id !== card.id) { drop(); return drain(cardSide(card)); } const { art } = ahead; ahead = null; return art; };
  painted.then(() => soon((function* () { if (paintCard) backArt = backArt || (yield* cardSide(null)); back.replaceChildren(backArt || plainCard(null)); if (faceUp && face.firstChild && !face.querySelector('canvas')) { faceUp = ''; paint(); } paintAhead(); })()));
  const reading = h('div', { class: 'star-reading', 'aria-live': 'polite' });
  const again = h('button', { class: 'btn soft', onclick: () => {
    if (date !== today()) { start(); return; }
    if (!shown || shown.redraws) return;
    shown = { date, cardId: cardFor(date, 1).id, redraws: 1 };
    keep();
    up = false; pose(); reading.replaceChildren(); after.replaceChildren();
    button.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start' });
    timer = setTimeout(() => { up = true; paint(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
  } }, 'Draw one more');
  const after = h('div', { class: 'star-after' });
  let still = 0; const pose = () => {
    const turning = button.classList.contains('up') !== up; button.className = 'star-card' + (up ? ' up' : '') + (turning ? ' turning' : '');
    if (turning) { clearTimeout(still); still = setTimeout(() => button.classList.remove('turning'), 800); }
  };
  const keep = () => { if (!store.set('card', shown)) toast("This card didn't save."); };
  function paint() {
    clearTimeout(timer);
    const card = shown && CARDS.find(x => x.id === shown.cardId);
    if (up && card) {
      name.textContent = card.name;
      if (faceUp !== card.id) { faceUp = card.id; soon((function* () { yield; if (faceUp !== card.id) return; const art = here() || !paintCard ? artOf(card) : yield* cardSide(card); if (faceUp !== card.id) return; free(face); face.replaceChildren(art, art.matches('canvas') ? '' : name); })()); }
      reading.replaceChildren(h('p', { class: 'star-says' }, curly(card.text)), dress(h('p', { class: 'star-prompt on-paper' }, h('small', {}, 'For your reading'), curly(card.prompt)), 'slip'));
      after.replaceChildren(shown.redraws ? h('p', { class: 'dim star-small' }, 'You get a new one tomorrow.') : again);
    } else {
      reading.replaceChildren(h('p', { class: 'dim' }, shown ? 'Tap to see it again.' : 'One card a day. Tap to turn it over.'));
      after.replaceChildren();
    }
    pose();
    button.setAttribute('aria-label', up && card ? `${card.name}. Turn it face down` : "Today's card, face down. Turn it over");
    paintAhead();
  }
  function start() { clearTimeout(timer); date = today(); shown = saved(); up = !!shown; paint(); }
  box.replaceChildren(h('h2', {}, "Today's card"), button, reading, after);
  start();
  return { check: () => { if (date !== today()) start(); }, hurry: () => late.splice(0).forEach(j => j.finish()) };
}

/* ---------- the tab ---------- */

export function mount(el, { shown, change }) {
  here = shown;
  const cardBox = h('section', { class: 'star-day' }), chartBox = h('section', { class: 'star-chart' });
  el.append(h('header', { class: 'star-head' }, pic('moon', 88, 1, 'star-moonlet'), h('h1', {}, 'The stars'), h('p', { class: 'dim' }, 'Your horoscope, but with books.')),
    cardBox, chartBox,
    h('section', { class: 'star-next' }, h('h2', {}, 'What next?'), h('p', { class: 'dim' }, curly("Not sure what to read? I can help.")),
      h('button', { class: 'btn star-wide', onclick: () => openRec() }, 'What should I read next?')));
  const card = cardSection(cardBox);
  let chart = store.get().chart;
  chartSection(chartBox, chart, false);
  store.subscribe(() => change(() => { const s = store.get(); if (s.chart !== chart) { chart = s.chart; chartSection(chartBox, chart, redrawn); } }));
  // The back of the book cards, should she ask for one: the same picture as deckBack in js/recs.js, only slowly.
  setTimeout(() => painted.then(() => patient((function* () {
    if (paintCard) yield* pictureSlowly('recs:deck', 232, 358, function* (c, w, hh) { const e = document.createElement('canvas'); e.width = c.canvas.width; e.height = c.canvas.height; yield* paintCard(e, null); yield; c.drawImage(e, 0, 0, w, hh); e.width = e.height = 0; });
    yield; deckBack();
  })(), () => false)), 2600);
  const wake = () => { if (!document.hidden) change(card.check); }; // a Home Screen app can stay open past midnight
  document.addEventListener('visibilitychange', wake);
  return { hurry() { card.hurry(); if (atWork) atWork.finish(); }, come: card.check };
}

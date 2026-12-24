import { store } from './store.js';
import { h, sheet, toast, today, hash } from './ui.js';
import { openRec } from './recs.js';
import { offers } from './books.js';
import { moodsOf } from './known.js';
import { MOODS, SUNS, MOONS, RISINGS, PISCES, HOUSES, APOLOGIES } from '../data/chart.js';
import { CARDS, MOTIFS } from '../data/cards.js';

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
  slowburn: ['slow burns', 'couples who take 400 pages to kiss'], enemies: ['enemies who become lovers', 'people who claim to hate each other'],
  gothic: ['gothic houses', 'houses nobody should live in'], magic: ['dark magic', 'magic that goes wrong'],
  academia: ['dark academia', 'students with a body to hide'], ache: ['books that make you cry', 'sad endings'],
  wit: ['funny women', 'good jokes at bad moments'], messy: ['messy women', 'women making bad decisions'],
  tender: ['people being kind to each other', 'soft men'], myth: ['myths and fairy tales', 'Greek gods and similar problems'],
  mystery: ['secrets', 'people hiding things'], dream: ['strange books', 'books that are hard to explain'],
  family: ['found families', 'friends who become family'], epic: ['very long series', 'books with maps in them'],
  fangs: ['vampires', 'men who are several hundred years old'], heat: ['spice', 'spicy chapters'],
};
const OPENINGS = ['The stars noticed ', 'Your books have a lot of ', 'There is a pattern here: ', 'The stars went through your books and found '];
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

/* ---------- the reader's chart: drawing ---------- */

// Aries to Pisces, each on a 24 by 24 square.
const SIGNS = [
  'M12 21V10C12 5 10 3 7.500 3S4 5 4 7s1.500 3 3 3M12 10c0-5 2-7 4.500-7S20 5 20 7s-1.500 3-3 3',
  'M12 10a5.500 5.500 0 100 11 5.500 5.500 0 100-11M5 3c1 5 4 7 7 7s6-2 7-7',
  'M5 3c4 3 10 3 14 0M5 21c4-3 10-3 14 0M9 5v14M15 5v14',
  'M20 8C16 3 8 4 5 8M7 7a2.500 2.500 0 100 5 2.500 2.500 0 100-5M4 16c4 5 12 4 15 0M17 12a2.500 2.500 0 100 5 2.500 2.500 0 100-5',
  'M7 12a3 3 0 100 6 3 3 0 100-6M9.500 13C6 7 8 3 12 3s6 4 4 8-4 9 0 10 4-1 4-3',
  'M3 5c2 0 2 2 2 3v10M5 8c0-4 5-4 5 0v10M10 8c0-4 5-4 5 0v9c0 2 2 4 4 4M15 10c4-3 6 2 3 5s-4 5-6 6',
  'M4 20h16M4 15h5c-5-4-2-11 3-11s8 7 3 11h5',
  'M3 5c2 0 2 2 2 3v10M5 8c0-4 5-4 5 0v10M10 8c0-4 5-4 5 0v9c0 3 2 3 6 2M18 16l3 3-3 3',
  'M4 20L20 4M12 4h8v8M7 11l6 6',
  'M4 4c3 0 3 3 3 5v7M7 9c0-5 6-6 6 0v7c0 3-2 5-4 5M13 15c0-4 7-4 7 0s-7 4-7 0',
  'M3 10l4-3 3 3 4-3 3 3 4-3M3 17l4-3 3 3 4-3 3 3 4-3',
  'M6 3c4 5 4 13 0 18M18 3c-4 5-4 13 0 18M4 12h16',
];
const ICONS = {
  sun: 'M12 7a5 5 0 100 10 5 5 0 100-10M12 1.500v2.500M12 20v2.500M1.500 12H4M20 12h2.500M4.600 4.600l1.700 1.700M17.700 17.700l1.700 1.700M19.400 4.600l-1.700 1.700M6.300 17.700l-1.700 1.700',
  moon: 'M19 15A8.500 8.500 0 119.500 4a7 7 0 009.500 11z',
  rising: 'M2 17h20M5 21h14M12 13V3M8 7l4-4 4 4',
};
const icon = name => h('svg', { viewBox: '0 0 24 24', class: `star-icon star-${name}`, 'aria-hidden': 'true' }, h('path', { d: ICONS[name] }));
const spark = (x, y, r) => `M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`;

const C = 180;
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
    return { title, n, deg: asc + n * 30 + 11 + rnd(`${b}/${i}/d`) * 8, r: 92 + rnd(`${b}/${i}/r`) * 24 };
  });
  return { asc, sun, moon, books };
}
function wheel(chart) {
  const L = chart ? layout(chart) : { asc: 318, books: [] };
  const at = (deg, r) => { const t = (180 + deg - L.asc) * Math.PI / 180; return [+(C + r * Math.cos(t)).toFixed(1), +(C - r * Math.sin(t)).toFixed(1)]; };
  const ray = (deg, r1, r2) => { const [a, b] = at(deg, r1), [c, d] = at(deg, r2); return `M${a} ${b}L${c} ${d}`; };
  const twelve = [...Array(12).keys()];
  const ticks = [...Array(72).keys()].map(i => ray(i * 5, 142, i % 6 ? 146 : 142)).join('');
  const pts = L.books.map(k => at(k.deg, k.r));
  const web = [];
  if (chart) {
    const all = [at(L.sun, 106), ...pts, at(L.moon, 106)];
    all.forEach((p, i) => all.slice(i + 1).forEach((q, j) => web.push(h('path', { d: `M${p}L${q}`, class: j ? 'star-web' : 'star-web near' }))));
  }
  const planet = (name, deg) => {
    const [x, y] = at(deg, 106);
    return h('g', { class: `star-planet star-${name}`, transform: `translate(${x} ${y})` },
      h('circle', { r: 17 }), h('path', { d: ICONS[name], transform: 'translate(-12 -12)' }));
  };
  return h('svg', { viewBox: '0 0 360 360', class: 'star-wheel' + (chart ? '' : ' blank'), role: 'img', 'aria-label': chart ? 'Your chart: a wheel of twelve houses with the Sun in Pisces, the Moon, and a star for each book you chose' : 'An empty chart wheel, waiting for your books' },
    h('defs', {}, h('radialGradient', { id: 'star-glow' }, h('stop', { offset: '0', 'stop-color': '#2b5449' }), h('stop', { offset: '.75', 'stop-color': '#1b3b3c' }), h('stop', { offset: '1', 'stop-color': '#142d30' }))),
    h('circle', { cx: C, cy: C, r: 172, fill: 'url(#star-glow)' }),
    h('g', { class: 'star-dust' }, [...Array(46).keys()].map(i => {
      const [x, y] = at(rnd('dust' + i) * 360, 64 + rnd('far' + i) * 72);
      return h('circle', { cx: x, cy: y, r: (.5 + rnd('big' + i) * .8).toFixed(1) });
    })),
    h('g', { class: 'star-rings' }, [173, 169, 142, 60].map(r => h('circle', { cx: C, cy: C, r })),
      h('path', { d: twelve.map(i => ray(i * 30, 142, 169)).join('') + ticks }),
      h('path', { class: 'faint', d: twelve.map(i => ray(L.asc + i * 30, 60, 142)).join('') })),
    h('path', { class: 'star-petals', d: twelve.map(i => { const [a, b] = at(L.asc + i * 30, 60), [c, d] = at(L.asc + i * 30 + 15, 24), [e, f] = at(L.asc + i * 30 + 30, 60); return `M${a} ${b}Q${c} ${d} ${e} ${f}`; }).join('') }),
    h('g', { class: 'star-signs' }, SIGNS.map((d, i) => {
      const [x, y] = at(i * 30 + 15, 155.5);
      return h('path', { d, class: i === 11 ? 'hers' : null, transform: `translate(${x - 9} ${y - 9}) scale(.75)` });
    })),
    h('g', { class: 'star-lines' }, web),
    h('path', { class: 'star-heart', d: spark(C, C, 16) }),
    pts.map(([x, y], i) => {
      // The number moves to the other side when the Sun or Moon is in its way.
      const near = chart && [L.sun, L.moon].some(g => { const [a, b] = at(g, 106); return Math.hypot(a - x - 13, b - y + 11) < 25; });
      return h('g', { class: 'star-book', style: `animation-delay:${.5 + i * .15}s` },
      h('path', { d: spark(x, y, 13) }),
      h('text', near ? { x: x - 9, y: y - 6, style: 'text-anchor:end' } : { x: x + 9, y: y - 6 }, String(i + 1)));
    }),
    chart && [planet('sun', L.sun), planet('moon', L.moon),
      h('g', { class: 'star-planet star-rising', transform: `translate(${at(L.asc, 142)})` }, h('circle', { r: 14 }), h('path', { d: ICONS.rising, transform: 'translate(-9.600 -10) scale(.8)' }))]);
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

  const input = h('input', { type: 'text', value: d.text, maxlength: 120, autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', placeholder: 'A title you adored', oninput: () => { d.text = input.value; } });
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
  function paint() {
    chosen.replaceChildren(...d.loved.map((t, i) => h('li', {}, h('span', {}, t),
      h('button', { type: 'button', class: 'x', 'aria-label': `Take out ${t}`, onclick: () => { take(i); paint(); input.focus({ preventScroll: true }); } }, '×'))));
    [...shelf.children].forEach(b => b.setAttribute('aria-pressed', has(b.textContent)));
    count.textContent = d.loved.length ? `${d.loved.length} of ${MAX} chosen` : 'One is enough. Five is the most.';
  }
  shelf.append(...finished.map(t => h('button', { type: 'button', class: 'star-chip', onclick: () => {
    if (has(t)) take(d.loved.findIndex(x => norm(x) === norm(t))); else add(t);
    paint();
  } }, t)));
  const moods = h('div', { class: 'star-chips', role: 'group', 'aria-label': 'Moods you love' }, MOODS.map(m => h('button', { type: 'button', class: 'star-chip', 'aria-pressed': String(d.moods.includes(m.id)), onclick: e => {
    const on = d.moods.includes(m.id);
    d.moods = on ? d.moods.filter(x => x !== m.id) : [...d.moods, m.id];
    e.currentTarget.setAttribute('aria-pressed', String(!on));
  } }, m.label)));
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
    h('svg', { viewBox: '0 0 120 60', 'aria-hidden': 'true' }, [[24, 34, 11], [60, 24, 17], [96, 34, 11]].map(([x, y, r], i) => h('path', { d: spark(x, y, r), style: `animation-delay:${i * .3}s` }))));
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
    box.replaceChildren(h('h2', {}, "Your reader's chart"),
      h('p', { class: 'dim' }, "Pick a few books you loved and get a chart. It's astrology, so believe the parts you like."),
      wheel(null), h('button', { class: 'btn star-wide', onclick: openForm }, 'Draw my chart'));
    return;
  }
  const L = layout(chart), saw = noticed(chart);
  const part = (name, label, item) => h('article', { class: 'star-part' }, icon(name),
    h('div', {}, h('h3', {}, h('span', {}, label + ' in '), item.name), h('p', {}, item.text)));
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
    toast(ok ? APOLOGIES[(seed - 1) % APOLOGIES.length] : "That didn't save. The old chart stands for now.");
  } }, 'The stars were wrong');
  box.replaceChildren(h('div', { class: 'star-result', tabindex: '-1' }, h('h2', {}, "Your reader's chart"), wheel(chart)),
    saw ? h('p', { class: 'star-noticed' }, saw) : '',
    part('sun', 'Sun', find(SUNS, chart.picks.sun)),
    part('moon', 'Moon', find(MOONS, chart.picks.moon)),
    part('rising', 'Rising', find(RISINGS, chart.picks.rising)),
    h('h3', { class: 'star-sub' }, 'Where your books landed'),
    h('ol', { class: 'star-houses' }, L.books.map((k, i) => h('li', {}, h('b', { 'aria-hidden': 'true' }, String(i + 1)),
      h('div', {}, h('cite', {}, k.title), h('small', {}, 'House of ' + HOUSES[k.n].name), h('span', {}, HOUSES[k.n].text))))),
    h('p', { class: 'star-pisces' }, h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: SIGNS[11] })),
      PISCES[Math.floor(rnd(`${basis(chart.loved)}/${chart.seed}/p`) * PISCES.length)]),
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
function cardFace(card) {
  const m = MOTIFS[card.motif] || MOTIFS.star;
  // Same motif, different sky: the little stars belong to the card itself.
  const sky = [...Array(9).keys()].map(i => {
    const side = i % 2 ? 1 : 0, x = 24 + side * 162 + rnd(card.id + i) * 10, y = 50 + i * 20 + rnd(card.id + 'y' + i) * 12;
    return h('path', { d: spark(+x.toFixed(1), +y.toFixed(1), 2 + rnd(card.id + 'r' + i) * 4), class: 'star-fill' });
  });
  return h('svg', { viewBox: '0 0 220 340', 'aria-hidden': 'true' },
    h('rect', { x: 9, y: 9, width: 202, height: 322, rx: 13, class: 'thin' }), h('path', { class: 'thin', d: 'M32 15H188A17 17 0 00205 32V308A17 17 0 00188 325H32A17 17 0 0015 308V32A17 17 0 0032 15z' }),
    h('text', { x: 110, y: 41, class: 'star-num' }, roman(CARDS.indexOf(card) + 1)),
    sky,
    h('path', { class: 'thin', d: 'M42 236V150C42 88 72 66 110 58c38 8 68 30 68 92V236' }),
    h('g', { transform: 'translate(48 99) scale(1.030)' }, h('path', { d: m.a }), h('path', { d: m.b, class: 'rose' }), (m.dots || []).map(([cx, cy, r]) => h('circle', { cx, cy, r, class: 'star-fill' }))),
    h('path', { class: 'thin', d: 'M36 256H98M122 256H184' }), h('path', { d: spark(110, 256, 7), class: 'star-fill' }));
}
function cardBack() {
  const frond = (x, len, bend) => {
    let d = `M${x} 26C${x + bend} ${26 + len * .3} ${x + bend} ${26 + len * .7} ${x + bend * .6} ${26 + len}`;
    for (let i = 1; i * 13 < len - 6; i++) { const y = 26 + i * 13, lx = x + bend * .8 * Math.sin(Math.min(1, i * 13 / len) * 2.4); d += `M${lx.toFixed(1)} ${y}q-7 3-8 11 7-3 8-11M${lx.toFixed(1)} ${y + 5}q7 3 8 11-7-3-8-11`; }
    return h('path', { d, class: 'frond' });
  };
  return h('svg', { viewBox: '0 0 220 340', 'aria-hidden': 'true' },
    h('rect', { x: 9, y: 9, width: 202, height: 322, rx: 13 }),
    h('circle', { cx: 110, cy: 150, r: 44, class: 'star-moonlit' }), h('path', { d: 'M96 124c-13 11-15 31-6 46M124 134a8 8 0 100 16 8 8 0 100-16M112 170a5 5 0 100 10 5 5 0 100-10', class: 'crater' }),
    frond(28, 212, 6), frond(48, 160, 5), frond(68, 104, 4), frond(88, 58, 3), frond(110, 40, 0), frond(132, 58, -3), frond(152, 104, -4), frond(172, 160, -5), frond(192, 212, -6),
    h('path', { d: 'M22 26C70 14 150 14 198 26', class: 'branch' }),
    h('path', { class: 'ripple', d: 'M30 268c13-7 27-7 40 0s27 7 40 0 27-7 40 0 27 7 40 0M50 284c10-6 20-6 30 0s20 6 30 0 20-6 30 0 20 6 30 0M74 299c6-4 12-4 18 0s12 4 18 0 12-4 18 0 12 4 18 0M92 312c6-3 12-3 18 0s12 3 18 0' }),
    [[60, 236, 5], [160, 236, 5], [110, 222, 8]].map(([x, y, r]) => h('path', { d: spark(x, y, r), class: 'star-fill' })));
}
function cardSection(box) {
  let date, up, timer = 0;
  const saved = () => { const c = store.get().card; return c && c.date === today() && CARDS.some(x => x.id === c.cardId) ? c : null; };
  let shown = null; // what is on the table, even if saving failed
  const face = h('span', { class: 'star-face front' }), name = h('span', { class: 'star-name' });
  const button = h('button', { class: 'star-card', onclick: () => {
    if (date !== today()) { start(); return; }
    if (!shown) { shown = { date, cardId: cardFor(date, 0).id, redraws: 0 }; keep(); }
    up = !up; paint();
  } }, h('span', { class: 'star-flip' }, h('span', { class: 'star-face back' }, cardBack()), face));
  const reading = h('div', { class: 'star-reading', 'aria-live': 'polite' });
  const again = h('button', { class: 'btn soft', onclick: () => {
    if (date !== today()) { start(); return; }
    if (!shown || shown.redraws) return;
    shown = { date, cardId: cardFor(date, 1).id, redraws: 1 };
    keep();
    up = false; button.className = 'star-card'; reading.replaceChildren(); after.replaceChildren();
    button.focus({ preventScroll: true });
    box.scrollIntoView({ block: 'start' });
    timer = setTimeout(() => { up = true; paint(); }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 700);
  } }, 'Draw one more');
  const after = h('div', { class: 'star-after' });
  const keep = () => { if (!store.set('card', shown)) toast("Your card is here, but it couldn't be saved."); };
  function paint() {
    clearTimeout(timer);
    const card = shown && CARDS.find(x => x.id === shown.cardId);
    if (up && card) {
      name.textContent = card.name;
      face.replaceChildren(cardFace(card), name);
      reading.replaceChildren(h('p', { class: 'star-says' }, card.text), h('p', { class: 'star-prompt' }, h('small', {}, 'For your reading'), card.prompt));
      after.replaceChildren(shown.redraws ? h('p', { class: 'dim star-small' }, 'That one is yours until tomorrow.') : again);
    } else {
      reading.replaceChildren(h('p', { class: 'dim' }, shown ? 'Resting. Tap to see it again.' : 'One card a day. Tap to turn it over.'));
      after.replaceChildren();
    }
    button.className = 'star-card' + (up ? ' up' : '');
    button.setAttribute('aria-label', up && card ? `${card.name}. Turn it face down` : "Today's card, face down. Turn it over");
  }
  function start() { clearTimeout(timer); date = today(); shown = saved(); up = !!shown; paint(); }
  box.replaceChildren(h('h2', {}, "Today's card"), button, reading, after);
  start();
  return { check: () => { if (date !== today()) start(); }, stop: () => clearTimeout(timer) };
}

/* ---------- the tab ---------- */

export function mount(el) {
  const cardBox = h('section', { class: 'star-day' }), chartBox = h('section', { class: 'star-chart' });
  el.append(h('header', { class: 'star-head' }, h('h1', {}, 'The stars'), h('p', { class: 'dim' }, 'Astrology, but about books.')),
    cardBox, chartBox,
    h('section', { class: 'star-next' }, h('h2', {}, 'What next?'), h('p', { class: 'dim' }, 'You have plenty to read already. Here's another one.'),
      h('button', { class: 'btn star-wide', onclick: () => openRec() }, 'What should I read next?')));
  const card = cardSection(cardBox);
  let chart = store.get().chart;
  chartSection(chartBox, chart, false);
  const off = store.subscribe(s => { if (s.chart !== chart) { chart = s.chart; chartSection(chartBox, chart, redrawn); } });
  const wake = () => { if (!document.hidden) card.check(); }; // a Home Screen app can stay open past midnight
  document.addEventListener('visibilitychange', wake);
  return () => { off(); card.stop(); document.removeEventListener('visibilitychange', wake); };
}

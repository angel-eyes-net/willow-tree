// Her next book: a card from the pile, turned over.
import { store } from './store.js';
import { h, sheet, toast } from './ui.js';
import { addBook } from './books.js';
import { RECS, MOODS } from '../data/recs.js';
import { calmNow, dress, picture, forget } from './ink.js';
import { paintCard, paintCover } from './cardart.js';

const curly = t => t.replace(/'/g, '’');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Loose titles: no accents, case, punctuation, subtitle, "(series, #1)" or leading article.
const clean = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[:;].*$/, '').replace(/&/g, ' and ')
  .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|an?) (?=.)/, '');
const cleaned = new Map(); // every pick is compared with every book, so do each title once
function loose(t) {
  if (!cleaned.has(t)) cleaned.set(t, clean(t));
  return cleaned.get(t);
}

function typos(a, b) { // edit distance
  let row = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function same(rec, title) {
  const a = loose(rec.title), b = loose(title);
  const slips = a.length > 14 ? 2 : a.length > 6 ? 1 : 0;
  return !!b && (a === b || (slips > 0 && Math.abs(a.length - b.length) <= slips && typos(a, b) <= slips));
}
const has = rec => store.get().books.some(b => same(rec, b.title));

let unsaved = null; // used when saving fails, so she still does not see repeats
const seenIds = () => unsaved || (Array.isArray(store.get().settings.recsSeen) ? store.get().settings.recsSeen : []);
function setSeen(ids) {
  unsaved = store.set('settings', { ...store.get().settings, recsSeen: ids }) ? null : ids;
}

/* ---------- her taste ---------- */

// Each mood as it reads after "you keep coming back to".
const THINGS = {
  slowburn: 'slow burn', enemies: 'enemies to lovers', gothic: 'gothic books', magic: 'dark magic', academia: 'dark academia',
  ache: 'sad books', wit: 'funny books', messy: 'messy women', tender: 'sweet stories',
  myth: 'myths and fairy tales', mystery: 'mysteries', dream: 'strange books', family: 'found family',
  epic: 'big, epic stories', fangs: 'vampires', heat: 'spicy books',
};
const NO_TASTE = { score: {}, books: {}, many: [], chart: [] };
const WORTH = [0.8, -1.5, -1, 0.5, 1.5, 2]; // by stars; the first is a book without any

/** The books that say something about her: read or being read, and the ones she named for her chart. */
function telling() {
  const { books, chart } = store.get();
  const list = books.filter(b => b.status === 'finished' || b.status === 'reading')
    .map(b => ({ title: b.title, author: b.author || '', status: b.status, rating: b.rating || 0, worth: WORTH[b.rating || 0] || 0 }));
  const listed = new Set(list.map(b => loose(b.title)));
  for (const title of (chart && Array.isArray(chart.loved) ? chart.loved : [])) {
    if (!listed.has(loose(title))) list.push({ title, author: '', status: 'loved', rating: 0, worth: 1.5 });
  }
  return list;
}
const surname = a => loose(a).split(' ').pop();
/** Moods of a book that happens to be in the pile, for when nothing else knows it. */
const fromPile = b => {
  const rec = RECS.find(r => same(r, b.title) && (!b.author || surname(b.author) === surname(r.author)));
  return rec ? rec.tags : [];
};

/** known: Map from book to moods, or null while that is still being looked up. */
function weigh(books, known) {
  const total = {}, liked = {};
  let counted = 0; // liked books whose moods are known
  for (const b of books) {
    let moods = (known && known.get(b)) || [];
    if (!moods.length) moods = fromPile(b);
    moods = moods.filter(m => THINGS[m]);
    if (!moods.length) continue;
    if (b.worth > 0) counted++;
    for (const m of moods) {
      total[m] = (total[m] || 0) + b.worth / Math.sqrt(moods.length);
      if (b.worth > 0) (liked[m] = liked[m] || []).push(b);
    }
  }
  const top = Math.max(1.5, ...Object.values(total)); // one book alone does not make a taste
  const score = {};
  for (const m of Object.keys(total)) score[m] = Math.max(-1, total[m] / top);
  const { chart } = store.get();
  const chosen = (chart && Array.isArray(chart.moods) ? chart.moods : []).filter(m => THINGS[m]);
  for (const m of chosen) score[m] = (score[m] || 0) + 0.8;
  const many = Object.keys(liked).filter(m => liked[m].length > 2 && liked[m].length >= counted * 0.2);
  return { score, books: liked, many, chart: chosen };
}
async function lookUp(books) {
  try {
    const { moodsOf } = await import('./known.js');
    const got = await moodsOf(books.map(b => ({ title: b.title, author: b.author })));
    return new Map(books.map((b, i) => [b, got[i] && Array.isArray(got[i].moods) ? got[i].moods : []]));
  } catch (e) { return null; } // picks still work, only less personally
}

/** How well a book fits: below 0 is not for her, 1 and up is very much so. */
const fit = (rec, taste) => rec.tags.reduce((sum, m) => sum + (taste.score[m] || 0), 0) / Math.cbrt(rec.tags.length);
/** Chance decides, but a good fit makes a book many times as likely. */
function pickOne(list, taste) {
  const weights = list.map(r => Math.exp(3 * Math.max(-1, Math.min(1.5, fit(r, taste)))));
  let left = Math.random() * weights.reduce((a, b) => a + b, 0);
  return list.find((r, i) => (left -= weights[i]) < 0) || list[list.length - 1] || null;
}
const rare = m => Math.log(RECS.length / RECS.filter(r => r.tags.includes(m)).length); // vampires say more than secrets do
/** One line on why this book, or '' when nothing she told the app points to it. */
function because(rec, taste, last) {
  if (fit(rec, taste) < 0.3) return '';
  const lines = [];
  for (const m of rec.tags) {
    if ((taste.score[m] || 0) < 0.25) continue;
    const it = THINGS[m], book = (taste.books[m] || []).reduce((a, b) => (a && a.worth >= b.worth ? a : b), null);
    if (taste.many.includes(m)) lines.push([m, `Because you read a lot of ${it}.`]);
    else if (taste.chart.includes(m)) lines.push([m, `Because you said you like ${it}.`]);
    else if (book && book.worth >= 1.5) lines.push([m, `Because you loved ${book.title.trim()}.`]);
    else if (book && book.status === 'reading') lines.push([m, `Because you’re reading ${book.title.trim()}.`]);
  }
  lines.sort((a, b) => (a[0] === last.mood) - (b[0] === last.mood) || taste.score[b[0]] * rare(b[0]) - taste.score[a[0]] * rare(a[0]));
  if (!lines.length) return '';
  last.mood = lines[0][0];
  return lines[0][1];
}

/** The back of the deck, as a picture. It is kept, so the sheet opens quickly. Exported to be painted ahead. */
export const deckBack = () => picture('recs:deck', 232, 358, (c, w, h_) => {
  const e = document.createElement('canvas');
  e.width = c.canvas.width; e.height = c.canvas.height;
  paintCard(e, null);
  c.drawImage(e, 0, 0, w, h_);
  e.width = e.height = 0;
});
const coverArt = rec => picture('recs:cover-' + rec.id, 150, 214, (c, w, h_, r) => paintCover(c, w, h_, r, { ...rec, title: curly(rec.title) }));
const dropCover = rec => { if (rec) forget(`recs:cover-${rec.id}|`); };
const lettered = () => !document.fonts || (document.fonts.check('20px Fell') && document.fonts.check('italic 20px Fell'));
/** The book's cover, drawn once its lettering has loaded. */
function coverOf(rec) {
  const e = h('div', { class: 'note-cover', 'aria-hidden': 'true' });
  const draw = () => { if (e.isConnected) e.style.backgroundImage = `url(${coverArt(rec)})`; };
  const fonts = document.fonts;
  if (!lettered()) Promise.all([fonts.load('20px Fell'), fonts.load('italic 20px Fell')]).then(draw, draw);
  else queueMicrotask(draw);
  return e;
}

/** Draws a book she has not been shown, leaning towards her taste. seen: the ones before it. again: the pile had run out and starts over. */
function draw(mood, not, taste) {
  const pool = RECS.filter(r => (!mood || r.moods.includes(mood)) && !has(r));
  let seen = seenIds().filter(id => RECS.some(r => r.id === id));
  let fresh = pool.filter(r => !seen.includes(r.id));
  const again = pool.length > 0 && !fresh.length;
  if (again) {
    seen = seen.filter(id => !pool.some(r => r.id === id));
    fresh = pool.length > 1 ? pool.filter(r => r !== not) : pool;
  }
  const rec = pickOne(fresh, taste);
  return { rec, seen, again, only: pool.length === 1 && rec === not };
}

export function openRec() {
  let mood = null, rec = null, prev = null, up = false, timer = 0;
  let taste = NO_TASTE, learnt = null;
  const last = {}; // the mood named on the card before, so two in a row differ when they can
  // The next book is drawn and its cover painted while she looks at the back, so the card turns without a wait.
  let ahead = null, soon = 0, asked = 0, touched = 0; // touched: when she last had a finger on the moods or moved the page
  const touch = () => { touched = performance.now(); };
  const still = a => !!a && a.mood === mood && a.taste === taste && a.prev === prev && a.seen === String(seenIds()) && !(a.got.rec && has(a.got.rec));
  function lookAhead(wait = up ? 900 : 700) {
    clearTimeout(soon);
    soon = setTimeout(() => {
      if (performance.now() - touched < 700) return lookAhead(400); // painting now would make her swipe stick
      const mine = ++asked;
      calmNow().then(() => { if (mine === asked && deck.isConnected) paintAhead(); });
    }, wait);
  }
  function paintAhead() {
    if (still(ahead) || !lettered()) return;
    if (ahead && ahead.got.rec !== rec) dropCover(ahead.got.rec);
    ahead = { mood, taste, prev, seen: String(seenIds()), got: draw(mood, prev, taste) };
    if (ahead.got.rec) coverArt(ahead.got.rec);
  }
  async function learnTaste() {
    const { books, chart } = store.get();
    if (learnt && learnt.books === books && learnt.chart === chart) return;
    const mine = learnt = { books, chart };
    const list = telling();
    taste = weigh(list, null); // good enough for a quick tap
    const known = list.length ? await lookUp(list) : null;
    if (known && learnt === mine) taste = weigh(list, known);
    if (learnt === mine) lookAhead();
  }

  const front = h('div', { class: 'note-face note-front on-paper', tabindex: '-1' });
  const back = h('button', { class: 'note-face note-back', 'aria-label': 'Turn the card over', onclick: () => turnUp() },
    dress(h('span', { class: 'on-paper' }, 'Turn it over'), 'label-soft'));
  dress(front, 'panel', { seed: 3, step: 4 });
  const card = h('div', { class: 'note-card' }, back, front);
  const deck = h('div', { class: 'note-deck', style: `--deck:url(${deckBack()})` }, card);
  const acts = h('div', { class: 'note-acts' });

  const button = (label, onclick, soft = true) => h('button', { class: soft ? 'btn soft' : 'btn', type: 'button', onclick }, label);
  function showActs() {
    acts.hidden = !up;
    if (!rec) return acts.replaceChildren();
    const another = button('Another', next);
    const mine = store.get().books.find(b => same(rec, b.title));
    if (mine) return acts.replaceChildren(h('p', { role: 'status' }, mine.status === 'want' ? 'Saved for later, on your shelf.' : 'This one is on your shelf.'), another);
    acts.replaceChildren(
      button('Save for later', () => {
        const saved = store.add('books', { title: rec.title, author: rec.author, status: 'want', rating: 0, thoughts: '', finishedOn: null });
        if (saved) acts.querySelector('button').focus({ preventScroll: true }); // the row was redrawn
        else toast('That didn’t save. Try again.');
      }, false),
      button('I’ve read it', () => addBook({ title: rec.title, author: rec.author, status: 'finished' })),
      another);
  }

  function turnUp() {
    if (up) return;
    clearTimeout(timer);
    clearTimeout(soon);
    asked++;
    const got = still(ahead) ? ahead.got : draw(mood, prev, taste), old = prev;
    if (ahead && ahead.got !== got && ahead.got.rec !== got.rec) dropCover(ahead.got.rec);
    ahead = null;
    rec = got.rec;
    if (rec) setSeen([...got.seen, rec.id]);
    const reason = rec ? because(rec, taste, last) : '';
    if (rec) {
      prev = rec;
      if (old !== rec) dropCover(old);
      front.replaceChildren(coverOf(rec), h('h3', {}, curly(rec.title)), h('p', { class: 'note-by' }, rec.author), h('hr', { class: 'sprig' }),
        h('p', { class: 'note-why' }, curly(rec.why)),
        reason ? h('p', { class: 'note-by', style: 'margin-top:14px;font-style:italic;line-height:1.4;overflow-wrap:break-word' }, curly(reason)) : '',
        rec.headsUp ? h('p', { class: 'note-heads' }, 'Heads up: ' + rec.headsUp + '.') : '');
      if (got.only) toast('That’s the only one left.');
      else if (got.again) toast('You’ve seen them all, so we’re starting over.');
    } else {
      front.replaceChildren(h('h3', {}, 'You’ve read them all'), h('p', { class: 'note-why' }, 'All of these are already on your shelf. Try another mood.'));
    }
    face(true);
    front.focus({ preventScroll: true });
    lookAhead();
  }
  function face(value) {
    up = value;
    card.classList.toggle('is-up', up);
    // The side facing away is hidden from taps and screen readers.
    back.disabled = up;
    back.setAttribute('aria-hidden', String(up));
    front.setAttribute('aria-hidden', String(!up));
    showActs();
  }
  function next() {
    face(false);
    clearTimeout(timer);
    timer = setTimeout(turnUp, calm() ? 0 : 480);
  }

  const chipArt = c => dress(c, c.getAttribute('aria-pressed') === 'true' ? 'label' : 'slip', { seed: 1 + c.textContent.length % 3 });
  const chips = [[null, 'Anything'], ...MOODS].map(([id, label]) => h('button', {
    class: 'note-mood', type: 'button', 'aria-pressed': String(id === mood), onclick: e => {
      mood = id;
      chips.forEach(c => { c.setAttribute('aria-pressed', String(c === e.currentTarget)); chipArt(c); });
      if (up) next(); // already looking at a card: swap it for one that fits
      else lookAhead();
    } }, label));

  chips.forEach(chipArt);
  // Two rows that slide together, so there is half as far to swipe.
  const half = Math.ceil(chips.length / 2);
  const rows = h('div', { class: 'note-slide' }, h('div', {}, chips.slice(0, half)), h('div', {}, chips.slice(half)));
  for (const t of ['pointerdown', 'pointermove', 'touchmove', 'scroll']) rows.addEventListener(t, touch, { passive: true });
  face(false);
  learnTaste();
  const stop = store.subscribe(() => { learnTaste(); if (up) showActs(); });
  sheet({ title: 'Your next book', onClose: () => { stop(); learnt = null; clearTimeout(timer); clearTimeout(soon); forget('recs:cover-'); }, body: [
    h('fieldset', { class: 'note-moods' }, h('legend', {}, 'What are you in the mood for?'), rows),
    deck, acts] });
}

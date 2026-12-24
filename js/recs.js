// Her next book: a card from the pile, turned over.
import { store } from './store.js';
import { h, sheet, toast } from './ui.js';
import { addBook } from './books.js';
import { RECS, MOODS } from '../data/recs.js';

const curly = t => t.replace(/'/g, '’');
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Loose titles: no accents, case, punctuation, subtitle, "(series, #1)" or leading article.
const loose = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[:;].*$/, '').replace(/&/g, ' and ')
  .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().replace(/^(the|an?) (?=.)/, '');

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
  return !!b && (a === b || typos(a, b) <= (a.length > 14 ? 2 : a.length > 6 ? 1 : 0));
}
const has = rec => store.get().books.some(b => same(rec, b.title));

let unsaved = null; // used when saving fails, so she still does not see repeats
const seenIds = () => unsaved || (Array.isArray(store.get().settings.recsSeen) ? store.get().settings.recsSeen : []);
function setSeen(ids) {
  unsaved = store.set('settings', { ...store.get().settings, recsSeen: ids }) ? null : ids;
}

/** Draws a book she has not been shown. again: the pile had run out and starts over. */
function draw(mood, not) {
  const pool = RECS.filter(r => (!mood || r.moods.includes(mood)) && !has(r));
  let seen = seenIds().filter(id => RECS.some(r => r.id === id));
  let fresh = pool.filter(r => !seen.includes(r.id));
  const again = pool.length > 0 && !fresh.length;
  if (again) {
    seen = seen.filter(id => !pool.some(r => r.id === id));
    fresh = pool.length > 1 ? pool.filter(r => r !== not) : pool;
  }
  const rec = fresh[Math.floor(Math.random() * fresh.length)] || null;
  if (rec) setSeen([...seen, rec.id]);
  return { rec, again, only: pool.length === 1 && rec === not };
}

export function openRec() {
  let mood = null, rec = null, prev = null, up = false, timer = 0;

  const front = h('div', { class: 'note-face note-front', tabindex: '-1' });
  const back = h('button', { class: 'note-face note-back', 'aria-label': 'Turn the card over', onclick: () => turnUp() },
    h('span', {},
      h('svg', { viewBox: '0 0 150 190', 'aria-hidden': 'true' },
        h('path', { style: 'stroke:none;fill:var(--moon)', d: 'M106 20a22 22 0 1 0 16 36 19 19 0 0 1-16-36z' }),
        h('path', { style: 'stroke-width:2.600', d: 'M72 166c3-32 1-56-1-78M73 116c8-8 14-16 18-28M72 104c-6-8-12-14-20-19' }),
        h('path', { d: 'M71 88C60 66 34 72 26 98c-4 14-4 30-6 48M71 88C58 74 44 82 39 104c-2 14-1 28-3 42M71 88C63 82 56 92 54 112c-1 12 0 22-2 34M71 88c10-22 38-18 48 10 4 14 4 30 7 48M71 88c14-12 30-4 35 18 2 14 1 26 4 40M71 88c9-4 18 4 20 24 1 12 0 24 2 34' }),
        h('path', { style: 'stroke:var(--mist);opacity:.7', d: 'M36 170h78M24 177h40M78 177h48M50 184h44' })),
      'Turn it over'));
  const card = h('div', { class: 'note-card' }, back, front);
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
        else toast('That didn’t save. Please try once more.');
      }, false),
      button('I’ve read it', () => addBook({ title: rec.title, author: rec.author, status: 'finished' })),
      another);
  }

  function turnUp() {
    if (up) return;
    clearTimeout(timer);
    const got = draw(mood, prev);
    rec = got.rec;
    if (rec) {
      prev = rec;
      front.replaceChildren(h('h3', {}, rec.title), h('p', { class: 'note-by' }, rec.author), h('div', { class: 'note-rule' }),
        h('p', { class: 'note-why' }, curly(rec.why)), rec.headsUp ? h('p', { class: 'note-heads' }, 'Heads up: ' + rec.headsUp + '.') : '');
      if (got.only) toast('That’s the only one left in this pile.');
      else if (got.again) toast('You’ve seen the whole pile, so it’s been shuffled.');
    } else {
      front.replaceChildren(h('h3', {}, 'You have them all'), h('p', { class: 'note-why' }, 'Every book in this pile is already on your shelf. Impressive. Try another mood, or open one you’ve been saving.'));
    }
    face(true);
    front.focus({ preventScroll: true });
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

  const chips = [[null, 'Anything'], ...MOODS].map(([id, label]) => h('button', {
    class: 'note-mood', type: 'button', 'aria-pressed': String(id === mood), onclick: e => {
      mood = id;
      chips.forEach(c => c.setAttribute('aria-pressed', String(c === e.currentTarget)));
      if (up) next(); // already looking at a card: swap it for one that fits
    } }, label));

  face(false);
  const stop = store.subscribe(() => { if (up) showActs(); });
  sheet({ title: 'Your next book', onClose: () => { stop(); clearTimeout(timer); }, body: [
    h('fieldset', { class: 'note-moods' }, h('legend', {}, 'What are you in the mood for?'), h('div', {}, chips)),
    h('div', { class: 'note-deck' }, card), acts] });
}

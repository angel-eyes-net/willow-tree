// The Books tab: a shelf of cloth-bound books, and the sheet for one book.
import { store } from './store.js';
import { h, sheet, ask, toast, today, hash } from './ui.js';
import { openQuote } from './quotes.js';
import { suggest } from './known.js';

const STATUS = [['reading', 'Reading'], ['finished', 'Finished'], ['want', 'Want to read']];
const SUGGESTIONS = [
  { title: 'Alchemised', author: 'SenLinYu', cloth: 5 },
  { title: 'Fleabag: The Scriptures', author: 'Phoebe Waller-Bridge', cloth: 6 },
  { title: 'Nevermore', author: '', cloth: 3 },
];
const CLOTHS = 9;
const SEARCH_FROM = 9;
const LEAF = 'M12 21c0-3 0-6 .3-9M12 18C5.500 17.500 3.500 11 12 2.500 20.500 11 18.500 17.500 12 18z';
const NOT_SAVED = 'That could not be saved just now. Everything you wrote is still here, so try once more.';

const text = x => typeof x === 'string' ? x : '';
const short = (s, n) => { const c = [...s]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : s; };
const plain = s => text(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const stars = b => Math.max(0, Math.min(5, Math.round(Number(b.rating) || 0)));
const newest = (a, b) => text(b.finishedOn).localeCompare(text(a.finishedOn)) || text(b.addedAt).localeCompare(text(a.addedAt));
const cloth = b => {
  const own = SUGGESTIONS.find(s => plain(s.title) === plain(b.title)); // keeps the colour she picked it in
  return 'book-cloth-' + (own ? own.cloth : hash(b.id) % CLOTHS);
};
const spoken = b => [text(b.title), text(b.author) && 'by ' + b.author, stars(b) && `${stars(b)} out of 5 leaves`].filter(Boolean).join(', ');
const leaf = () => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, h('path', { d: LEAF }));

/* ---------- how a book looks ---------- */
const coverInside = b => [
  h('span', { class: 'book-cover-title' + ([...text(b.title)].length > 24 || text(b.title).split(/\s+/).some(w => [...w].length > 8) ? ' book-small' : '') }, short(text(b.title), 58)),
  h('span', { class: 'book-cover-author' }, short(text(b.author), 34)),
];
const cover = (b, onclick, ribbon) => h('button', { type: 'button', class: `book-cover ${cloth(b)}`, 'aria-label': spoken(b), onclick },
  coverInside(b), ribbon && h('span', { class: 'book-ribbon', 'aria-hidden': 'true' }));

function spine(b) {
  const long = [...text(b.title)].length > 16;
  const tall = (long ? 176 : 161) + hash(b.id + 'tall') % 5 * 5;
  const wide = long ? 62 : 44 + hash(b.id + 'wide') % 3 * 4;
  return h('button', { type: 'button', class: `book-spine ${cloth(b)}${long ? ' book-wide' : ''}`, style: `height:${tall}px;width:${wide}px`, 'aria-label': spoken(b), onclick: () => openBook(b.id) },
    h('span', { class: 'book-spine-title' }, short(text(b.title), long ? 32 : 16)),
    h('span', { class: 'book-dots', 'aria-hidden': 'true' }, Array.from({ length: stars(b) }, () => h('i'))));
}
const lying = b => h('button', { type: 'button', class: `book-flat ${cloth(b)}`, style: `width:${82 + hash(b.id + 'wide') % 5 * 4}%;margin-left:${hash(b.id + 'lean') % 3}%`, 'aria-label': spoken(b), onclick: () => openBook(b.id) },
  h('span', { class: 'book-flat-title' }, text(b.title)), h('span', { class: 'book-flat-author' }, text(b.author)));

const group = (title, cls, books, draw) => books.length > 0 && h('section', { class: 'book-group' },
  h('h2', {}, title, ' ', h('span', { class: 'book-count' }, String(books.length))),
  h('ul', { class: cls, role: 'list' }, books.map(b => h('li', {}, draw(b)))));

/* ---------- the tab ---------- */
export function mount(el) {
  const line = h('p', { class: 'dim' });
  const search = h('input', { type: 'search', 'aria-label': 'Search your books', placeholder: 'Find a title or an author', autocomplete: 'off', enterkeyhint: 'search', oninput: () => shelves() });
  const searchBox = h('div', { class: 'book-search', hidden: true }, search);
  const shelf = h('div', {});

  function shelves() {
    const all = store.get().books;
    const find = searchBox.hidden ? '' : plain(search.value);
    const books = find ? all.filter(b => plain(b.title + ' ' + text(b.author)).includes(find)) : all;
    const of = s => books.filter(b => b.status === s);
    if (!all.length) return shelf.replaceChildren(welcome());
    if (!books.length) return shelf.replaceChildren(h('p', { class: 'book-none', role: 'status' }, 'Nothing on your shelf by that name.'));
    shelf.replaceChildren(...[
      group('Reading now', 'book-covers', of('reading').sort((a, b) => text(b.addedAt).localeCompare(text(a.addedAt))), b => cover(b, () => openBook(b.id), true)),
      group('Finished', 'book-shelf', of('finished').sort(newest), spine),
      group('Want to read', 'book-pile', books.filter(b => b.status !== 'reading' && b.status !== 'finished').reverse(), lying),
    ].filter(Boolean));
  }
  function render() {
    const all = store.get().books;
    const done = all.filter(b => b.status === 'finished').length;
    line.textContent = !all.length ? 'Nothing here yet.'
      : done ? `${plural(done, 'book', 'books')} finished, ${plural(done, 'leaf', 'leaves')} on your willow.`
        : 'Your willow is waiting for its first leaf.';
    if (all.length < SEARCH_FROM && !search.value) searchBox.hidden = true;
    else searchBox.hidden = false;
    shelves();
  }
  el.append(h('header', { class: 'book-head' }, h('h1', {}, 'Your books'),
    h('button', { type: 'button', class: 'btn', onclick: () => addBook() }, 'Add a book')), line, searchBox, shelf);
  render();
  return store.subscribe(render);
}

const welcome = () => h('section', { class: 'book-welcome' },
  h('h2', {}, 'Is one of these yours?'),
  h('p', { class: 'dim' }, 'Tap one to put it on your shelf, or add your own.'),
  h('ul', { class: 'book-covers book-ledge', role: 'list' }, SUGGESTIONS.map(s => h('li', {}, cover(s, () => addBook(s))))));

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
/** New book sheet. prefill may hold any book fields. Nothing is stored until she saves. */
export const addBook = (prefill = {}) => form(null, { status: 'reading', ...prefill });
/** One book: edit, quotes, delete. */
export function openBook(id) {
  const b = store.get().books.find(x => x.id === id);
  if (b) form(b, b);
}

const radios = (name, options, value, draw, onchange) => options.map(([v, label]) => h('label', {},
  h('input', { type: 'radio', name, value: String(v), checked: v === value, 'aria-label': label, onchange: () => onchange(v) }), draw(v, label)));

function form(book, from, unsaved = false) {
  const d = {
    title: text(from.title), author: text(from.author), thoughts: text(from.thoughts), rating: stars(from),
    status: STATUS.some(s => s[0] === from.status) ? from.status : 'want', finishedOn: text(from.finishedOn),
  };
  if (d.status === 'finished' && !d.finishedOn) d.finishedOn = today();
  const was = JSON.stringify(d);
  let settled = false; // saved, deleted or let go
  let s;

  const field = (key, props, tag = 'input') => h(tag, { value: d[key], oninput: e => { d[key] = e.target.value; check(); }, ...props });
  const title = field('title', { type: 'text', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', maxlength: 300, 'aria-describedby': 'book-notice book-problem', 'aria-required': 'true' });
  const author = field('author', { type: 'text', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', maxlength: 200 });
  const thoughts = field('thoughts', { placeholder: 'What did you think?', rows: 3 }, 'textarea');
  const date = field('finishedOn', { type: 'date', max: today() });
  const known = offers(title, b => {
    title.value = d.title = b.title;
    author.value = d.author = b.author;
    check();
  });
  const notice = h('p', { class: 'book-notice', id: 'book-notice', role: 'status' });
  const problem = h('p', { class: 'book-problem', id: 'book-problem', role: 'alert' });
  const face = book && h('div', { class: `book-cover ${cloth(book)}`, 'aria-hidden': 'true' });

  const word = h('span', { class: 'book-word', 'aria-hidden': 'true' });
  const WORDS = ['Not rated', 'Not for me', 'It had moments', 'I liked it', 'I loved it', 'It lives in me now'];
  const leaves = h('fieldset', { class: 'book-leaves' }, h('legend', {}, 'Your rating'), h('div', { class: 'book-leaf-row' },
    radios('book-rating', [0, 1, 2, 3, 4, 5].map(n => [n, n ? plural(n, 'leaf', 'leaves') + ': ' + WORDS[n] : 'Clear, no rating']), d.rating,
      n => n ? leaf() : h('span', { class: 'book-zero' }, 'Clear'), n => { d.rating = n; check(); })), word);
  const dateBox = h('label', {}, 'Finished on', date);
  const state = h('fieldset', { class: 'book-status' }, h('legend', {}, 'Where are you with it?'), h('div', {},
    radios('book-status', STATUS, d.status, (v, label) => h('span', {}, label), v => {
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
    const me = plain(d.title), by = plain(d.author);
    const twin = me && store.get().books.find(b => (!book || b.id !== book.id) && plain(b.title) === me && (!by || !plain(b.author) || plain(b.author) === by));
    const say = twin ? `${short(text(twin.title), 40)} is already on your shelf. A second copy is fine too.` : '';
    if (notice.textContent !== say) notice.textContent = say;
    if (face) face.replaceChildren(...coverInside(d));
  }
  function fail(message, input) {
    problem.textContent = message;
    if (input) { input.setAttribute('aria-invalid', 'true'); input.focus(); }
  }
  function save(e) {
    e.preventDefault();
    const name = d.title.trim();
    if (!name) return fail('It needs a title first.', title);
    const finished = d.status === 'finished';
    const on = d.finishedOn || today();
    if (finished && on > today()) return fail('That day has not happened yet. Pick today or earlier.', date);
    const item = { title: name, author: d.author.trim(), status: d.status, rating: d.rating, thoughts: d.thoughts.trim(), finishedOn: finished ? on : null };
    if (!(book ? store.update('books', book.id, item) : store.add('books', item))) return fail(NOT_SAVED);
    settled = true;
    s.close();
    const label = short(name, 46);
    toast(finished && (!book || book.status !== 'finished') ? `A new leaf for ${label}` : book ? 'Saved, just as you wrote it' : `${label} is on your shelf`);
  }
  async function remove() {
    const own = store.get().quotes.filter(q => q.bookId === book.id).length;
    if (!await ask('Take this book off your shelf?', `${short(book.title, 80)} and your thoughts on it will be gone for good.${own ? ' The quotes you saved from it will stay.' : ''}`, 'Remove it')) return;
    // Quotes outlive their book: they keep its name as their source.
    const source = [text(book.title), text(book.author)].filter(Boolean).join(', ');
    const kept = store.get().quotes.map(q => q.bookId === book.id ? { ...q, bookId: null, source } : q);
    if ((own && !store.set('quotes', kept)) || !store.remove('books', book.id)) return fail('That could not be removed just now. Try once more.');
    settled = true;
    s.close();
    toast('Taken off your shelf');
  }

  const quotes = h('div', {});
  const listQuotes = () => {
    const own = store.get().quotes.filter(q => q.bookId === book.id).reverse();
    quotes.replaceChildren(own.length
      ? h('ul', { role: 'list' }, own.map(q => h('li', {}, h('blockquote', {}, text(q.text)), text(q.note) && h('p', {}, q.note))))
      : h('p', { class: 'dim' }, 'No lines saved from this one yet.'));
  };
  const body = h('form', { class: 'book-form', novalidate: true, onsubmit: save },
    h('div', { class: book ? 'book-top' : null }, face, h('div', {}, h('div', { class: 'book-title-box' }, h('label', {}, 'Title', title), known), h('label', {}, 'Author', author))),
    notice, state, leaves, dateBox, h('label', {}, 'Your thoughts', thoughts),
    book && h('section', { class: 'book-quotes' }, h('h3', {}, 'Lines you kept'), quotes,
      h('button', { type: 'button', class: 'btn soft', onclick: () => openQuote({ bookId: book.id }) }, 'Add a quote')),
    book && h('button', { type: 'button', class: 'book-remove', onclick: remove }, 'Remove this book'),
    h('div', { class: 'book-save' }, problem, h('button', { type: 'submit', class: 'btn' }, book ? 'Save' : 'Put it on my shelf')));

  let unsub = null;
  if (book) { listQuotes(); unsub = store.subscribe(listQuotes); }
  check();
  s = sheet({ title: book ? 'Your book' : 'A new book', body, onClose: async () => {
    if (unsub) unsub();
    if (settled || (!unsaved && JSON.stringify(d) === was)) return;
    if (!await ask('Close without saving?', 'What you just wrote has not been saved yet.', 'Let it go')) form(book, d, true);
  } });
  if (!book && !d.title) title.focus({ preventScroll: true });
}

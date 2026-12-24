// Quotes: a commonplace book of torn page scraps with her notes in the margin.
import { store } from './store.js';
import { h, sheet, ask, toast, hash } from './ui.js';

const LOOKS = 4;                 // paper treatments, see .quote-look-* in the CSS
const MARKS = ['gold', 'green', 'rose', 'line'];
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

function scrap(q, big) {
  const n = hash(q.id);
  const text = words(q.text), note = words(q.note);
  const size = text.length < 60 ? ' quote-short' : text.length > 320 ? ' quote-long' : '';
  return h('div', { class: `quote-scrap quote-look-${n % LOOKS} quote-mark-${MARKS[(n >>> 5) % MARKS.length]} quote-tilt-${(n >>> 9) % 3}${size}${big ? ' quote-big' : ''}` },
    h('div', { class: 'quote-page' + (note ? ' quote-noted' : '') },
      h('blockquote', { class: 'quote-text' }, h('span', { class: 'quote-ink' }, text)),
      note ? h('p', { class: 'quote-note' }, h('span', { class: 'quote-sr' }, 'Your note: '), note) : null,
      cite(origin(q))));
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
  if (ok) return toast('Copied, ready to send to someone');
  const box = h('textarea', { class: 'quote-copybox', readonly: true, rows: '6', 'aria-label': 'Quote to copy', value: text });
  sheet({ title: 'Copy it by hand', body: [h('p', { class: 'dim' }, 'Your phone would not let me copy this one. Press and hold the text to copy it yourself.'), box] });
}

/** Sheet to add a quote, or edit one. openQuote({id}) edits, openQuote({bookId}) starts from a book. */
export function openQuote(arg) {
  const { id, bookId, draft } = arg || {};
  const old = id ? store.get().quotes.find(q => q.id === id) : null;
  if (id && !old) { toast('That quote is no longer here'); return; }
  const books = [...store.get().books].sort((a, b) => words(a.title).localeCompare(words(b.title)));
  const wanted = old ? old.bookId : bookId;
  const known = books.some(b => b.id === wanted);
  const start = { text: old ? old.text || '' : '', note: old ? old.note || '' : '', source: old && !known ? old.source || '' : '', book: known ? wanted : '' };
  const was = JSON.stringify(start);
  if (draft) Object.assign(start, draft);
  let settled = false; // saved, deleted or let go

  const text = h('textarea', { rows: '5', class: 'quote-field', placeholder: 'The line you underlined', autocapitalize: 'sentences', value: start.text });
  const note = h('textarea', { rows: '2', class: 'quote-field quote-hand', placeholder: 'What you scribbled beside it', value: start.note });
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
      wrong.textContent = 'Write the line down first, even just a few words of it.';
      text.setAttribute('aria-invalid', 'true');
      text.setAttribute('aria-describedby', 'quote-wrong');
      text.focus();
      return;
    }
    // The title is kept in source too, so the quote remembers its book if the book is ever deleted.
    const book = store.get().books.find(b => b.id === pick.value);
    const item = { text: line, note: note.value.trim(), bookId: book ? book.id : null, source: book ? words(book.title) : source.value.trim() };
    const ok = old ? store.update('quotes', old.id, item) : store.add('quotes', item);
    if (!ok) return toast('I could not save that. Your words are still here, so try again.');
    settled = true;
    s.close();
    toast(old ? 'Changed' : 'Tucked between the pages');
  };
  const remove = async () => {
    if (!await ask('Delete this quote?', 'The quote and your note beside it will be gone for good.', 'Delete')) return;
    if (!store.remove('quotes', old.id)) return toast('I could not delete that just now');
    settled = true;
    s.close();
    toast('Quote deleted');
  };

  const s = sheet({
    title: old ? 'Edit quote' : 'Add a quote',
    onClose: async () => {
      const now = { text: text.value, note: note.value, source: source.value, book: pick.value };
      if (settled || JSON.stringify(now) === was) return;
      if (!await ask('Close without saving?', 'What you just wrote has not been saved yet.', 'Let it go')) openQuote({ id, bookId, draft: now });
    },
    body: h('form', { class: 'quote-form', novalidate: true, onsubmit: save },
      h('label', {}, 'The quote', text), wrong,
      books.length ? h('label', {}, 'Which book?', pick) : null,
      other,
      h('label', {}, 'Your margin note (optional)', note),
      h('div', { class: 'row' },
        h('button', { class: 'btn', type: 'submit' }, old ? 'Save changes' : 'Keep it'),
        old ? h('button', { class: 'btn danger', type: 'button', onclick: remove }, 'Delete') : null)),
  });
}

function surprise(list) {
  let bag = [], shown = null;
  const place = h('div', { class: 'quote-stage', 'aria-live': 'polite' });
  const draw = () => {
    if (!bag.length) {
      bag = list.map(q => q.id);
      for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
      if (shown && bag.length > 1 && bag[bag.length - 1] === shown.id) bag.unshift(bag.pop());
    }
    shown = list.find(q => q.id === bag[bag.length - 1]);
    bag.pop();
    place.replaceChildren(scrap(shown, true));
  };
  draw();
  sheet({ title: 'A line you loved', body: [place, h('div', { class: 'row quote-center' },
    list.length > 1 ? h('button', { class: 'btn', onclick: draw }, 'Another') : null,
    h('button', { class: 'btn soft', onclick: () => copy(shown) }, 'Copy'))] });
}

const icon = d => h('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', class: 'quote-icon' }, h('path', { d }));
const ICON_COPY = 'M9 9h10v11H9zM15 9V4H5v11h4';
const ICON_EDIT = 'M4 20l1.200-4.500L16 4.7l3.300 3.300L8.500 18.800zM13.500 7.200l3.300 3.300';

function emptyPage() {
  return h('div', { class: 'quote-empty' },
    h('div', { class: 'quote-scrap quote-look-0 quote-mark-gold quote-tilt-0' },
      h('div', { class: 'quote-page quote-noted' },
        h('p', { class: 'quote-text' }, h('span', { class: 'quote-ink' }, 'The line that made you stop, put the book down and stare at the ceiling goes here.')),
        h('p', { class: 'quote-note' }, 'and your thoughts go here!'),
        h('footer', { class: 'quote-from' }, 'the book it came from'))),
    h('p', {}, 'Keep the lines you underline, with whatever you scribbled next to them.'),
    h('button', { class: 'btn', onclick: () => openQuote() }, 'Add your first quote'));
}

let chosen = ''; // filter, remembered while the app is open

export function mount(el) {
  const body = h('div');
  const add = h('button', { class: 'btn quote-add', onclick: () => openQuote() }, 'Add a quote');
  const lucky = h('button', { class: 'btn soft', onclick: () => surprise(visible()) }, 'Surprise me');
  const tools = h('div', { class: 'row quote-tools' }, add, lucky);
  const filter = h('select', { onchange: () => { chosen = filter.value; draw(); } });
  const filterRow = h('label', { class: 'quote-filter' }, 'Show quotes from', filter);
  const count = h('p', { class: 'dim' });
  el.append(h('h1', {}, 'Quotes'), count, tools, filterRow, body);

  const visible = () => newest(store.get().quotes).filter(q => !chosen || origin(q).key === chosen);

  function card(q) {
    const start = words(q.text).slice(0, 40);
    return h('li', { class: 'quote-item' }, scrap(q),
      h('div', { class: 'quote-acts' },
        h('button', { 'aria-label': 'Copy quote: ' + start, onclick: () => copy(q) }, icon(ICON_COPY), 'Copy'),
        h('button', { 'aria-label': 'Edit quote: ' + start, onclick: () => openQuote({ id: q.id }) }, icon(ICON_EDIT), 'Edit')));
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
    count.textContent = all.length === 1 ? 'One line worth keeping' : `${all.length} lines worth keeping`;
    body.replaceChildren(all.length ? h('ul', { class: 'quote-list', role: 'list' }, list.map(card)) : emptyPage());
  }
  draw();
  return store.subscribe(draw);
}

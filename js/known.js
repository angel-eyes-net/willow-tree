// What Willow knows about books: a list that comes with the app (data/library.js),
// and Open Library for the titles that list lacks. Both are optional: with neither,
// every function here still answers, just with nothing.
//
// Only a title and an author are ever sent, and only from learn().
import { store } from './store.js';

/** One letter per mood in data/library.js. The moods themselves are in data/chart.js. */
export const CODES = {
  s: 'slowburn', e: 'enemies', g: 'gothic', m: 'magic', a: 'academia', h: 'ache', w: 'wit', q: 'messy', t: 'tender',
  y: 'myth', x: 'mystery', d: 'dream', f: 'family', p: 'epic', v: 'fangs', r: 'heat',
};

/* ---------- comparing titles and authors ---------- */

const ODD = { ø: 'o', œ: 'oe', æ: 'ae', ß: 'ss', ł: 'l', đ: 'd', ð: 'd', þ: 'th', ı: 'i' };
const words = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[øœæßłđðþı]/g, c => ODD[c])
  .replace(/&/g, ' and ').replace(/['’‘`´]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const key = t => words(t).replace(/^(the|an?) (?=.)/, '');
const loose = k => k.replace(/ (the|an?)(?= )/g, ''); // "Interview with a Vampire"
const unbracket = t => String(t || '').replace(/\s*[([{][^)\]}]*[)\]}]/g, ' ').replace(/[\s,]*#\s*\d+\s*$/, '');
const SPLIT = /\s*[:;]\s+|\s+[-–—]+\s+|\s*—\s*|,\s+(?=or[,\s])/;
/** [before, after] a subtitle, or null when there is none. */
function halves(title) {
  const m = SPLIT.exec(title);
  return m && m.index > 0 ? [title.slice(0, m.index), title.slice(m.index + m[0].length)] : null;
}
const PLAIN_SUBTITLE = /^(a|an|the|or|being)\b|\b(novel|memoir|edition|story|stories|tale|play|poems)\b/i;

/** True when one letter was added, dropped, changed or swapped with its neighbour. */
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1)
    || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
/** Two title keys that differ by one likely slip. Careful: "The Mating Game" is not a misspelt "The Hating Game". */
function slip(a, b, sureOfAuthor) {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 8 || Math.abs(a.length - b.length) > 2) return false;
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
  const x = a.split(' '), y = b.split(' ');
  if (x.length !== y.length) return false;
  const off = x.map((w, i) => i).filter(i => x[i] !== y[i]);
  if (off.length !== 1) return false;
  const [v, w] = [x[off[0]], y[off[0]]];
  if (/\d/.test(v + w) || v[0] !== w[0] || Math.min(v.length, w.length) < 5) return false;
  if (!sureOfAuthor && (v === w + 's' || w === v + 's')) return false;
  return oneOff(v, w);
}

const people = a => String(a || '').split(/\s*(?:[,;/&]|\band\b|\bwith\b)\s*/i).map(words).filter(Boolean);
function samePerson(a, b) {
  if (a.replace(/ /g, '') === b.replace(/ /g, '')) return true;
  const x = a.replace(/ (jr|sr|ii|iii)$/, '').split(' '), y = b.replace(/ (jr|sr|ii|iii)$/, '').split(' ');
  if ([...x].sort().join() === [...y].sort().join()) return true;
  const p = x[x.length - 1], q = y[y.length - 1];
  if (p !== q && !(Math.min(p.length, q.length) > 4 && p[0] === q[0] && oneOff(p, q))) return false;
  return x.length < 2 || y.length < 2 || x[0][0] === y[0][0]; // Charlotte is not Emily
}
function sameAuthor(a, b) {
  const x = people(a), y = people(b);
  const whole = t => words(t).split(' ').sort().join(' '); // "Meyer, Stephenie"
  return whole(a) === whole(b) || x.some(p => y.some(q => samePerson(p, q)));
}

/* ---------- the list ---------- */

let library = null;
function open() {
  if (!library) {
    library = import('../data/library.js').then(m => read(m.LIBRARY));
    library.catch(() => { library = null; }); // try again another time
  }
  return library.catch(() => read(''));
}
function read(text) {
  const books = [], full = new Map(), heads = new Map();
  const put = (map, k, b) => { if (map.has(k)) map.get(k).push(b); else map.set(k, [b]); };
  for (const line of String(text || '').split('\n')) {
    const [title, author = '', codes = ''] = line.split('|').map(x => x.trim());
    const k = key(title);
    if (!k) continue;
    const b = { title, author, moods: [...new Set([...codes].map(c => CODES[c]).filter(Boolean))], key: k, loose: loose(k), all: ` ${k} ${words(author)}` };
    books.push(b);
    put(full, k, b);
    const cut = halves(title);
    if (cut && key(cut[0])) put(heads, key(cut[0]), b);
  }
  return { books, full, heads };
}
const tell = b => ({ title: b.title, author: b.author, moods: [...b.moods] });

const HERS = ['fangs', 'heat', 'magic', 'gothic', 'enemies'];
function match(lib, title, author) {
  const by = words(author);
  // Two books by one name and no author given: hers is more likely the one with fangs.
  const dark = b => b.moods.filter(m => HERS.includes(m)).length;
  const right = list => by ? (list || []).filter(b => !b.author || sameAuthor(author, b.author)) : [...(list || [])].sort((a, b) => dark(b) - dark(a));
  // She types "Fleabag" for "Fleabag: The Scriptures", but "Star Wars" is not "Star Wars: Lost Stars".
  const only = list => by ? list[0] : list.length === 1 && PLAIN_SUBTITLE.test(halves(list[0].title)[1]) ? list[0] : null;
  const bare = unbracket(title);
  const forms = [...new Set([key(title), key(bare)])].filter(Boolean);
  for (const k of forms) {
    const b = right(lib.full.get(k))[0] || only(right(lib.heads.get(k)));
    if (b) return b;
  }
  const cut = halves(bare);
  if (cut) {
    const [head, tail] = cut.map(key);
    // "Twilight: New Moon" is New Moon. "Emma: A Novel" is Emma.
    const b = (tail.includes(' ') && right(lib.full.get(tail))[0])
      || ((by || PLAIN_SUBTITLE.test(cut[1]) || head.split(' ').length > 3) && right(lib.full.get(head))[0]);
    if (b) return b;
  }
  const k = forms[forms.length - 1];
  if (!k || k.length < 7) return null;
  const near = right(lib.books.filter(b => slip(k, b.key, !!by) || (k.length > 9 && loose(k) === b.loose)));
  return new Set(near.map(b => b.key)).size === 1 ? near[0] : null;
}

/** The book by this name: {title, author, moods}, or null. Never a guess at a different book. */
export async function find(title, author) {
  const b = match(await open(), title, author);
  return b ? tell(b) : null;
}

/** Up to n books that match what she has typed so far, best first. */
export async function suggest(text, n = 5) {
  const lib = await open();
  const q = key(text);
  if (q.length < 2) return [];
  const parts = q.split(' ');
  let hits = [];
  for (const b of lib.books) {
    const rank = b.key === q ? 0 : b.key.startsWith(q) ? 1 : b.all.includes(' ' + q) ? 2
      : parts.length > 1 && parts.every(p => b.all.includes(' ' + p)) ? 3 : 9;
    if (rank < 9) hits.push([rank, b]);
  }
  if (!hits.length && q.length > 5) {
    hits = lib.books.filter(b => b.key[0] === q[0] && [0, 1, -1].some(d => oneOff(q, b.key.slice(0, q.length + d)))).map(b => [4, b]);
  }
  return hits.sort((a, b) => a[0] - b[0] || a[1].key.length - b[1].key.length).slice(0, n).map(x => tell(x[1]));
}

/* ---------- Open Library ---------- */

export const LEARNED = 'willow.learned'; // a cache that may be deleted at any time
const KEEP = 300;
const ASK_AGAIN = 30 * 864e5;
const PATIENCE = 5000;

// Library subjects are messy: only words that say something certain are listed.
const NOISE = /^nyt:|reading level|large type|criticism|in literature|bibliograph|study|architecture|revival|bats\b|tricks|conjuring/;
const SUBJECTS = [
  ['fangs', /\bvampir(e|es|ic|ism)\b|\bdracula\b/],
  ['enemies', /\b(enem(y|ies)|rivals?|hate)[- ]to[- ](lovers?|love)\b/],
  ['slowburn', /\bslow[- ]burn|\bcourtship\b|\bregency\b|\bforbidden love\b/],
  ['gothic', /\bgothic\b|\bghosts?\b|\bhaunted\b|\bhorror\b/],
  ['magic', /\bmagic\b|\bwitch(es|craft)?\b|\bwizards?\b|\bnecroman|\balchem(y|ists?)\b|\bdemons?\b|\boccult\b|\bdark fantasy\b/],
  ['academia', /\bdark academia\b|\bboarding schools?\b|\bcampus (novel|fiction|life)|\bcollege stories\b|\buniversities and colleges\b/],
  ['ache', /\bgrief\b|\bbereavement\b|\bheartbreak\b|\btraged(y|ies)\b|\bloss \(psychology\)|\bterminally ill\b/],
  ['wit', /\bhumou?r(ous)?\b|\bsatir(e|ical)\b|\bcomed(y|ies)\b|\bcomic (novel|fiction)|\bfunny\b/],
  ['messy', /\bantihero(ine)?s?\b|\bself-destructive|\bdysfunctional\b|\bmessy women\b|\bunlikeable\b/],
  ['tender', /\bfriendship\b|\bfirst loves?\b|\bkindness\b|\bfeel[- ]good\b|\bheartwarming\b|\bco[sz]y (fantasy|romance)\b/],
  ['myth', /\bmytholog|\bfairy tales?\b|\bfairies\b|\bfae\b|\bfolklore\b|\blegends?\b|\bgoddess(es)?\b/],
  ['mystery', /\bmyster(y|ies)\b|\bsecre(ts?|cy)\b|\bdetectives?\b|\bmissing persons\b|\bmurder\b/],
  ['dream', /\bdreams?\b|\bsurreal|\bmagic(al)? realism\b|\bdreamlike\b/],
  ['family', /\bfound family\b|\bfamil(y|ies) of choice\b|\bchosen famil(y|ies)\b/],
  ['epic', /\bepic\b|\bhigh fantasy\b|\bimaginary wars\b|\bquests?\b|\bsagas?\b/],
  ['heat', /\berotic|\bdark romance\b|\bsteamy\b|\bspicy\b|\bsmut\b|\bbdsm\b|\bdominance and submission\b/],
];
/** Moods for a list of library subjects, best supported first, five at most. */
export function fromSubjects(subjects) {
  const votes = {};
  for (const s of Array.isArray(subjects) ? subjects : []) {
    let t = typeof s === 'string' ? s.toLowerCase().replace(/_/g, ' ') : '';
    if (!t || NOISE.test(t)) continue;
    const dreamy = /\bmagic(al)? realism\b/.test(t);
    for (const [id, sign] of SUBJECTS) if (sign.test(t) && !(dreamy && id === 'magic')) votes[id] = (votes[id] || 0) + 1;
  }
  return Object.keys(votes).sort((a, b) => votes[b] - votes[a]).slice(0, 5);
}

function memory() {
  try {
    const all = JSON.parse(localStorage.getItem(LEARNED));
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  } catch (e) { return {}; }
}
function remember(k, answer) {
  const all = { ...memory(), [k]: { ...answer, at: Date.now() } };
  const kept = Object.entries(all).sort((a, b) => (b[1] && b[1].at || 0) - (a[1] && a[1].at || 0)).slice(0, KEEP);
  try { localStorage.setItem(LEARNED, JSON.stringify(Object.fromEntries(kept))); } catch (e) { /* no room: ask again some day */ }
}
/** undefined: never asked. null: asked, not found. */
function recall(k) {
  const had = memory()[k];
  if (!had || typeof had !== 'object') return undefined;
  if (Array.isArray(had.moods)) return { title: String(had.title || ''), author: String(had.author || ''), moods: had.moods.filter(m => Object.values(CODES).includes(m)) };
  return Date.now() - had.at < ASK_AGAIN ? null : undefined;
}

async function ask(title, author) {
  // Bare lower case words: colons, brackets and capital ORs mean something to a search engine.
  const tidy = t => t.toLowerCase().replace(/[^\p{L}\p{M}\p{N}'’]+/gu, ' ').trim().slice(0, 150);
  const q = `${tidy(unbracket(title)) || tidy(title)} ${tidy(author)}`.trim();
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), PATIENCE);
  try {
    const res = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&fields=title,author_name,subject&limit=5`,
      { signal: stop.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) return undefined;
    const { docs } = await res.json();
    return Array.isArray(docs) ? docs : undefined;
  } catch (e) { return undefined; } finally { clearTimeout(timer); }
}
function pick(docs, title, author) {
  const by = d => (Array.isArray(d.author_name) ? d.author_name : []).filter(a => typeof a === 'string').join(', ');
  const same = docs.filter(d => d && typeof d.title === 'string'
    && match(read(`${d.title.replace(/[|\n]/g, ' ')}||`), title)
    && (!words(author) || sameAuthor(author, by(d))));
  if (!same.length) return null;
  const first = same.find(d => key(d.title) === key(title)) || same[0];
  // The same book is often catalogued twice, once without subjects.
  const moods = same.filter(d => by(d) === by(first)).map(d => fromSubjects(d.subject)).find(m => m.length) || [];
  return { title: first.title, author: by(first), moods };
}

let queue = Promise.resolve();
/** Asks Open Library about a book the list lacks. {title, author, moods}, or null. */
export function learn(title, author = '') {
  title = String(title || ''); author = String(author || '');
  if (words(title).length < 2) return Promise.resolve(null);
  const k = `${key(title)}|${words(author)}`;
  const job = queue.then(async () => {
    const had = recall(k);
    if (had !== undefined) return had;
    if (match(await open(), title, author)) return null;
    if (store.get().settings.lookup === false || navigator.onLine === false) return null;
    const docs = await ask(title, author);
    if (!docs) return null; // no answer is not the same as not found
    const book = pick(docs, title, author);
    remember(k, book || {});
    return book;
  });
  queue = job.catch(() => {});
  return job.catch(() => null);
}

/**
 * Moods for [{title, author}], in the same order: [{title, moods, from}].
 * After `within` ms it answers with what it has; late answers are kept for next time.
 */
export async function moodsOf(books, within = 4000) {
  const out = books.map(b => ({ title: b.title, moods: [], from: null }));
  let late = false, timer;
  const unseen = typeof document !== 'undefined' && !!document.querySelector('.aside .note-deck'); // laid out ahead of time, see rehearse in ui.js: then nothing is sent
  const work = (async () => {
    const missing = [];
    let began = Date.now();
    for (const [i, b] of books.entries()) {
      if (Date.now() - began > 8) { await new Promise(ok => setTimeout(ok)); began = Date.now(); } // a full shelf takes a while: let the page breathe
      const hit = await find(b.title, b.author);
      if (late) return;
      if (hit) out[i] = { title: b.title, moods: hit.moods, from: 'list' };
      else missing.push(i);
    }
    for (const i of missing) {
      if (late || unseen) return;
      const hit = await learn(books[i].title, books[i].author);
      if (hit && !late) out[i] = { title: books[i].title, moods: hit.moods, from: 'online' };
    }
  })();
  await Promise.race([work.catch(() => {}), new Promise(done => { timer = setTimeout(done, within); })]);
  clearTimeout(timer);
  late = true;
  return out;
}

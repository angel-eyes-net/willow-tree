// Home: a willow at dusk, drawn like a plate in an old storybook. Every finished book is
// a leaf, every book in progress a catkin. The picture itself lives in js/scene.js; this
// file decides which book hangs where and lays the title and the buttons over it.
import { store } from './store.js';
import { h, sheet, hash } from './ui.js';
import { openBook, addBook } from './books.js';
import { openNote, hasUnseenNote } from './notes.js';
import { openSettings } from './settings.js';
import { createScene, sketch, plan, roomAt, bookLeaf, catkin } from './scene.js';
import { canvas, dress, picture, dice, ink, blob, wash, hatch, sprig, grain, LEAF, rgb, INK } from './ink.js';

/* ---------- which book grows where ---------- */

// A book keeps its place for good. This small note of places can always be worked
// out again from the books, so it is kept apart from her real data.
const PLACES = 'willow.places', EDITION = 2; // raise EDITION if the places in js/scene.js ever move
let places = {};
try { const was = JSON.parse(localStorage.getItem(PLACES)); if (was && was.v === EDITION && was.at) places = was.at; } catch (e) { /* worked out again below */ }

/** A place for every book, as {id: [place, how many hang there already]}. */
function settle(books, done) {
  const { slots, reach } = plan(), room = roomAt(done), next = {}, out = {}, fresh = [];
  reach(1 + Math.max(0, ...books.map(b => places[b.id] | 0)));
  const load = new Array(slots.length).fill(0);
  const take = (id, i) => { next[id] = i; out[id] = [i, load[i]++]; };
  for (const b of books) slots[places[b.id]] ? take(b.id, places[b.id]) : fresh.push(b);
  for (const b of fresh) {
    // Places are listed so that each is far from those before it: the first free one is the airiest.
    let i = load.findIndex((n, k) => !n && k < room);
    if (i < 0) { reach(Infinity); while (load.length < slots.length) load.push(0); i = load.indexOf(0); }
    if (i < 0) i = load.indexOf(Math.min(...load));
    take(b.id, i);
  }
  if (fresh.length || Object.keys(places).length !== books.length) {
    places = next;
    try { localStorage.setItem(PLACES, JSON.stringify({ v: EDITION, at: places })); } catch (e) { /* places still hold until she closes the app */ }
  }
  return out;
}

/* ---------- small drawings around the picture ---------- */

const drawings = new Map(); // kept, so they are not drawn again each time she comes home
/** A drawing laid under or over an element, reaching `pad` beyond it. */
function drawOn(host, name, w, hh, pad, draw) {
  const id = [name, w, hh, window.devicePixelRatio].join();
  if (drawings.has(id)) { host.prepend(drawings.get(id)); return drawings.get(id); }
  const [e, c] = canvas(w + pad * 2, hh + pad * 2); drawings.set(id, e);
  e.style.cssText += `;position:absolute;left:${-pad}px;top:${-pad}px;width:${w + pad * 2}px;height:${hh + pad * 2}px;pointer-events:none`;
  e.setAttribute('aria-hidden', 'true');
  c.save(); c.translate(pad, pad); draw(c); c.restore(); grain(c, .8);
  host.prepend(e);
  return e;
}
const greens = (r, a, b) => ({ col: () => LEAF(r.in(a, b)) });

/** The paper plaque behind "Add a book". */
function plaque(c, w, hh) {
  const r = dice(9), side = (k, y0) => Array.from({ length: 15 }, (_, i) => [10 + (w - 20) * i / 14, y0 + k * (1.6 * Math.sin(i / 14 * Math.PI) + r.pm(.5))]);
  const S = [...side(-1, 2), [w - 5, 6], [w - 8, 11], [w + 1, hh * .5], [w - 8, hh - 11], [w - 5, hh - 6], ...side(1, hh - 2).reverse(), [5, hh - 6], [8, hh - 11], [-1, hh * .5], [8, 11], [5, 6]];
  c.fillStyle = 'rgba(6,18,20,.3)';
  for (let i = 1; i < 5; i++) { c.save(); c.translate(1, i * 1.3); blob(c, S, 1); c.fill(); c.restore(); }
  blob(c, S, .8); c.fillStyle = '#e3dcae'; c.fill();
  c.save(); blob(c, S, .8); c.clip();
  for (let i = 0; i < 26; i++) { const x = r.in(0, w), y = r.in(0, hh); wash(c, [[x - r.in(8, 34), y], [x, y - r.in(3, 12)], [x + r.in(8, 34), y], [x, y + r.in(3, 12)]], r() < .5 ? [178, 188, 128] : r() < .5 ? [246, 236, 200] : [212, 194, 142], .2, 2, 3, r); }
  c.fillStyle = 'rgba(96,112,56,.35)';
  for (const k of [0, 1]) { blob(c, [[0, hh - 7 + k * 3], [w * .3, hh - 5 + k * 3], [w * .7, hh - 6 + k * 3], [w, hh - 9 + k * 3], [w, hh + 6], [0, hh + 6]], 2); c.fill(); }
  c.fillStyle = 'rgba(60,66,30,.8)'; hatch(c, r, 12, hh - 9, w - 28, 5, 50, .9, 4, .4); c.restore();
  ink(c, [...S, S[0]], 1.5, INK, .7, .7);
  const inner = S.map(p => [w / 2 + (p[0] - w / 2) * .952, hh / 2 + (p[1] - hh / 2) * .83]);
  ink(c, [...inner, inner[0]], .55, INK, .7, .7);
  sprig(c, r, [[34, hh * .64], [26, hh * .56], [18, hh * .42], [13, hh * .34]], 7, 8, greens(r, .3, .6));
  sprig(c, r, [[w - 34, hh * .64], [w - 26, hh * .56], [w - 18, hh * .42], [w - 13, hh * .34]], 7, 8, greens(r, .3, .6));
}
/** The firefly that carries a note: a small winged thing round a big light. */
function firefly(c, bright) {
  const k0 = bright ? 1 : .55, g = c.createRadialGradient(16, 25, 0, 16, 25, bright ? 40 : 26);
  g.addColorStop(0, `rgba(255,240,170,${.95 * k0})`); g.addColorStop(.16, `rgba(255,220,120,${.5 * k0})`); g.addColorStop(.5, `rgba(240,200,100,${.14 * k0})`); g.addColorStop(1, 'rgba(240,200,100,0)');
  c.fillStyle = g; c.fillRect(-30, -20, 92, 92);
  for (const k of [-1, 1]) for (const [a, b, l] of [[7, -9, 15], [9, -1, 13]]) {
    const P = [[16, 14], [16 + k * a, 14 + b], [16 + k * l, 13 + b * .5], [16 + k * a, 17 + b * .1]];
    blob(c, P); c.fillStyle = 'rgba(246,238,204,.62)'; c.fill(); ink(c, [...P, P[0]], .7, '#3a2818', .7, .7); ink(c, [P[0], [16 + k * a, 15 + b * .5], P[2]], .4, '#3a2818');
  }
  const B = [[16, 16], [19.4, 21], [18.6, 28], [16, 32], [13.4, 28], [12.6, 21]];
  blob(c, B); c.fillStyle = bright ? '#fff2a8' : '#e2c777'; c.fill(); ink(c, [...B, B[0]], .9, '#6b4a1c', .8, .8);
  for (const y of [21, 24.4, 27.6]) ink(c, [[13, y], [16, y + .9], [19, y]], .6, '#8a6424');
  ink(c, [[16, 8.6], [16, 12], [16, 17]], 5, '#3a2415', .7, .8); ink(c, [[15.4, 9], [13, 5], [10, 3.6]], .7, '#3a2415'); ink(c, [[16.6, 9], [19, 5], [22, 3.6]], .7, '#3a2415');
}
function sliders(c) {
  const C = '#f3e6c2';
  for (const [y, x] of [[9, 18], [19, 9]]) {
    const K = [[x - 3.6, y], [x, y - 3.8], [x + 3.6, y], [x, y + 3.6]];
    ink(c, [[2, y], [14, y - .5], [26, y + .4]], 1.5, C, .8, .5); blob(c, K); c.fillStyle = '#25474a'; c.fill(); ink(c, [...K, K[0]], 1.4, C, .8, .8);
  }
}

/* ---------- words ---------- */

function words(leaves, buds) {
  if (leaves === 1) return 'Your first leaf!';
  if (leaves) return `${leaves} leaves so far`;
  if (buds) return buds === 1 ? '1 book on the way' : `${buds} books on the way`;
  return 'No leaves yet';
}

function openList() {
  const all = store.get().books;
  const done = all.filter(b => b.status === 'finished').sort((a, b) => String(b.finishedOn || '').localeCompare(String(a.finishedOn || '')));
  const now = all.filter(b => b.status === 'reading');
  let s;
  // a handful of pressed leaves, shared by all the rows
  const leaf = b => {
    const kind = b.status === 'reading' ? 'bud' : b.rating >= 5 ? 'rose' : 'leaf', k = hash(b.id) % (kind === 'bud' ? 2 : 5);
    const url = picture(`tree:${kind}${k}`, 30, 40, (c, w, hh, r) => kind === 'bud' ? catkin(c, r, 15, 21, 28, r.pm(.25), 0) : bookLeaf(c, r, 15, 20, 33, Math.PI / 2 + r.pm(.35), kind === 'rose', 0), k + 3);
    return h('i', { style: `background-image:url(${url})`, 'aria-hidden': 'true' });
  };
  const row = (b, i) => dress(h('li', {}, h('button', { class: 'tree-row', onclick: () => { s.close(); openBook(b.id); } }, leaf(b),
    h('span', {}, b.title || 'Untitled', b.author ? h('small', {}, b.author) : null))), 'under', { seed: 1 + i % 3 });
  s = sheet({ title: 'On your willow', body: [
    now.length ? [h('h3', { class: 'tree-kind' }, 'Still reading'), h('ul', { class: 'tree-list' }, now.map(row))] : [],
    done.length ? [h('h3', { class: 'tree-kind' }, 'Leaves'), done.some(b => b.rating >= 5) ? h('p', { class: 'dim tree-tip' }, 'Your five star books are pink.') : null, h('ul', { class: 'tree-list' }, done.map(row))] : [],
  ].flat().filter(Boolean) });
}

/* ---------- the view ---------- */

const doneIds = () => new Set(store.get().books.filter(b => b.status === 'finished').map(b => b.id));
let greeted = doneIds(); // finished books whose leaf has already opened on screen
let kept = null;         // the finished picture, { key, scene }, so coming home is instant
const OVER = 28;         // the picture runs on beneath the torn edge of the tab bar

let done1; const wet = new Promise(ok => { done1 = ok; });
/** Resolves when the picture has been painted for the first time. */
export const painted = () => wet;

export function mount(el, { shown, change }) {
  let timer = 0, waiting = 0, next = null, nextKey = '', first = null;
  const art = h('div', { class: 'tree-art' });
  const count = h('div', { class: 'tree-count' });
  const flyHint = h('span', { class: 'tree-hint' }), body = h('i', {});
  const fly = h('button', { class: 'tree-fly', onclick: () => { openNote(); note(); } }, body, flyHint);
  const twig = h('div', { class: 'tree-twig' });
  const title = h('div', { class: 'tree-title' }, h('h1', {}, 'Willow'), twig, count);
  const set = h('button', { class: 'tree-set', 'aria-label': 'Settings', onclick: () => openSettings() });
  const add = h('button', { class: 'tree-add', onclick: () => addBook() }, h('span', {}, 'Add a book'));
  const scene = h('div', { class: 'tree-scene' }, art, h('header', { class: 'tree-top' }, title, set), fly, add);
  el.append(scene);

  function note() {
    const fresh = !!hasUnseenNote();
    fly.classList.toggle('tree-bright', fresh);
    flyHint.textContent = fresh ? 'a note for you' : 'today\u2019s note';
    fly.setAttribute('aria-label', fresh ? 'A firefly with a new note for you' : 'A firefly with today\u2019s note');
  }

  const size = () => {
    const w = scene.clientWidth, hh = scene.clientHeight; if (!w || !hh) return null;
    const head = Math.round(title.offsetTop + title.offsetHeight) + (hh < 640 ? 12 : 4);
    return { w, h: hh, over: OVER, head, key: [w, hh, head, window.devicePixelRatio].join() };
  };
  /** Set the firefly by the far end of the island, always clear of the plaque, which is cut to its size here. */
  function place(s, z) {
    const aw = add.offsetWidth, ah = add.offsetHeight, now = drawOn(add, 'add', aw, ah, 12, c => plaque(c, aw, ah));
    add.querySelectorAll('canvas').forEach(c => { if (c !== now) c.remove(); });
    const [x, y] = s.toPx(z.h < 380 ? 436 : 340, z.h < 380 ? 640 : 652);
    fly.style.left = Math.min(x, z.w - 62) + 'px';
    fly.style.top = Math.min(y, z.h < 380 ? y : add.offsetTop - 46) + 'px';
  }

  function draw(s = next || kept && kept.scene) {
    const books = store.get().books.filter(b => b.status === 'finished' || b.status === 'reading');
    const done = books.filter(b => b.status === 'finished').length, where = s && settle(books, done);
    let shy = 0; // a whole library arriving at once opens a dozen leaves; the rest are simply there
    if (s) s.show(books.map(b => {
      const [slot, nth] = where[b.id], leaf = b.status === 'finished';
      return { id: b.id, n: hash(b.id), kind: !leaf ? 'bud' : b.rating >= 5 ? 'rose' : 'leaf', slot, nth, fresh: leaf && !greeted.has(b.id) && shy++ < 12 };
    }), done);
    const text = words(done, books.length - done);
    if (count.textContent !== text || !count.firstChild) {
      const more = books.length ? h('i', {}) : null;
      count.replaceChildren(more ? h('button', { onclick: openList, 'aria-label': text + '. See them as a list' }, text, more) : h('p', {}, text));
      if (more) drawOn(more, 'more', 9, 12, 2, c => ink(c, [[2, 1.4], [6.8, 5.6], [2.4, 10.8]], 1.6, '#e9dcb4', .6, .5));
    }
    unfurl();
  }

  /** Open new leaves once the picture is there and any sheet has been put away, so she sees it happen. */
  function unfurl() {
    clearTimeout(timer);
    if (!shown()) return; // when she comes home
    if (next || !kept || !store.get().books.some(b => b.status === 'finished' && !greeted.has(b.id))) { if (kept && !next) greeted = doneIds(); return; }
    if (!kept.scene.ready || kept.scene.busy || document.querySelector('.shade')) { timer = setTimeout(unfurl, 200); return; }
    timer = setTimeout(() => { greeted = doneIds(); kept.scene.open(); }, 350);
  }

  const toss = f => { f.el.remove(); f.under.width = f.ghost.width = 0; };
  /** An iPhone short of memory may let go of a picture: paint it again. */
  function lost() { if (kept) { kept.scene.destroy(); kept = null; fit(); } }

  /** Puts a picture on the page. It only moves while she is there to see it. */
  const hang = s => { s.enter(art); if (!shown()) s.rest(); };
  /** Paint for the size of the screen, or bring back the picture we have. */
  function fit() {
    const z = size(); if (!z) return;
    if (next && nextKey === z.key) return;
    if (next) { next.destroy(); next = null; if (kept.key === z.key) kept.scene.el.style.transform = ''; }
    if (kept && kept.key === z.key) { kept.scene.el.style.transform = ''; hang(kept.scene); kept.scene.onlost = lost; place(kept.scene, z); return; }
    if (!kept) {
      // the wash first, then the slower work once it is on the screen
      if (first) toss(first);
      const f = first = sketch({ ...z, done: doneIds().size }); art.prepend(f.el); place(f, z);
      requestAnimationFrame(() => setTimeout(() => {
        if (first !== f) return;
        first = null; kept = { key: z.key, scene: createScene(z, f) }; kept.scene.onready = done1; hang(kept.scene); kept.scene.onlost = lost; draw();
      }));
      return;
    }
    const was = kept.scene, s = createScene({ ...z, done: doneIds().size });
    nextKey = z.key; hang(s); place(s, z);
    // turned or resized: the old picture stands in, stretched over the new one, until that is dry
    if (was.el.parentNode !== art) { hang(was); art.prepend(s.el); }
    was.el.style.transform = `scale(${z.w / parseFloat(was.el.style.width)},${(z.h + OVER) / parseFloat(was.el.style.height)})`;
    next = s; draw(s);
    s.onready = () => {
      if (next !== s) return;
      next = null; kept = { key: z.key, scene: s }; was.el.style.transition = 'opacity .5s'; was.el.style.opacity = 0; setTimeout(() => was.destroy(), 550); draw();
    };
  }

  art.addEventListener('click', e => {
    const s = next || kept && kept.scene; if (!s) return;
    const r = art.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    let near = null, far = 26; // a generous fingertip
    for (const p of s.places) {
      // how far the finger is from the leaf itself, stem to tip
      const u = p.x - x, v = p.y - y, t = Math.max(-1, Math.min(1, -(u * p.dx + v * p.dy) / (p.dx * p.dx + p.dy * p.dy))), d = Math.hypot(u + p.dx * t, v + p.dy * t); if (d < far) { near = p; far = d; }
    }
    if (near && far < 9 || !s.find(x, y) && near) openBook(near.id);
  });

  drawOn(twig, 'twig', 130, 16, 4, c => { const r = dice(31); sprig(c, r, [[2, 9], [30, 4], [66, 9], [100, 6], [126, 10]], 21, 9.5, { ...greens(r, .55, .95), line: '#cdbf8c' }); });
  drawOn(set, 'set', 28, 28, 0, sliders).style.cssText += ';left:8px;top:8px';
  drawOn(body, 'dim', 32, 44, 30, c => firefly(c, false)).className = 'tree-dim';
  drawOn(body, 'lit', 32, 44, 30, c => firefly(c, true)).className = 'tree-lit';

  note(); draw(null);
  fit(); if (kept) draw();
  store.subscribe(() => change(() => { draw(); note(); }));
  const watch = new ResizeObserver(() => {
    clearTimeout(waiting);
    const settled = () => { if (kept && document.querySelector('.shade')) { waiting = setTimeout(settled, 300); return; } fit(); };
    waiting = setTimeout(settled, 220); // a keyboard or a turning phone changes size many times
  });
  watch.observe(scene);
  document.addEventListener('visibilitychange', note); // a new day may bring a new note
  document.addEventListener('visibilitychange', wake);
  function wake() { if (!document.hidden && kept && !next && shown()) kept.scene.enter(art); }
  return {
    come() { note(); if (kept) kept.scene.enter(art); unfurl(); },
    rest() { clearTimeout(timer); if (kept) kept.scene.rest(); },
  };
}
/** Its sheet, laid out once unseen. */
export const rehearsals = [() => { if (store.get().books.some(b => b.status !== 'want')) openList(); }];
/** For tests: the picture on the wall. */
export const peek = () => kept && kept.scene;

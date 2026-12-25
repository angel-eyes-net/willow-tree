import { store } from './store.js';
import { toast, rehearse } from './ui.js';
import { layShared, tabStrip, ground, hurry, gliding, stir, calmNow, inPeace } from './ink.js';
import * as tree from './tree.js';
import * as books from './books.js';
import * as quotes from './quotes.js';
import * as stars from './stars.js';

/* ---------- four pages, side by side ---------- */
// Every page is a panel that scrolls by itself and stays alive once made, so going from one to the next only ever
// moves finished pictures. The one on the screen is at 0, its neighbours wait just outside, the rest are hidden.
const view = document.getElementById('view'), tabs = document.getElementById('tabs'), dusk = document.getElementById('ground');
const calmly = matchMedia('(prefers-reduced-motion: reduce)');
const panels = Object.entries({ tree, books, quotes, stars }).map(([name, { mount, warm }], i) => {
  const page = document.createElement('div'), el = document.createElement('section'); page.className = 'page view-' + name; el.className = 'panel panel-' + name; el.append(page); view.append(el);
  return { name, i, mount, warm, el, page, x: 0, on: null, made: null, due: new Set() };
});
let cur = null, wide = 0;        // the page she is on, or on her way to
let sliding = null, next = null; // the slide going on: { who, ends }, and a tab tapped that has to wait for it

/* A page can only be looked after while she is not looking at it, or before she gets there. */
function make(p) {
  if (!p.made) p.made = p.mount(p.page, {
    go, shown: () => p === cur && !sliding,
    /** Runs fn now if she is on this page, otherwise when all is calm, or just before she comes back. */
    change(fn) { if (p === cur && !sliding) return fn(); p.due.add(fn); calmNow().then(() => catchUp(p)); },
  }) || {};
}
const catchUp = p => { const all = [...p.due]; p.due.clear(); all.forEach(fn => fn()); };
/** Everything she will see of a page as it comes in, painted. Nearly always it was already. */
function ready(p) { const fresh = !p.made; if (p.i && !dusk.firstChild) ground(dusk, true); make(p); catchUp(p); if (p.made.hurry) p.made.hurry(); hurry(p.el); if (fresh) p.el.scrollTop = 0; }

const put = (p, x) => { p.x = x; p.el.style.transform = `translate3d(${x}px,0,0)`; };
const show = (p, on) => { if (p.on !== on) { p.on = on; p.el.classList.toggle('off', !on); } };
/** The dusk belongs to the inside pages: it lies still behind them, and comes and goes with their edge beside the tree. */
const duskAt = t => t > 0 ? t - wide : Math.max(0, t + wide);
const lay = () => { dusk.style.transform = `translate3d(${panels[0].on ? duskAt(panels[0].x) : 0}px,0,0)`; };
function mark(p = cur) { for (const b of tabs.querySelectorAll('button')) b.dataset.tab === p.name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }

/** Puts every page in its resting place. */
function settle() {
  if (sliding) sliding.moves.forEach(m => { m.onfinish = null; m.cancel(); }); // an iPhone that dozed off halfway may never finish them
  sliding = null; view.scrollLeft = 0;
  for (const p of panels) {
    const here = p === cur, was = p.here; p.here = here;
    put(p, (p.i - cur.i) * wide); show(p, here || !!p.made && p.i > 0 && Math.abs(p.i - cur.i) === 1); // the tree is fifty layers: it only comes out to be seen
    if (here) { p.el.removeAttribute('aria-hidden'); p.el.inert = false; } else { p.el.setAttribute('aria-hidden', 'true'); p.el.inert = true; }
    if (was && !here) { if (p.el.contains(document.activeElement)) document.activeElement.blur(); p.el.scrollTop = 0; if (p.made && p.made.rest) p.made.rest(); } // she comes back to the top of it
  }
  lay();
  if (cur.made.come) cur.made.come();
  if (next) { const n = next; next = null; go(n.name); }
}
/** Stops a slide where it is, so that something else can take over from there. */
function hold() {
  if (!sliding) return;
  const at = sliding.who.map(p => new DOMMatrixReadOnly(getComputedStyle(p.el).transform).m41);
  clearTimeout(sliding.ends); sliding.who.forEach((p, i) => { put(p, at[i]); }); sliding.moves.forEach(m => { m.onfinish = null; m.cancel(); }); lay(); sliding = null;
}
/** Slides to a page, both moving together edge to edge, from wherever they are now. speed: of the finger letting go, in px per ms. */
function slide(to, speed = 0) {
  const out = sliding ? sliding.who : panels.filter(p => p.on && Math.abs(p.x) < wide && (p === cur || p.x));
  if (!out.includes(to) && out.some(p => p.i > to.i) && out.some(p => p.i < to.i)) { next = to; mark(to); return; } // it lies between the two: after this one
  if (to !== cur) ready(to); hold(); next = null;
  const seen = out.filter(p => Math.abs(p.x) < wide || p === to);
  if (!seen.includes(to)) { const X = seen.map(p => p.x); put(to, to.i > seen[0].i ? Math.max(...X) + wide : Math.min(...X) - wide); seen.push(to); }
  cur = to; mark();
  for (const p of panels) show(p, seen.includes(p));
  const far = -to.x; lay();
  if (!far || calmly.matches || !to.el.animate) { settle(); if (far && calmly.matches && to.el.animate) to.el.animate([{ opacity: 0 }, { opacity: 1 }], 140); return; }
  const near = Math.min(1, Math.abs(far) / wide), v = Math.max(0, speed * Math.sign(far));
  const ms = v || near < 1 ? Math.round(Math.max(170, Math.min(350, 350 * Math.sqrt(near), v > .5 ? 2.6 * Math.abs(far) / v : 350))) : 350;
  const how = { duration: ms, easing: v ? `cubic-bezier(.3,${Math.max(.55, Math.min(1, .3 * v * ms / Math.abs(far))).toFixed(2)},.4,1)` : 'cubic-bezier(.25,.7,.25,1)' };
  const t = v => ({ transform: `translate3d(${v}px,0,0)` }), moves = seen.map(p => { const x = p.x; put(p, x + far); return p.el.animate([t(x), t(x + far)], how); });
  const T = panels[0]; if (seen.includes(T)) { // the dusk keeps to the edge of the tree, and stops once it fills the screen
    const b = T.x, a = b - far, D = x => b > 0 || a > 0 && !b ? x - wide : Math.max(0, x + wide), K = [t(D(a))];
    if (a > -wide && b < -wide) K.push({ ...t(0), offset: (a + wide) / (a - b) }); K.push(t(D(b))); moves.push(dusk.animate(K, how)); }
  gliding(ms + 40);
  const mine = sliding = { who: seen, moves, ends: 0 }, over = () => { if (sliding === mine) { clearTimeout(mine.ends); settle(); } };
  moves[0].onfinish = over; mine.ends = setTimeout(over, ms + 120);
}
export function go(name) {
  const to = panels.find(p => p.name === name) || panels[0];
  if (!cur) { cur = to; make(to); mark(); settle(); return; }
  if (drag && drag.on) drag = null; // a tab wins from a finger still on the page
  if (to !== cur || cur.x && !sliding) return slide(to);
  next = null; mark();
  if (!sliding) { const smooth = !calmly.matches && to.el.scrollTop < 3000; to.el.scrollTo({ top: 0, behavior: smooth ? 'smooth' : 'auto' }); } // tapped the page she is on: up to the top
}
tabs.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) go(b.dataset.tab);
});

/* ---------- a finger on the page ---------- */
// The first few pixels decide: clearly sideways turns the page, anything else is left to the scrolling and never comes back.
const START = 8, SLANT = 1.4;
let drag = null, swiped = -1e4;
const mayPass = el => { // things that have a use for a sideways finger themselves
  for (; el && el !== view; el = el.parentElement) {
    if (el.matches('input,textarea,select,[contenteditable]')) return false;
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX) && !el.classList.contains('panel')) return false;
  }
  return !document.querySelector('.shade') && !(window.visualViewport && visualViewport.scale > 1.01);
};
const give = d => Math.sign(d) * (1 - 1 / (Math.abs(d) * .5 / wide + 1)) * wide * .6; // at the end of the row it only stretches a little
function release(d, end) {
  if (!d.on) return;
  const last = d.path[d.path.length - 1], from = d.path.find(q => last.t - q.t < 90) || last, v = end && end - last.t < 70 && last.t > from.t ? (last.x - from.x) / (last.t - from.t) : 0;
  const x = cur.x, side = x > 0 ? d.left : d.right, onward = Math.abs(v) > .2 ? v * x > 0 : Math.abs(x) > wide * .35;
  slide(side && x && onward ? side : cur, v);
}
/** A finger's events go to what it first touched. Should that be taken off the page meanwhile, they no longer pass by here. */
const astray = e => { if (!view.contains(e.currentTarget)) (e.type === 'touchmove' ? moved : lifted)(e); };
view.addEventListener('touchstart', e => {
  const was = drag; drag = null; if (was) release(was);
  if (e.touches.length > 1) return;
  const f = e.touches[0]; drag = { id: f.identifier, x0: f.clientX, y0: f.clientY, target: e.target, on: false, path: [{ x: f.clientX, t: e.timeStamp }] };
  for (const t of ['touchmove', 'touchend', 'touchcancel']) e.target.addEventListener(t, astray, { passive: false });
}, { passive: true });
function moved(e) {
  const d = drag; if (!d) return;
  const f = [...e.touches].find(q => q.identifier === d.id); if (!f || e.touches.length > 1) { drag = null; release(d); return; }
  const dx = f.clientX - d.x0, dy = f.clientY - d.y0;
  if (!d.on) {
    if (Math.abs(dx) < START && Math.abs(dy) < START) return;
    if (Math.abs(dx) < Math.abs(dy) * SLANT || !mayPass(d.target)) { drag = null; return; }
    hold(); next = null; mark();
    const beside = k => panels.filter(p => p !== cur && p.on && Math.abs(p.x) < wide && Math.sign(p.x - cur.x) === k)[0] || panels[cur.i + k];
    d.on = true; d.left = beside(-1); d.right = beside(1); d.from = cur.x; d.x0 += Math.sign(dx) * START;
    for (const p of [d.left, d.right]) if (p) { ready(p); show(p, true); }
    for (const p of panels) if (p !== cur && p !== d.left && p !== d.right) show(p, false);
  }
  if (e.cancelable) e.preventDefault(); swiped = performance.now(); gliding(120);
  let x = d.from + f.clientX - d.x0; if (x > 0 && !d.left || x < 0 && !d.right) x = give(x); x = Math.max(-wide, Math.min(wide, x));
  put(cur, x); if (d.left) put(d.left, x - wide); if (d.right) put(d.right, x + wide); lay();
  d.path.push({ x: f.clientX, t: e.timeStamp }); if (d.path.length > 12) d.path.shift();
}
function lifted(e) { const d = drag; drag = null; if (d) { if (d.on && e.cancelable) e.preventDefault(); release(d, e.type === 'touchend' ? e.timeStamp : 0); } }
view.addEventListener('touchmove', moved, { passive: false });
for (const t of ['touchend', 'touchcancel']) view.addEventListener(t, lifted, { passive: false });
view.addEventListener('click', e => { if (e.isTrusted && e.detail && performance.now() - swiped < 90) { e.preventDefault(); e.stopPropagation(); } }, true); // a swipe is not a tap

/* ---------- starting ---------- */
tabStrip(tabs); dusk.hidden = false; setTimeout(layShared); // the papers for sheets, once the tree is on its way
wide = view.clientWidth;
go('tree');
const first = document.getElementById('first'); // the blurred wash index.html shows until the tree has its own
if (first) first.remove();
new ResizeObserver(() => tabStrip(tabs)).observe(tabs); // an iPhone may only say later how much room its foot needs
new ResizeObserver(() => { if (view.clientWidth === wide || !view.clientWidth) return; wide = view.clientWidth; drag = null; if (sliding) hold(); settle(); }).observe(view);
// The other pages are made ready one by one, before she asks for them.
(async () => {
  await Promise.race([new Promise(ok => setTimeout(ok, 6000)), tree.painted()]);
  await calmNow(); if (!dusk.firstChild) await ground(dusk);
  for (const p of panels) if (!p.made) { if (p.warm) await inPeace(p.warm()); await calmNow(); if (!p.made) { make(p); if (!sliding && !drag) settle(); } }
  for (const open of [tree, books, quotes, stars].flatMap(m => m.rehearsals)) await rehearse(open);
})();
let turned;
addEventListener('resize', () => { stir(200); clearTimeout(turned); turned = setTimeout(() => { layShared(); tabStrip(tabs); ground(dusk); }, 150); });

// A Home Screen app can stay asleep for days: start afresh after a long nap, so updates arrive.
let asleep = 0;
const canReload = () => navigator.onLine !== false || navigator.serviceWorker && navigator.serviceWorker.controller;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) asleep = Date.now();
  else if (asleep && Date.now() - asleep > 2 * 36e5 && canReload() && !document.querySelector('.shade')) location.reload();
});

if (store.isLocked()) toast('Something is wrong with your saved books. Open settings to make a backup.');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
// Safari can leave the page pushed up a little after the keyboard has gone: put it back.
const seen = window.visualViewport;
if (seen) seen.addEventListener('resize', () => setTimeout(() => {
  if (seen.scale < 1.01 && (seen.offsetTop > 1 || scrollY > 0) && seen.height > innerHeight - 2 && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) scrollTo(0, 0);
}, 300));

// Keeps the app on the phone. If the connection drops halfway, nothing is kept, so try again in a while.
if ('serviceWorker' in navigator) {
  let left = 4;
  const keep = () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    if (--left) setTimeout(() => { if (!navigator.serviceWorker.controller) keep(); }, 45000);
  };
  keep();
}
if (window.willowStarted) window.willowStarted();

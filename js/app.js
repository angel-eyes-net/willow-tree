import { store } from './store.js';
import { toast } from './ui.js';
import { layShared, tabStrip, ground } from './ink.js';
import * as tree from './tree.js';
import * as books from './books.js';
import * as quotes from './quotes.js';
import * as stars from './stars.js';

const views = { tree, books, quotes, stars };
const view = document.getElementById('view');
let leave = null;
const tabs = document.getElementById('tabs');
const dusk = document.getElementById('ground');
const draw = () => { tabStrip(tabs); if (view.className !== 'view-tree') ground(dusk); };

export function go(name) {
  if (!views[name]) name = 'tree';
  if (leave) leave();
  view.replaceChildren();
  view.className = 'view-' + name;
  dusk.hidden = name === 'tree'; // the tree brings its own sky
  draw();
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  leave = views[name].mount(view, { go }) || null;
  scrollTo(0, 0);
}
tabs.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) go(b.dataset.tab);
});
layShared();
go('tree');
const first = document.getElementById('first'); // the blurred wash index.html shows until the tree has its own
if (first) first.remove();
new ResizeObserver(() => tabStrip(tabs)).observe(tabs); // an iPhone may only say later how much room its foot needs
setTimeout(() => ground(dusk), 1500); // ready before she opens another section
let turned;
addEventListener('resize', () => { clearTimeout(turned); turned = setTimeout(() => { layShared(); draw(); }, 150); });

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
  if (seen.scale < 1.01 && seen.offsetTop > 1 && seen.height > innerHeight - 2 && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) scrollTo(0, scrollY);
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

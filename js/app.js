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
setTimeout(() => ground(dusk), 1500); // ready before she opens another section
let turned;
addEventListener('resize', () => { clearTimeout(turned); turned = setTimeout(() => { layShared(); draw(); }, 150); });

// A Home Screen app can stay asleep for days: start afresh after a long nap, so updates arrive.
let asleep = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) asleep = Date.now();
  else if (asleep && Date.now() - asleep > 2 * 36e5 && !document.querySelector('.shade')) location.reload();
});

if (store.isLocked()) toast('Something is wrong with your saved books. Open settings to make a backup.');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

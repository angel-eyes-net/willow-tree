import { store } from './store.js';
import { toast } from './ui.js';
import * as tree from './tree.js';
import * as books from './books.js';
import * as quotes from './quotes.js';
import * as stars from './stars.js';

const views = { tree, books, quotes, stars };
const view = document.getElementById('view');
let leave = null;

export function go(name) {
  if (!views[name]) name = 'tree';
  if (leave) leave();
  view.replaceChildren();
  view.className = 'view-' + name;
  document.querySelectorAll('#tabs button').forEach(b => b.dataset.tab === name ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  leave = views[name].mount(view, { go }) || null;
  scrollTo(0, 0);
}
document.getElementById('tabs').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) go(b.dataset.tab);
});
go('tree');

// A Home Screen app can stay asleep for days: start afresh after a long nap, so updates arrive.
let asleep = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) asleep = Date.now();
  else if (asleep && Date.now() - asleep > 2 * 36e5 && !document.querySelector('.shade')) location.reload();
});

if (store.isLocked()) toast('Your saved data needs a look. Open settings to back it up.');
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

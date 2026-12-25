// Small shared helpers. User text always goes in as text, never as HTML.
import { dress, dressControl, stir, unpainted, calmNow } from './ink.js';
const SVG = new Set(['svg', 'g', 'path', 'circle', 'ellipse', 'line', 'rect', 'defs', 'linearGradient', 'radialGradient', 'stop', 'use', 'text', 'title', 'clipPath', 'mask', 'filter']);
/** h('button', {class:'btn', onclick:fn}, 'Save') creates an element (HTML or SVG). */
export function h(tag, props = {}, ...kids) {
  const el = SVG.has(tag) ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false));
  if (el.style && !SVG.has(tag)) dressControl(el); // buttons, fields and rules are drawn, see js/ink.js
  return el;
}
// An impatient second tap must not land on whatever a sheet uncovers or puts in the same place.
let tap = null, spent = null;
const settle = () => { spent = tap && performance.now() - tap.at < 900 ? { x: tap.x, y: tap.y, until: performance.now() + 380 } : null; };
for (const type of ['touchend', 'mousedown', 'click']) document.addEventListener(type, e => {
  const p = e.changedTouches ? e.changedTouches[0] : e;
  if (!e.isTrusted || !p || (type !== 'touchend' && !e.detail)) return; // made by a key, not a finger
  if (spent && performance.now() > spent.until + 1500) spent = null; // whatever the event's own clock says
  if (spent && e.timeStamp < spent.until && Math.hypot(p.clientX - spent.x, p.clientY - spent.y) < 30) { if (e.cancelable) e.preventDefault(); e.stopPropagation(); return; }
  if (type === 'click') tap = { x: p.clientX, y: p.clientY, at: performance.now() };
}, { capture: true, passive: false });
let rehearsal = null, practice = null; // the sheet being made up now, and the one lying unseen
const enough = () => { const p = practice; practice = null; if (p) { p.host.remove(); if (p.onClose) p.onClose(); } };
/** Opens a sheet unseen and waits until its papers are painted, so that the real one opens at once. open() must call sheet() itself. */
export async function rehearse(open) {
  await calmNow(); if (practice || document.querySelector('.shade')) return;
  const mine = rehearsal = {}; try { open(); } catch (e) { console.error(e); } rehearsal = null;
  if (!mine.host) return; practice = mine;
  for (let i = 0; i < 80; i++) { await new Promise(ok => setTimeout(ok, 150)); if (practice !== mine || i && !unpainted(mine.host)) break; }
  if (practice === mine) enough();
}
/** Bottom sheet. Returns { close }. body is a node or array of nodes. */
export function sheet({ title, body, onClose }) {
  if (rehearsal) {
    const head = h('header', {}, h('h2', {}, title), h('button', { class: 'x' }, '×')); dress(head, 'under');
    const host = h('div', { class: 'aside', 'aria-hidden': 'true' }, h('div', { class: 'sheet-page' }, h('section', { class: 'sheet' }, head, body)));
    Object.assign(rehearsal, { host, onClose }); document.body.append(host); return { close() {} };
  }
  enough(); // the real thing
  const back = document.activeElement;
  let open = true;
  const close = () => {
    if (!open) return;
    open = false;
    shade.remove();
    settle();
    document.removeEventListener('keydown', onKey);
    if (!document.querySelector('.shade')) document.body.style.overflow = '';
    if (back && back.isConnected) back.focus({ preventScroll: true });
    if (onClose) onClose();
  };
  const head = h('header', {}, h('h2', {}, title), h('button', { class: 'x', 'aria-label': 'Close', onclick: close }, '×'));
  const panel = h('section', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, head, body);
  dress(head, 'under');
  const shade = h('div', { class: 'shade', onclick: e => { if (e.target === shade) close(); } }, h('div', { class: 'sheet-page' }, panel)); // the page keeps still while its words scroll
  const onKey = e => {
    if (document.getElementById('layer').lastElementChild !== shade) return;
    if (e.key === 'Escape') close();
    if (e.key === 'Tab') {
      const f = [...panel.querySelectorAll('button,input,textarea,select,summary,a[href]')].filter(x => !x.disabled && x.getClientRects().length && (x.matches('summary') || !x.closest('details:not([open])')));
      if (e.shiftKey && (document.activeElement === f[0] || document.activeElement === panel)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener('keydown', onKey);
  document.body.style.overflow = 'hidden';
  document.getElementById('toast').replaceChildren();
  document.getElementById('layer').append(shade);
  stir(300);
  settle();
  panel.focus({ preventScroll: true });
  return { close };
}
/** Resolves true if she confirms. */
export const ask = (title, text, yes = 'Yes') => new Promise(done => {
  let answer = false;
  const s = sheet({ title, onClose: () => done(answer), body: [h('p', {}, text), h('div', { class: 'row' },
    h('button', { class: 'btn danger', onclick: () => { answer = true; s.close(); } }, yes),
    h('button', { class: 'btn soft', onclick: () => s.close() }, 'Never mind'))] });
});
let timer;
export function toast(text) {
  const t = document.getElementById('toast');
  t.className = document.querySelector('.shade') ? 'up' : ''; // over a sheet, keep clear of its buttons
  t.replaceChildren(dress(h('span', {}, String(text).replace(/'/g, '’')), 'slip'));
  clearTimeout(timer);
  timer = setTimeout(() => t.replaceChildren(), 2800);
}
/** Today in her own time zone, YYYY-MM-DD. */
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Stable number from text, for repeatable "random" picks. */
export function hash(text) { let n = 2166136261; for (const c of String(text)) n = Math.imul(n ^ c.codePointAt(0), 16777619); return n >>> 0; }

// A note from the firefly: one a day, all of them before any repeats.
import { store } from './store.js';
import { h, sheet, today, hash } from './ui.js';
import { NOTES } from '../data/notes.js';
import { calmNow, dress, picture, forget, sprig, ring, shape, C } from './ink.js';
import { paintDusk, paintFirefly, paintString, letterPart, sealHalf } from './cardart.js';

// The words are the id, so whoever edits the list never has to number anything.
const notes = NOTES.map(n => typeof n === 'string' ? { text: n } : n).map(n => ({ ...n, id: 'n' + hash(n.text).toString(36) }));
const byId = id => notes.find(n => n.id === id);
const curly = t => t.replace(/'/g, '’');

let kept = null; // today's note when it could not be saved, so she still gets one a day
const last = () => kept || store.get().settings.noteToday || {};
const opened = date => (last().date === date ? byId(last().id) : null);

export const hasUnseenNote = () => !opened(today());

function pick(now) {
  const date = today(now);
  const order = list => [...list].sort((a, b) => hash(date + a.id) - hash(date + b.id));
  let seen = store.get().notesSeen.filter(byId); // forget notes that have left the list
  const first = notes.find(n => n.first);
  if (first && !store.get().notesSeen.length && !last().id) return { note: first, seen };
  const special = notes.filter(n => n.on === date.slice(5));
  if (special.length) return { note: order(special)[0], seen };

  const hour = now.getHours();
  const time = hour >= 5 && hour < 12 ? 'morning' : hour >= 18 || hour < 5 ? 'evening' : null;
  const fits = notes.filter(n => !n.on && !n.first && (!n.time || n.time === time));
  let fresh = fits.filter(n => !seen.includes(n.id));
  if (!fresh.length) { // a full round: start again, but not with the most recent one
    seen = seen.filter(id => !fits.some(n => n.id === id));
    fresh = fits.length > 1 ? fits.filter(n => n.id !== last().id) : fits;
  }
  return { note: order(fresh)[0], seen };
}

function markOpened(note, seen, date) {
  kept = { date, id: note.id };
  const saved = store.set('settings', { ...store.get().settings, noteToday: kept });
  if (!saved) return;
  kept = null;
  store.set('notesSeen', [...new Set([...seen, note.id])]);
}

/** A drawing as an element of its own, hidden from readers. */
const drawn = (cls, w, h_, draw) => h('span', { class: cls, 'aria-hidden': 'true', style: `width:${w}px;height:${h_}px;background-image:url(${picture('notes:' + cls, w, h_, draw)})` });
const flourish = (c, w, h_, r) => {
  for (const k of [-1, 1]) sprig(c, r, [[w / 2 + k * 5, 20], [w / 2 + k * 18, 14], [w / 2 + k * 32, 19], [w / 2 + k * 46, 13]], 9, 12);
  shape(c, r, ring(w / 2, 19, 3, 3.2, 7, 0, r, 0.1), C.rose, 0.9);
};

/** Folds a letter. paint() does its next bit of painting and says whether there is more. */
function fold(note, before, now) {
  const jobs = [];
  const text = h('p', { class: 'note-text', tabindex: '-1' }, curly(note.text));
  const part = (cls, name, back, ...kids) => { const e = h('div', { class: cls }, ...kids); jobs.push(() => dress(e, letterPart(name, back), { key: 'notes:' + name + (back ? '-back' : ''), step: 4 })); return e; };
  const letter = h('div', { class: 'note-letter on-paper' + (before ? ' is-open' : '') },
    part('note-mid', 'mid', false, text),
    h('div', { class: 'note-flap note-low', 'aria-hidden': 'true' }, part('note-in', 'low', false, drawn('note-sprig', 110, 34, flourish)), part('note-out', 'low', true)),
    h('div', { class: 'note-flap note-top', 'aria-hidden': 'true' },
      part('note-in', 'top', false, now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
      h('div', { class: 'note-out' }, part('note-outer', 'top', true),
        h('span', { class: 'note-seal' }, [...[0, 1].map(side => drawn('note-half note-half-' + side, 64, 64, sealHalf(side))), drawn('note-half note-whole', 64, 64, sealHalf(null))]))),
    h('div', { class: 'note-fly', 'aria-hidden': 'true' }, drawn('note-string', 132, 40, paintString), drawn('note-firefly', 84, 84, paintFirefly)));
  const stage = h('div', { class: 'note-stage on-night' }, letter, h('p', { class: 'note-after dim' }, 'There’s a new one tomorrow.'));
  jobs.push(() => dress(stage, paintDusk, { key: 'notes:dusk', step: 8 }));
  // The flaps are as tall as it takes to meet in the middle, however long the note.
  const measure = () => letter.style.setProperty('--flap', Math.max(92, Math.ceil(text.parentNode.offsetHeight / 2) + 6) + 'px');
  return { note, before, date: today(now), wide: innerWidth, high: innerHeight, text, letter, stage, measure, paint: () => { const job = jobs.shift(); if (job) job(); return jobs.length > 0; } };
}
const faces = () => (document.fonts ? Promise.all([document.fonts.load('italic 25px Fell'), document.fonts.ready]).catch(() => {}) : Promise.resolve());
const tidyUp = () => { forget('notes:'); forget('own:notes:'); };

// Today's letter is folded and painted ahead, a little at a time and out of sight, so it opens the moment she taps.
let ready = null, desk = null;
const clear = () => { if (desk) desk.remove(); desk = ready = null; };
async function prepare() {
  await faces();
  if (ready || document.querySelector('.shade') || !hasUnseenNote()) return;
  const now = new Date(), { note } = pick(now);
  if (!note) return;
  try {
    const mine = ready = fold(note, null, now);
    desk = h('div', { class: 'note-desk', 'aria-hidden': 'true' }, mine.stage);
    document.body.append(desk);
    mine.measure();
    const step = () => { if (ready === mine && desk && mine.paint()) calmNow().then(step); };
    calmNow().then(step);
  } catch (e) { console.error(e); clear(); } // then it is made when she taps
}
setTimeout(prepare, 1900); // after the tree has settled

export function openNote() {
  const now = new Date(), date = today(now);
  const before = opened(date);
  const { note, seen } = before ? { note: before } : pick(now);
  if (!note) return;

  const fits = ready && !before && ready.note === note && ready.date === date && ready.wide === innerWidth && ready.high === innerHeight;
  const made = fits ? ready : fold(note, before, now), { text, letter, stage, measure } = made;
  clear();

  if (!before) {
    const unfold = h('button', { class: 'note-unfold', onclick: () => {
      letter.classList.add('is-open');
      text.focus({ preventScroll: true });
      unfold.remove();
      markOpened(note, seen, date);
    } }, h('span', {}, 'Tap to unfold'));
    letter.append(unfold);
  }
  sheet({ title: 'A firefly brought this', body: stage, onClose: tidyUp });
  measure();
  while (made.paint());
  faces().then(measure);
}

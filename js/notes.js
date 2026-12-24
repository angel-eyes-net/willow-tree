// A note from the firefly: one a day, all of them before any repeats.
import { store } from './store.js';
import { h, sheet, today, hash } from './ui.js';
import { NOTES } from '../data/notes.js';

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
  const special = notes.filter(n => n.on === date.slice(5));
  let seen = store.get().notesSeen.filter(byId); // forget notes that have left the list
  if (special.length) return { note: order(special)[0], seen };

  const hour = now.getHours();
  const time = hour >= 5 && hour < 12 ? 'morning' : hour >= 18 || hour < 5 ? 'evening' : null;
  const fits = notes.filter(n => !n.on && (!n.time || n.time === time));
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

const sprig = () => h('svg', { class: 'note-sprig', viewBox: '0 0 60 24', 'aria-hidden': 'true' },
  h('path', { d: 'M4 14C18 8 38 8 56 12M14 11c0-5 4-8 8-8 0 5-3 8-8 8zM24 10c3 5 7 7 12 6-2-5-6-7-12-6zM35 9.500c1-5 5-7 9-6-1 4-4 6-9 6z' }));

export function openNote() {
  const now = new Date(), date = today(now);
  const before = opened(date);
  const { note, seen } = before ? { note: before } : pick(now);
  if (!note) return;

  const text = h('p', { class: 'note-text', tabindex: '-1' }, curly(note.text));
  const letter = h('div', { class: 'note-letter' + (before ? ' is-open' : '') },
    h('div', { class: 'note-mid' }, text),
    h('div', { class: 'note-flap note-low', 'aria-hidden': 'true' }, h('div', { class: 'note-in' }, sprig()), h('div', { class: 'note-out' })),
    h('div', { class: 'note-flap note-top', 'aria-hidden': 'true' },
      h('div', { class: 'note-in' }, now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })),
      h('div', { class: 'note-out' }, h('span', { class: 'note-seal' },
        h('svg', { viewBox: '0 0 24 24' }, h('path', { d: 'M12 20V9M12 9C9 4 5 7 5 14M12 9c3-5 7-2 7 5M12 10c-2-2-3 1-3 7M12 10c2-2 3 1 3 7' }))))));

  if (!before) {
    const unfold = h('button', { class: 'note-unfold', onclick: () => {
      markOpened(note, seen, date);
      letter.classList.add('is-open');
      text.focus({ preventScroll: true });
      unfold.remove();
    } }, h('span', {}, 'Tap to unfold'));
    letter.append(unfold);
  }
  sheet({ title: 'A firefly brought this', body: h('div', { class: 'note-stage' }, letter,
    h('p', { class: 'note-after dim' }, 'There’s a new one tomorrow.')) });
}

// All of her data lives here, on her phone, under one localStorage key.
// RULE FOR FUTURE UPDATES: never rename KEY. When the shape changes, raise
// VERSION and add a step to MIGRATIONS; never drop fields you don't recognise.
export const KEY = 'willow.data';
export const VERSION = 1;

const MIGRATIONS = {
  // 1: old => ({ ...old, v: 2, newField: [] }),
};
const blank = () => ({ v: VERSION, books: [], quotes: [], chart: null, card: null, notesSeen: [], settings: {} });
const isObj = x => x !== null && typeof x === 'object' && !Array.isArray(x);

function upgrade(raw) {
  if (!isObj(raw)) throw new Error('Not a Willow backup');
  let d = raw;
  while ((d.v || 1) < VERSION) d = MIGRATIONS[d.v || 1](d);
  const out = { ...blank(), ...d };
  for (const k of ['books', 'quotes']) {
    if (!Array.isArray(out[k])) throw new Error('Not a Willow backup');
    out[k] = out[k].filter(x => isObj(x) && typeof x.id === 'string');
  }
  if (!Array.isArray(out.notesSeen)) out.notesSeen = [];
  if (!isObj(out.settings)) out.settings = {};
  return out;
}

let state = blank();
let locked = false; // true when stored data could not be read: never overwrite it
const subs = new Set();
try {
  const text = localStorage.getItem(KEY);
  if (text) state = upgrade(JSON.parse(text));
} catch (e) {
  locked = true;
  console.error('Willow could not read its saved data', e);
}

function commit(next) {
  if (locked) return false;
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch (e) { console.error(e); return false; }
  state = next;
  subs.forEach(f => f(state));
  return true;
}
// Another window may have saved since this one loaded: pick its changes up.
function reread() {
  try {
    const text = localStorage.getItem(KEY);
    if (!text || text === JSON.stringify(state)) return;
    state = upgrade(JSON.parse(text)); locked = false;
  } catch (e) { locked = true; return; }
  subs.forEach(f => f(state));
}
if (typeof window !== 'undefined') {
  addEventListener('storage', e => { if (e.key === KEY) reread(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) reread(); });
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const store = {
  /** Current state. Treat as read-only. */
  get: () => state,
  isLocked: () => locked,
  /** Add to 'books' or 'quotes'. Returns the saved item, or null if saving failed. */
  add(coll, item) {
    const saved = { ...item, id: uid(), addedAt: new Date().toISOString() };
    return commit({ ...state, [coll]: [...state[coll], saved] }) ? saved : null;
  },
  update: (coll, id, patch) => commit({ ...state, [coll]: state[coll].map(x => x.id === id ? { ...x, ...patch, id } : x) }),
  remove: (coll, id) => commit({ ...state, [coll]: state[coll].filter(x => x.id !== id) }),
  /** Set a top-level key: chart, card, notesSeen or settings. */
  set: (key, value) => commit({ ...state, [key]: value }),
  /** Calls fn after every change. Returns an unsubscribe function. */
  subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  /** Backup text. When data is locked this is the raw unreadable text, so nothing is lost. */
  exportText: () => locked ? localStorage.getItem(KEY) : JSON.stringify(state, null, 1),
  /** Replace everything with a backup. Throws if the text is not a Willow backup. */
  importText(text) {
    const raw = JSON.parse(text);
    if (!isObj(raw) || !Array.isArray(raw.books) || !Array.isArray(raw.quotes)) throw new Error('Not a Willow backup');
    const next = upgrade(raw);
    const was = locked; locked = false;
    if (!commit(next)) { locked = was; throw new Error('Could not save'); }
  },
};

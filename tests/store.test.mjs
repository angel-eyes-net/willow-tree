// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const KEY = 'willow.data';
const source = await readFile(new URL('../js/store.js', import.meta.url), 'utf8');
let n = 0;

/** A fresh copy of the store, as if the app had just been opened. */
async function open(saved) {
  const disk = new Map(saved === undefined ? [] : [[KEY, saved]]);
  const phone = {
    full: false,
    get saved() { return disk.has(KEY) ? disk.get(KEY) : null; },
  };
  globalThis.localStorage = {
    getItem: k => disk.has(k) ? disk.get(k) : null,
    setItem: (k, v) => { if (phone.full) throw new Error('QuotaExceededError'); disk.set(k, String(v)); },
  };
  const { store } = await import(`data:text/javascript,${encodeURIComponent(`${source}\n// ${n++}`)}`);
  return { store, phone };
}
const quiet = t => t.mock.method(console, 'error', () => {});

test('add, update and remove are saved and survive reopening', async () => {
  const { store, phone } = await open();
  const a = store.add('books', { title: 'One', status: 'reading' });
  const b = store.add('books', { title: 'Two', status: 'want' });
  assert.ok(a.id && a.addedAt && a.id !== b.id);
  assert.equal(store.update('books', a.id, { status: 'finished', id: 'nope' }), true);
  assert.equal(store.remove('books', b.id), true);
  const again = (await open(phone.saved)).store.get();
  assert.deepEqual(again.books, [{ ...a, status: 'finished' }]);
});

test('subscribers hear about changes until they leave', async () => {
  const { store } = await open();
  let heard = 0;
  const leave = store.subscribe(() => heard++);
  store.add('quotes', { text: 'a' });
  leave();
  store.add('quotes', { text: 'b' });
  assert.equal(heard, 1);
});

test('a failed save says so and changes nothing', async t => {
  quiet(t);
  const { store, phone } = await open();
  const a = store.add('books', { title: 'Kept' });
  const before = phone.saved;
  phone.full = true;
  assert.equal(store.add('books', { title: 'Lost' }), null);
  assert.equal(store.update('books', a.id, { title: 'Changed' }), false);
  assert.equal(store.remove('books', a.id), false);
  assert.throws(() => store.importText('{"v":1,"books":[],"quotes":[]}'));
  assert.deepEqual(store.get().books, [a]);
  assert.equal(phone.saved, before);
});

for (const [what, text] of [['cut off text', '{"v":1,"books":[{"id"'], ['the wrong shape', '{"books":"oops"}'], ['a list', '[]']]) {
  test(`unreadable data (${what}) is locked and never overwritten`, async t => {
    quiet(t);
    const { store, phone } = await open(text);
    assert.equal(store.isLocked(), true);
    assert.equal(store.add('books', { title: 'New' }), null);
    assert.equal(store.set('settings', {}), false);
    assert.throws(() => store.importText('not a backup'));
    assert.equal(store.isLocked(), true);
    assert.equal(phone.saved, text);
    assert.equal(store.exportText(), text);
  });
}

test('a good backup unlocks unreadable data', async t => {
  quiet(t);
  const { store } = await open('broken');
  store.importText('{"v":1,"books":[{"id":"a","title":"Back"}],"quotes":[]}');
  assert.equal(store.isLocked(), false);
  assert.equal(store.get().books[0].title, 'Back');
  assert.ok(store.add('books', { title: 'Next' }));
});

test('a bad backup leaves data untouched', async t => {
  quiet(t);
  const { store, phone } = await open();
  store.add('books', { title: 'Kept' });
  const before = phone.saved;
  for (const bad of ['', 'hello', 'null', '[]', '7', '{"books":{}}', '{"quotes":"x"}', '{}', '{"books":[]}', '{"quotes":[]}']) assert.throws(() => store.importText(bad), bad);
  assert.equal(phone.saved, before);
  assert.equal(store.get().books[0].title, 'Kept');
});

test('a backup can be restored on a new phone', async () => {
  const first = (await open()).store;
  first.add('quotes', { text: 'Curly “quotes”, é and\nnew lines', note: 'yes' });
  const { store } = await open();
  store.importText(first.exportText());
  assert.deepEqual(store.get(), first.get());
});

test('fields this version does not know survive', async () => {
  const { store, phone } = await open('{"v":9,"later":{"x":1},"books":[{"id":"a","title":"T","mood":"rain"}],"quotes":[]}');
  store.update('books', 'a', { rating: 5 });
  const saved = JSON.parse(phone.saved);
  assert.equal(saved.v, 9);
  assert.deepEqual(saved.later, { x: 1 });
  assert.equal(saved.books[0].mood, 'rain');
  assert.equal(saved.books[0].rating, 5);
});

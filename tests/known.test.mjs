// Run with: node --test tests/*.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const SAMPLE = `Alchemised|SenLinYu|mgh
Fleabag: The Scriptures|Phoebe Waller-Bridge|wqh
Nevermore|Kelly Creagh|gds
Nevermore|Somebody Else|x
Twilight|Stephenie Meyer|vs
New Moon|Stephenie Meyer|vh
Dark Lover|J.R. Ward|vr
Dark Magic|Christine Feehan|vr
A Court of Thorns and Roses|Sarah J. Maas|yer
Jonathan Strange & Mr Norrell|Susanna Clarke|mw
Les Misérables|Victor Hugo|ph
The Hating Game|Sally Thorne|ew
Star Wars: Lost Stars|Claudia Gray|p
Dune|Frank Herbert|p
Jane Eyre|Charlotte Brontë|gs
Agnes Grey|Anne Brontë|t
Monsters|Emerald Fennell|g
The Witches of Eastwick|John Updike|mw
Volume 1 of Everything|Nobody|x
House of Hollow|Krystal Sutherland|gd
It|Stephen King|g
Interview with the Vampire|Anne Rice|vg
Crave|Sarah Kane|hdq
Crave|Tracy Wolff|vr
House of Earth and Blood|Sarah J. Maas|mx
Broken line
`;
let n = 0;
/** A fresh app. reply(url) stands in for Open Library. */
async function open({ list = SAMPLE, settings = {}, reply = () => ({ docs: [] }), disk = new Map() } = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'willow-known-'));
  await mkdir(join(dir, 'js')); await mkdir(join(dir, 'data'));
  for (const f of ['known.js', 'store.js']) await copyFile(new URL('../js/' + f, import.meta.url), join(dir, 'js', f));
  await writeFile(join(dir, 'package.json'), '{"type":"module"}');
  if (list !== null) await writeFile(join(dir, 'data/library.js'), 'export const LIBRARY = `' + list + '`;');
  disk.set('willow.data', JSON.stringify({ v: 1, books: [], quotes: [], settings }));
  globalThis.localStorage = { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => { disk.set(k, String(v)); } };
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  const asked = [];
  let busy = 0, most = 0;
  globalThis.fetch = async (url, options) => {
    asked.push({ url: String(url), options });
    most = Math.max(most, ++busy);
    try {
      await new Promise(done => setTimeout(done, 5));
      const r = await reply(String(url), options);
      return { ok: true, json: async () => r };
    } finally { busy--; }
  };
  const known = await import(pathToFileURL(join(dir, 'js/known.js')).href + '?' + n++);
  await known.suggest('warm up');
  await rm(dir, { recursive: true });
  return { ...known, disk, asked, most: () => most };
}

test('find forgives small differences', async () => {
  const { find } = await open();
  for (const [typed, title, author] of [
    ['alchemised', 'Alchemised'], ['Alchemized', 'Alchemised'], ['Alchemised', 'Alchemised', 'Senlin Yu'], ['Alchemised: A Novel', 'Alchemised'],
    ['Fleabag', 'Fleabag: The Scriptures'], ['  court of thorns AND roses ', 'A Court of Thorns and Roses'],
    ['A Court of Thorns & Roses (ACOTAR, #1)', 'A Court of Thorns and Roses'], ['A Cuort of Thorns and Roses', 'A Court of Thorns and Roses'],
    ['Jonathan Strange and Mr. Norrell', 'Jonathan Strange & Mr Norrell'], ['Les Miserables', 'Les Misérables'],
    ['Twilight: New Moon', 'New Moon'], ['Dark lover', 'Dark Lover', 'JR Ward'], ['Twilight', 'Twilight', 'Meyer, Stephenie'],
    ['Jane Eyre', 'Jane Eyre', 'Bronte'], ['Dune: Deluxe', 'Dune', 'Frank Herbert'], ['It', 'It'], ['interview with a vampire', 'Interview with the Vampire'], ['House of Earth and Blood: Crescent City', 'House of Earth and Blood'], ['The Witchs of Eastwick', 'The Witches of Eastwick'],
  ]) assert.equal((await find(typed, author))?.title, title, typed);
  assert.deepEqual((await find('Dark Lover')).moods, ['fangs', 'heat']);
});

test('find never settles for a different book', async () => {
  const { find } = await open();
  for (const [typed, author] of [
    ['The Mating Game'], ['Monster'], ['Star Wars'], ['Star Wars: Thrawn'], ['Dune: House Atreides'], ['Volume 2 of Everything'], ['House of Hallow Bones'],
    ['Dark'], ['Dark Lover', 'Jane Austen'], ['Jane Eyre', 'Emily Brontë'], ['If'], [''], ['   '], ['!!!'], [undefined], ['Twilight: Eclipse'],
  ]) assert.equal(await find(typed, author), null, String(typed));
});

test('find prefers the right author when a title is shared', async () => {
  const { find } = await open();
  assert.equal((await find('Nevermore', 'Kelly Creagh')).author, 'Kelly Creagh');
  assert.equal((await find('Nevermore', 'somebody else')).author, 'Somebody Else');
  assert.equal((await find('Crave')).author, 'Tracy Wolff');
  assert.equal(await find('Nevermore', 'Edgar Allan Poe'), null);
});

test('suggest puts the start of a title first, then the start of a word', async () => {
  const { suggest } = await open();
  const titles = async (q, k) => (await suggest(q, k)).map(b => b.title);
  assert.deepEqual(await titles('dark'), ['Dark Lover', 'Dark Magic']);
  assert.deepEqual(await titles('mo'), ['Monsters', 'New Moon']);
  assert.deepEqual(await titles('the hat'), ['The Hating Game']);
  assert.deepEqual(await titles('twilight meyer'), ['Twilight']);
  assert.deepEqual(await titles('alchemiz'), ['Alchemised']);
  assert.equal((await titles('a', 5)).length + (await titles('')).length + (await titles('zzzzzzzz')).length, 0);
  assert.equal((await titles('st', 1)).length, 1);
});

test('no list at all is harmless', async () => {
  const k = await open({ list: null });
  assert.equal(await k.find('Twilight'), null);
  assert.deepEqual(await k.suggest('twi'), []);
  assert.deepEqual(await k.moodsOf([{ title: 'Twilight' }]), [{ title: 'Twilight', moods: [], from: null }]);
});

const doc = (title, author, ...subject) => ({ title, author_name: [author], subject });

test('learn asks once, takes only a real match, and remembers', async () => {
  const k = await open({ reply: () => ({ docs: [doc('A Different Book', 'X', 'Erotica'), doc('Certain Dark Things', 'Other Person', 'Humor'), doc('Certain Dark Things', 'Silvia Moreno-Garcia', 'Vampires, fiction', 'Fiction')] }) });
  const got = await k.learn('Certain Dark Things (#1) & more?', 'Silvia Moreno-Garcia');
  assert.equal(got, null);
  const book = await k.learn('Certain Dark Things', 'Silvia Moreno-Garcia');
  assert.deepEqual(book, { title: 'Certain Dark Things', author: 'Silvia Moreno-Garcia', moods: ['fangs'] });
  assert.deepEqual(await k.learn('certain dark things', 'silvia moreno garcia'), book);
  assert.equal(k.asked.length, 2);
  const url = new URL(k.asked[1].url);
  assert.equal(url.origin + url.pathname, 'https://openlibrary.org/search.json');
  assert.deepEqual([...url.searchParams], [['q', 'certain dark things silvia moreno garcia'], ['fields', 'title,author_name,subject'], ['limit', '5']]);
  assert.equal(k.asked[1].options.credentials, 'omit');
  // Reopening the app does not ask again.
  const later = await open({ disk: k.disk });
  assert.deepEqual(await later.learn('Certain Dark Things', 'Silvia Moreno-Garcia'), book);
  assert.equal(later.asked.length, 0);
});

test('not found is remembered for 30 days, no answer is not', async t => {
  const k = await open();
  assert.equal(await k.learn('Unheard Of'), null);
  assert.equal(await k.learn('Unheard Of'), null);
  assert.equal(k.asked.length, 1);
  const now = Date.now();
  t.mock.method(Date, 'now', () => now + 31 * 864e5);
  await k.learn('Unheard Of');
  assert.equal(k.asked.length, 2);
  const down = await open({ reply: () => { throw new Error('offline'); } });
  assert.equal(await down.learn('Unheard Of'), null);
  await down.learn('Unheard Of');
  assert.equal(down.asked.length, 2);
  for (const odd of [null, 7, {}, { docs: 'x' }, { docs: [null, {}, { title: 5 }, { title: 'Odd One' }] }]) {
    const k2 = await open({ reply: () => odd });
    const r = await k2.learn('Odd One');
    assert.deepEqual(r && r.moods, r && []);
  }
});

test('learn stays quiet when it should', async () => {
  const off = await open({ settings: { lookup: false } });
  await off.learn('Unheard Of');
  assert.equal(off.asked.length, 0);
  const away = await open();
  navigator.onLine = false;
  await away.learn('Unheard Of');
  assert.equal(away.asked.length, 0);
  const have = await open();
  await have.learn('Twilight'); await have.learn(''); await have.learn('?');
  assert.equal(have.asked.length, 0);
});

test('one question at a time, and at most 300 answers kept', async () => {
  const k = await open({ reply: () => ({ docs: [doc('Same', 'Y')] }) });
  await Promise.all(['One Thing', 'Two Things', 'One Thing', 'Three Things'].map(x => k.learn(x)));
  assert.equal(k.most(), 1);
  assert.equal(k.asked.length, 3);
  k.disk.set(k.LEARNED, JSON.stringify(Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`old ${i}|`, { at: i }]))));
  await k.learn('Newest Thing');
  const kept = Object.keys(JSON.parse(k.disk.get(k.LEARNED)));
  assert.equal(kept.length, 300);
  assert.ok(kept.includes('newest thing|') && !kept.includes('old 0|'));
  k.disk.set(k.LEARNED, 'broken');
  assert.equal(await k.learn('After That'), null);
});

test('moodsOf keeps the order and does not wait for ever', async () => {
  const k = await open({ reply: () => ({ docs: [doc('Certain Dark Things', 'S', 'Vampires')] }) });
  assert.deepEqual(await k.moodsOf([{ title: 'Unheard Of' }, { title: 'Twilight' }, { title: 'Certain Dark Things' }]), [
    { title: 'Unheard Of', moods: [], from: null },
    { title: 'Twilight', moods: ['fangs', 'slowburn'], from: 'list' },
    { title: 'Certain Dark Things', moods: ['fangs'], from: 'online' }]);
  const slow = await open({ reply: () => new Promise(done => setTimeout(() => done({ docs: [] }), 400)) });
  const t0 = Date.now();
  assert.deepEqual((await slow.moodsOf([{ title: 'Unheard Of' }, { title: 'Twilight' }], 60)).map(b => b.from), [null, 'list']);
  assert.ok(Date.now() - t0 < 300);
});

test('library subjects become moods, and noise does not', async () => {
  const { fromSubjects, CODES } = await open();
  for (const [subject, moods] of [
    ['Vampires', ['fangs']], ['Enemies To Lovers', ['enemies']], ['enemies-to-lovers', ['enemies']], ['Dark Romance', ['heat']], ['Ghost stories', ['gothic']],
    ['Fairy tales', ['myth']], ['Humorous fiction', ['wit']], ['Magic realism (Literature)', ['dream']], ['FICTION / Fantasy / Epic', ['epic']],
    ['Found family', ['family']], ['Grief', ['ache']], ['Dark academia', ['academia']], ['Slow Burn', ['slowburn']],
    ['Vampire bats', []], ['Gothic Architecture', []], ['Vampires in literature', []], ['Magic tricks', []], ['Horror tales, History and criticism', []],
    ['Fiction', []], ['Large type books', []], ['nyt:mass-market-paperback=2010-01-01', []], ['Reading Level-Grade 11', []], ['American literature', []],
  ]) assert.deepEqual(fromSubjects([subject]), moods, subject);
  assert.deepEqual(fromSubjects(['Humor', 'Vampires', 'Vampires, fiction', 5, null]), ['fangs', 'wit']);
  assert.deepEqual(fromSubjects(undefined), []);
  assert.equal(new Set(Object.values(CODES)).size, 16);
});

test('the real list is well formed and quick', async t => {
  let text;
  try { text = await readFile(new URL('../data/library.js', import.meta.url), 'utf8'); } catch (e) { return t.skip('no list yet'); }
  const list = /`([\s\S]*)`/.exec(text)[1];
  const { find, suggest, CODES } = await open({ list });
  const lines = list.split('\n').filter(Boolean);
  for (const l of lines) assert.match(l, new RegExp(`^[^|]+\\|[^|]+\\|[${Object.keys(CODES).join('')}]{0,5}$`)); // no mood is fine: Atomic Habits has none
  const [title, author] = lines[lines.length - 1].split('|');
  const t0 = performance.now();
  for (let i = 0; i < 20; i++) { await suggest('dark ro'); await find('nothing like this one', 'nobody'); }
  assert.ok((performance.now() - t0) / 40 < 30);
  assert.equal((await find(title, author)).title, title);
});

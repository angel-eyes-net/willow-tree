// Keeps Willow working offline and up to date.
//
// Each time she opens the app, every file below is checked with the server as one
// set. If the whole set arrives within WAIT it is used straight away; otherwise the
// last complete set is used and the new one is ready for next time. A page is only
// ever built from one set, so old and new files are not mixed.
//
// Her books and quotes are not in here. They live in localStorage (js/store.js).
//
// Adding a file to the app? Add it to FILES too.
const PREFIX = 'willow-app-'; // other sites share this origin: only touch caches with this prefix
const META = PREFIX + 'meta';
const WAIT = 2000;
const GIVE_UP = 30000; // this long without a single file arriving
const names = (dir, list, ext) => list.split(' ').map(n => `${dir}/${n}.${ext}`);
const FILES = [
  'index.html', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png',
  ...names('css', 'base tree books quotes stars notes settings', 'css'),
  ...names('js', 'cardart app store ui ink scene pigment tree books quotes stars notes recs settings known', 'js'),
  ...names('fonts', 'fell fell-italic figures text text-italic text-bold text-ext hand', 'woff2'),
  ...names('data', 'chart cards notes recs library', 'js'),
];

const url = path => new URL(path, self.registration.scope).href;

// Small notes to self: 'latest' is the newest complete set, 'current' the one on screen.
async function getMeta(key) {
  const res = await (await caches.open(META)).match(url('__' + key));
  return res ? res.json() : null;
}
async function setMeta(key, value) {
  await (await caches.open(META)).put(url('__' + key), new Response(JSON.stringify(value)));
}

async function download() {
  const stop = new AbortController();
  let timer;
  const patience = () => { clearTimeout(timer); timer = setTimeout(() => stop.abort(), GIVE_UP); };
  patience();
  try {
    const old = await getMeta('latest');
    const got = await Promise.all(FILES.map(async path => {
      const res = await fetch(url(path), { cache: 'no-cache', signal: stop.signal });
      // A missing file is skipped, unless the last set had it: then the site is halfway through an update.
      if (res.status === 404 && path !== 'index.html' && !await fromSet(old, path)) return null;
      if (res.status !== 200 || res.redirected) throw new Error(`${path}: ${res.status}`);
      const body = await res.arrayBuffer();
      patience();
      return { path, tag: res.headers.get('etag'), type: res.headers.get('content-type') || '', body };
    }));
    const tags = got.map(f => f ? f.path + f.tag : '-').join('|');
    const known = got.every(f => !f || f.tag);
    if (old && known && old.tags === tags && await caches.has(old.name)) return tidy();

    const name = PREFIX + Date.now();
    const cache = await caches.open(name);
    await Promise.all(got.filter(Boolean).map(f => cache.put(url(f.path), new Response(f.body, { headers: { 'Content-Type': f.type } }))));
    await setMeta('latest', { name, tags }); // only now does the set count as complete
    await tidy();
  } catch (e) { stop.abort(); throw e; } finally { clearTimeout(timer); }
}
let downloading = null;
const refresh = () => downloading || (downloading = download().finally(() => { downloading = null; }));

async function tidy() {
  const latest = await getMeta('latest');
  const current = await getMeta('current');
  if (!latest) return;
  // Anything newer than the latest set may still be downloading, so leave it be.
  const old = n => n.startsWith(PREFIX) && n !== META && n < latest.name && !(current && n === current.name);
  await Promise.all((await caches.keys()).filter(old).map(n => caches.delete(n)));
}

async function fromSet(meta, path) {
  if (!meta || !await caches.has(meta.name)) return undefined;
  return (await caches.open(meta.name)).match(url(path));
}

async function openPage(request, fresh) {
  if (self.navigator.onLine !== false || !await getMeta('latest')) {
    await Promise.race([fresh, new Promise(done => setTimeout(done, WAIT))]);
  }
  const latest = await getMeta('latest');
  const page = await fromSet(latest, 'index.html');
  if (!page) return fetch(request);
  await setMeta('current', latest);
  return page;
}

async function openFile(request, path) {
  const hit = await fromSet(await getMeta('current') || await getMeta('latest'), path);
  return hit || fetch(request, { cache: 'no-cache' });
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(refresh());
});
self.addEventListener('activate', event => event.waitUntil(tidy().then(() => self.clients.claim())));

self.addEventListener('fetch', event => {
  const { request } = event;
  const here = request.url.split(/[?#]/)[0];
  const scope = self.registration.scope;
  // Anything outside this app, such as Open Library, goes straight to the network untouched.
  if (request.method !== 'GET' || !here.startsWith(scope)) return;
  const path = here.slice(scope.length) || 'index.html';
  if (request.mode === 'navigate') {
    if (path !== 'index.html') return;
    const fresh = refresh().catch(() => {}); // offline or a bad reply: keep the set we have
    event.waitUntil(fresh);
    event.respondWith(openPage(request, fresh).catch(() => fetch(request)));
  } else if (FILES.includes(path)) {
    event.respondWith(openFile(request, path));
  }
});

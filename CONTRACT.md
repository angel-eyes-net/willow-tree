# How Willow is put together
Plain HTML, CSS and ES modules. No build step, no dependencies. The only other site it ever talks to is Open Library, from `learn` in `js/known.js`. Served from GitHub Pages under /willow/, so every path is relative. Must work on Safari iOS 15.4+ (no :has, CSS nesting, container queries, color-mix) at 390x844.

- `js/store.js`: her data. State: `{v, books, quotes, chart, card, notesSeen, settings}`
  - book: `{id, addedAt, title, author, status:'reading'|'finished'|'want', rating:0-5, thoughts, finishedOn:'YYYY-MM-DD'|null}`
  - quote: `{id, addedAt, text, bookId|null, source, note}` (source is free text when no bookId; note is her margin note)
  - chart: `{loved:[titles], picks:{sun,moon,rising}, seed, madeOn}|null`; card: `{date, cardId, redraws}|null`
  - notesSeen: ids of notes opened
- `js/ui.js`: `h`, `sheet`, `ask`, `toast`, `today`, `hash`
- `js/ink.js`: the pens, washes and papers everything is drawn with (see The look, below)
- `css/base.css`: tokens and shared controls. Each part's own CSS is prefixed: `.tree-`, `.book-`, `.quote-`, `.star-`, `.note-`, `.set-`
- `js/app.js` keeps the four pages alive as panels side by side (`.panel` scrolls, `.page` holds the view) and moves them by transform only: a tap slides, a sideways finger drags. Never use `position:fixed`, `window` scrolling or `document.querySelector` across pages inside a view.
- Views export `mount(el, {go, shown, change})`, called once, and return `{hurry, come, rest}` (all optional): paint the first screenful now, she has arrived, she has left. Wrap what a store change does to the page in `change(fn)`: it runs at once if she is there, otherwise when all is calm. Optional exports: `warm`, a generator of small drawings painted ahead, and `rehearsals`, functions that open a sheet, run once unseen so that its papers are ready.
- `js/books.js` also exports `openBook(id)` and `addBook(prefill?)`, both opening sheets.
- `js/notes.js` exports `openNote()`, which shows today's note, and `hasUnseenNote()`.
- `js/settings.js` exports `openSettings()`: backup, restore, how to install.
- `js/recs.js` exports `openRec()`: her next book, from `data/recs.js`.
- `js/known.js` knows books: `find`, `suggest`, `moodsOf`, `learn`, `CODES`. It loads `data/library.js` (`Title|Author|codes` lines, one letter per mood) only when first needed. Titles the list lacks go to Open Library, title and author only, unless `settings.lookup === false` or she is offline. Everything must work with no list and no answer.
- `js/books.js` also exports `offers(input, onpick)`: matching titles under a title field.
- store writes return false/null when saving failed: say so with a toast and keep what she typed.

## Saved fields added since
- `chart.moods: [ids]` (optional), `settings.noteToday {date,id}`, `settings.recsSeen [ids]`, `settings.backedUpOn 'YYYY-MM-DD'`. Spread the existing object when writing settings.
- `chart.found {mood: number of books}` (optional, most frequent first): moods found in her books when the chart was drawn. Redraws reuse it, so the same books give the same sky. Charts without it are shown as they are. `chart.authors [..]` (optional) runs parallel to `loved`, '' when unknown.
- `settings.lookup` (optional): false means never ask Open Library.
- `willow.learned` is a separate localStorage key: answers from Open Library, 300 at most, rebuilds itself.
- `willow.places` is a separate localStorage key: a cache of leaf positions that rebuilds itself.
- Never rename card, reading, mood or recommendation ids: they are saved on her phone.
- Any new file must be added to `FILES` in `sw.js`.

## The look
A golden age storybook plate: broken ink line, layered washes, rag paper, dusk teal, willow green, cream, rose, a little brass. The inside screens are a dusk watercolour (`#ground`, painted once by `app.js`, behind everything) with paper things lying on it. Sheets are paper with dark ink.

### Text colours follow the ground
Use these; they are right on both grounds: `--ink` text, `--ink-soft` quieter text, `--rule` hairlines, `--good` green text, `--bad` rose or error text.
- Night values apply by default. Paper values apply inside `.sheet-page` (every sheet), `.on-paper`, `.btn`, fields, tabs and toast. Put `class="on-paper"` on any paper you lay on the night, `on-night` on anything dark inside a sheet.
- `--moon --mist --line --leaf --rose --pond --moss` still work but are aliases that switch the same way, so inside a sheet `--moon` is dark ink. Never use them as a fill under text, nor set a fixed colour on top of them.
- Fixed everywhere: `--night --paper --paper-pale --paper-deep --paper-ink --leaf-deep --brass`.
- Plain paper fill (sticky bars and so on): `background:var(--paper) var(--paper-art) 0 0/512px 512px`.
- `--serif` is IM Fell English: titles, names, buttons, 17px and up. It has one weight: do not ask for 600, use size or italic. `--text` is the reading face for everything else (default on body; 400, 600 and italic).

### What draws itself
Anything made with `h()`: `.btn`, `.btn.soft`, `.btn.danger`, `.x`, text fields, `select`, `<hr>` and `<hr class="sprig">`. They are always paper with dark ink, so do not give them backgrounds, borders or radii. `data-plain` opts out. Checkboxes and radios are not dressed. Focus on your own paper things: `outline-color:transparent;border-style:solid;border-image:var(--focus-art) 24/12px/6px stretch`.

### js/ink.js
```js
import { dress, spot, picture, forget, canvas, dice, ink, wash, shape, sprig, sheetOfPaper, frame, grain, drawSpot, INK, C } from './ink.js';
dress(el, 'panel', { seed: 2 });        // paints a background at the element's real size, and again if it resizes
dress(el, (c, w, h, r, line) => { sheetOfPaper(c, r, 4, 3, w - 9, h - 10, { edges: 'torn' }); grain(c, .8); }, { key: 'quotes:scrap', seed: 3 });
box.append(spot('moth', 64));           // a small drawing as a hidden-from-readers element
el.style.backgroundImage = `url(${picture('books:cloth', 40, 180, (c, w, h, r) => { /* draw */ }, 4)})`;
forget('own:quotes:'); forget('books:'); // when leaving a view with many pictures of its own
```
- `dress(el, art, {seed, key, step})`: ART names are `paper` (torn foot), `card` (worn edges), `panel` (drawn border), `night` (dark, light text), `field`, `select`, `slip`, `label`, `label-leaf`, `label-soft`, `label-danger`, `rule`, `rule-sprig`, `under`, `cross`. Your own drawing needs a `key`, and is stored under `own:` + key. `step` rounds the size (4 by default): larger means more sharing.
- `dress` paints what is on the screen at once; anything further down waits its turn as plain paper. Big backgrounds nobody is wearing are let go of when they add up to 24 MB. Do not call `toDataURL` on anything big: `picture` writes its own uncompressed PNG because Safari takes far too long to squeeze one. If the phone has no memory left for a drawing, `picture` returns an empty address and `dress` falls back to plain paper: nothing throws.
- Nothing may hold the page up. Work that can wait: `await calmNow()` before it (no finger down, nothing scrolled, slid or opened for 300 ms), or a generator that yields every few milliseconds: `unhurried(g)`, `patient(g, urgent)`, `pictureSlowly(...)`; `drain(g)` runs one at once. `isGliding()` is true during a slide: then paint nothing at all.
- One picture per art, size and seed is kept and shared, so in long lists use 1 to 4 seeds and few sizes.
- `spot(name, size, {seed, flip, cls})` and `drawSpot(c, name, x, y, size, {seed, a, flip})`: sprig, quill, book, moon, key, moth, raven, fish, candle, lily, bat, fox, guineapig.
- `picture(key, w, h, draw, seed)` gives a blob address at the right pixel ratio. `canvas(w, h)` gives `[element, context]` in CSS pixels, for things you keep: set `width = 0` when done.
- `const r = dice(seed)`: `r()`, `r.in(a,b)`, `r.pm(a)`, `r.pick(list)`. Never `Math.random`, or it changes every time.
- Pens: `ink(c, points, width, colour, from, to)` a swelling stroke; `line(c, r, a, b, width)` a long ruled one with breaks; `hatch`; `tube` for keys and twigs; `sprig(c, r, points, leaves, length)`.
- Colour: `wash(c, points, [r,g,b], alpha, layers, slip, r)`; `shape(c, r, points, col, width)` is wash and outline; `blooms(c, r, x, y, w, h, cols, n, alpha)` puddles, clip first; `blob` and `poly` set a path; `ring` gives points round an ellipse; `C` is the paintbox, `LEAF(0..1)` the greens.
- Paper: `sheetOfPaper(c, r, x, y, w, h, {edges:'cut'|'worn'|'torn' or [top,right,bottom,left], tint, shadow, outline})` returns its outline; `layPaper` fills; `frame` draws a border. End with `grain(c, .8)`.
- Lines about 1 to 1.5 for outlines, .4 to .7 inside. Nothing perfectly round, straight or repeated.

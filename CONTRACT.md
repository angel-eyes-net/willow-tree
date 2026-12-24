# How Willow is put together
Plain HTML, CSS and ES modules. No build step, no dependencies, no network calls to other sites. Served from GitHub Pages under /willow/, so every path is relative. Must work on Safari iOS 15.4+ (no :has, CSS nesting, container queries, color-mix) at 390x844.

- `js/store.js`: her data. State: `{v, books, quotes, chart, card, notesSeen, settings}`
  - book: `{id, addedAt, title, author, status:'reading'|'finished'|'want', rating:0-5, thoughts, finishedOn:'YYYY-MM-DD'|null}`
  - quote: `{id, addedAt, text, bookId|null, source, note}` (source is free text when no bookId; note is her margin note)
  - chart: `{loved:[titles], picks:{sun,moon,rising}, seed, madeOn}|null`; card: `{date, cardId, redraws}|null`
  - notesSeen: ids of notes opened
- `js/ui.js`: `h`, `sheet`, `ask`, `toast`, `today`, `hash`
- `css/base.css`: tokens and shared controls. Each part's own CSS is prefixed: `.tree-`, `.book-`, `.quote-`, `.star-`, `.note-`, `.set-`
- Views export `mount(el, {go})`, returning a cleanup function (unsubscribe, cancel animation).
- `js/books.js` also exports `openBook(id)` and `addBook(prefill?)`, both opening sheets.
- `js/notes.js` exports `openNote()`, which shows today's note, and `hasUnseenNote()`.
- `js/settings.js` exports `openSettings()`: backup, restore, how to install.
- `js/recs.js` exports `openRec()`: her next book, from `data/recs.js`.
- store writes return false/null when saving failed: say so with a toast and keep what she typed.

## Saved fields added since
- `chart.moods: [ids]` (optional), `settings.noteToday {date,id}`, `settings.recsSeen [ids]`, `settings.backedUpOn 'YYYY-MM-DD'`. Spread the existing object when writing settings.
- `willow.places` is a separate localStorage key: a cache of leaf positions that rebuilds itself.
- Never rename card, reading, mood or recommendation ids: they are saved on her phone.
- Any new file must be added to `FILES` in `sw.js`.

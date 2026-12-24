import { store } from './store.js';
import { h, sheet, ask, toast, today } from './ui.js';

const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;
const holds = d => `${count(d.books.length, 'book')} and ${count(d.quotes.length, 'quote')}`;
const niceDate = d => new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

const icon = d => h('svg', { viewBox: '0 0 24 24', class: 'set-icon', 'aria-hidden': 'true' }, h('path', { d }));
const SHARE = 'M12 15V3M8 7l4-4 4 4M7 11H5v10h14V11h-2';
const PLUS = 'M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM12 8v8M8 12h8';

/** Parses a backup, or throws an Error whose message can be shown to her. */
function readBackup(text) {
  let d;
  try { d = JSON.parse(text); } catch (e) { throw new Error('That does not look like a Willow backup, or part of it is missing. Nothing was changed.'); }
  if (!d || !Array.isArray(d.books) || !Array.isArray(d.quotes)) throw new Error('That is not a Willow backup. Nothing was changed.');
  return d;
}

function textSheet(text) {
  const box = h('textarea', { class: 'set-text', readonly: true, value: text, 'aria-label': 'Your backup as text' });
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); toast('Copied'); }
    catch (e) { box.focus(); box.setSelectionRange(0, text.length); toast('It is selected. Tap Copy to take it with you.'); }
  };
  sheet({ title: 'Your backup as text', body: [
    h('p', { class: 'dim' }, 'Copy all of it and paste it somewhere safe, like a note to yourself.'),
    box, h('button', { class: 'btn', onclick: copy }, 'Copy it all')] });
}

export function openSettings() {
  const locked = store.isLocked();
  const last = h('p', { class: 'set-last dim' });
  const showLast = () => {
    const on = store.get().settings.backedUpOn;
    last.textContent = on ? `Last backed up ${niceDate(on)}.` : '';
    last.hidden = !on;
  };
  const backedUp = () => {
    if (store.isLocked()) return;
    store.set('settings', { ...store.get().settings, backedUpOn: today() });
    showLast();
  };

  async function backUp() {
    const text = store.exportText() || '';
    const name = `willow-backup-${today()}.json`;
    const file = new File([text], name, { type: 'application/json' });
    if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); backedUp(); toast('Backed up'); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    const link = h('a', { download: name });
    if ('download' in link && !navigator.standalone) {
      link.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      document.body.append(link); link.click(); link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      backedUp();
      toast('Look for the backup in your downloads');
    } else textSheet(text);
  }

  const error = h('p', { class: 'set-error', role: 'alert', hidden: true });
  const fail = text => { error.textContent = text; error.hidden = false; error.scrollIntoView({ block: 'nearest' }); };

  async function restore(text) {
    error.hidden = true;
    let next;
    try { next = readBackup(text); } catch (e) { return fail(e.message); }
    const now = store.isLocked() ? 'the saved data Willow could not read' : `the ${holds(store.get())} here now`;
    if (!await ask('Replace what is here?', `This backup holds ${holds(next)}. It will take the place of ${now}. This cannot be undone.`, 'Replace')) return;
    try { store.importText(text); }
    catch (e) {
      console.error(e);
      return fail(e.message === 'Could not save' ? 'There was no room to save the backup. Nothing was changed.' : 'Willow could not read that backup. Nothing was changed.');
    }
    main.close();
    toast('Your backup is restored.');
  }

  const picker = h('input', { type: 'file', class: 'set-file', tabindex: '-1', accept: '.json,.txt,application/json,text/plain', 'aria-label': 'Backup file', onchange: async () => {
    const file = picker.files[0];
    picker.value = '';
    if (!file) return;
    let text;
    try { text = await file.text(); } catch (e) { return fail('That file could not be opened. Try choosing it again.'); }
    restore(text);
  } });
  const pasted = h('textarea', { class: 'set-text', autocapitalize: 'off', autocomplete: 'off', spellcheck: 'false' });

  const lookup = h('input', { type: 'checkbox', role: 'switch', checked: store.get().settings.lookup !== false, 'aria-describedby': 'set-lookup', onchange: () => {
    if (store.set('settings', { ...store.get().settings, lookup: lookup.checked })) return;
    lookup.checked = !lookup.checked;
    toast("That didn't save. Try again in a moment.");
  } });

  const main = sheet({ title: 'Settings', body: h('div', { class: 'set-body' },
    locked && h('section', { class: 'set-card set-warn' },
      h('h3', {}, 'Your saved data needs a look'),
      h('p', {}, 'Willow could not read what is saved on this phone, so it is leaving it untouched and nothing new can be saved. Back it up first, then restore an earlier backup.')),

    !standalone() && h('section', { class: 'set-card' },
      h('h3', {}, 'Plant Willow on your Home Screen'),
      h('p', {}, 'Do this before you add any books. The Home Screen app keeps its own shelf, so books added here in the browser will not follow you there.'),
      h('ol', { class: 'set-steps' },
        h('li', {}, h('span', {}, 'Open this page in Safari and tap ', h('span', { class: 'set-key' }, icon(SHARE), h('b', {}, 'Share')), '. It may be behind the three dots.')),
        h('li', {}, h('span', {}, 'Scroll down and choose ', h('span', { class: 'set-key' }, icon(PLUS), h('b', {}, 'Add to Home Screen')), '.')),
        h('li', {}, h('span', {}, 'Tap ', h('b', {}, 'Add'), ', then open Willow from its new icon.'))),
      store.get().books.length + store.get().quotes.length > 0 && h('p', { class: 'dim' }, 'Already added some here? Back up below, then restore that file in the Home Screen app.')),

    h('section', { class: 'set-part' },
      h('h3', {}, 'Back up'),
      h('p', { class: 'dim' }, 'Keep a copy of your books, quotes and stars in Files, or send it to yourself.'),
      last,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: backUp }, 'Back up'),
        h('button', { class: 'set-link', onclick: () => textSheet(store.exportText() || '') }, 'Show it as text'))),

    h('section', { class: 'set-part' },
      h('h3', {}, 'Restore'),
      h('p', { class: 'dim' }, 'Bring back an earlier backup. It replaces what is here, and Willow asks first.'),
      error,
      h('button', { class: 'btn soft set-pick', onclick: () => picker.click() }, 'Choose a backup file'), picker,
      h('details', { class: 'set-paste' },
        h('summary', {}, 'Paste a backup instead'),
        h('label', {}, 'Backup text', pasted),
        h('button', { class: 'btn soft set-pick', onclick: () => pasted.value.trim() ? restore(pasted.value) : fail('Paste your backup text first.') }, 'Restore this text'))),

    h('section', { class: 'set-part' },
      h('label', { class: 'set-switch' }, h('span', {}, 'Look up unfamiliar books online'), lookup),
      h('p', { class: 'dim', id: 'set-lookup' }, 'For books Willow does not know yet, it sends only the title and author to Open Library.')),

    h('section', { class: 'set-part' },
      h('h3', {}, 'Where your things live'),
      h('p', { class: 'dim' }, 'Everything you add is kept on this phone, never on a server. Updates to Willow leave it alone, but deleting the app erases it, so back up now and then.'))) });
  showLast();
}

# Willow

A little reading tree. Every finished book grows a leaf on a willow at dusk, and there is room for quotes, stars and small notes. It is a plain web app for the iPhone Home Screen: HTML, CSS and JavaScript, with nothing to build or install, and it works offline.

## Put it online

1. In the repository, open **Settings > Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Pick the branch **main** and the folder **/ (root)**, then save.

The page appears after a minute or two at `https://<account>.github.io/<repository>/`. Open it in Safari on the phone, tap **Share**, then **Add to Home Screen**. Do that before adding any books: the Home Screen app keeps its own data, separate from Safari.

## Change the words

- `data/notes.js`: the daily notes
- `data/recs.js`: the book picks
- `data/cards.js` and `data/chart.js`: the star cards and chart readings

This repository is public, so keep names and anything private out of these files. Commit to `main` and the app picks up the change the next time it is opened with a connection. On a slow connection it may take one more opening.

If you add a new file, also add it to the list at the top of `sw.js`.

## Keep the data safe across updates

Books and quotes are saved only on the phone, never in this repository. Updates do not touch them, as long as you:

- keep the site at the same address: do not rename the repository or the account;
- never rename `KEY` in `js/store.js`;
- when the shape of the data changes, raise `VERSION` and add a step to `MIGRATIONS`, and never drop fields.

Deleting the app from the phone erases its data. Settings in the app has **Back up** and **Restore**.

## Try it on a computer

Run `python3 -m http.server` in this folder and open `http://localhost:8000`. Run the tests for saved data with `node --test tests/*.test.mjs` (Node 18 or later).

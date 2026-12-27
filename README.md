# Nano Habits

A tiny daily check-in that paints your year one pixel at a time.

Open it once a day, answer ten quick questions (mood, energy, sleep, water,
exercise…), and that day's square fills in. Switch what the colors mean with
**Color by**: mood, an overall day score, energy, sleep, or any single habit.

- **Private:** everything is saved in your browser (`localStorage`). No account, no server.
  The live site counts visits anonymously with [GoatCounter](https://www.goatcounter.com/):
  no cookies, and never your answers (see `js/counts.js` for the full list of what's sent).
  Browsers that send Global Privacy Control or Do Not Track aren't counted.
- **No install:** a static site, plain HTML/CSS/JS with no build step.
- **Copies:** *save a copy* makes a small page of your year with the data inside;
  *bring in a copy* merges one back (for each day, the most recent edit wins), or replaces
  everything. This is also how you move your year to another device.
- **Home screen:** it installs like an app and works offline. On iPhone the home screen app
  starts empty, so *copy my days* in Safari, then *paste my days* in the app.

## Run locally

ES modules don't load from `file://`, so serve the folder:

```bash
python3 scripts/dev-server.py
```

Then open http://127.0.0.1:8123/. This server tells the browser not to cache, so a
reload always picks up every changed file. (Plain `python3 -m http.server` works too,
but a browser can then mix a cached old script with new ones and the page won't start.)

Data lives in the browser per address: `127.0.0.1:8123` and `localhost:8123` each keep
their own separate year.

## Tests

Unit tests cover the data logic (dates, scoring, lenses, streaks, storage and
backups). They use Node's built-in test runner, so there is nothing to install:

```bash
npm test
```

## Deploy on GitHub Pages

`.github/workflows/pages.yml` runs on every push to `main`: tests, then
`npm run build`, then a deploy to `https://sandeshjit.github.io/nano-habit/`.
Pull requests get the tests and the build, not the deploy.

`npm run build` writes `_site/` with only what the app needs (no `design/`, `tests/`
or prototype fonts), and adds `?v=<hash of the files>` to every script, stylesheet and
font URL. Pages caches for about 10 minutes, so without it a visit right after a deploy
could mix old and new scripts.

One-time setup: **Settings → Pages → Source: GitHub Actions**.

## Project layout

| File | What it does |
|---|---|
| `index.html` | Page structure and the check-in dialog |
| `css/styles.css` | Styles, light and dark |
| `js/questions.js` | The ten questions and the day-score formula — edit this to change questions |
| `js/lenses.js` | What the grid colors can mean |
| `js/storage.js` | All saving/loading; the only file that touches `localStorage` |
| `js/stats.js` | Streaks |
| `js/dates.js` | Local-date helpers |
| `js/app.js` | Rendering and wiring |
| `scripts/build-pages.mjs` | Builds `_site/` for GitHub Pages |

Answers are stored by question `id`, so keep ids stable once people have data;
question text and order can change freely.

## Roadmap

- Insights ("on days you woke on time, mood averaged 4.1 vs 3.2")
- Share your year as an image (colors only, no answers)
- Custom questions
- Optional sign-in and sync across devices: `storage.js` already keeps one record
  per day with an `updatedAt` time and delete markers, so a sync backend can slot in there

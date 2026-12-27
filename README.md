# Nano Habits

A tiny daily check-in that paints your year one pixel at a time.

Open it once a day, answer ten quick questions (mood, energy, sleep, water,
exercise…), and that day's square fills in. Switch what the colors mean with
**Color by**: mood, an overall day score, energy, sleep, or any single habit.

- **Private:** everything is saved in your browser (`localStorage`). No account, no server, no tracking.
- **No install:** a static site, plain HTML/CSS/JS with no build step.
- **Backups:** *Export backup* downloads a JSON file; *Import backup* merges one back
  (for each day, the most recent edit wins). This is also how you move your year to another device.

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

Not turned on yet. When it is:

1. In [SandeshJIT/nano-habit](https://github.com/SandeshJIT/nano-habit), go to **Settings → Pages**, set **Source** to *Deploy from a branch*, and choose `main` / `(root)`.
2. The site will be live at `https://sandeshjit.github.io/nano-habit/`.

Before turning it on: Pages caches files for about 10 minutes, so right after a deploy a
browser can mix old and new scripts and the app won't start (it shows a reload note).
Version the script URLs first.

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

Answers are stored by question `id`, so keep ids stable once people have data;
question text and order can change freely.

## Roadmap

- Insights ("on days you woke on time, mood averaged 4.1 vs 3.2")
- Share your year as an image (colors only, no answers)
- Custom questions
- Optional sign-in and sync across devices: `storage.js` already keeps one record
  per day with an `updatedAt` time and delete markers, so a sync backend can slot in there

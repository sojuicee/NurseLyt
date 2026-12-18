# NurseLyt v2.0.2

**Codebase Cleanup, Optimization & Maintainability**

NurseLyt is an independent, offline-first reviewer for nursing students. It runs in the
browser without an account or a backend. Created by @joshoucreates\_ · 2026 - 2027.

## Study and practice

- Open **Study notes → Browse topics** to search 626 topics across 635 notes. Try a title,
  abbreviation or keyword. Filter by subject, first letter, PNLE tracker or mastery.
  A shared topic counts as mastered when you mark all its notes.
- Choose quick or smart practice, PNLE, NCLEX-RN or a mock board. The library has 1,096
  questions. The 41 flagged items and imported questions stay out of new scored attempts.
  Use bookmarks, rationales, missed-item review, goals and daily streaks to plan your study.
- **Settings** offers seven color presets, light, dark or system appearance and text sizing.
  The 37 online sets and external references require internet access.

## Protect progress

Use **Settings → Download backup** and verify the JSON file was saved outside the project.
Do this before an update, reset, browser change or device transfer. To recover, use
**Settings → Restore backup**, select a trusted file and confirm. Restoring replaces the
current progress, imports and saved exam. A reset keeps imported questions and preferences.

Progress stays in browser storage. Private browsing, storage eviction, a new address or a
different browser profile can separate you from it. Persistence requests can be denied.
Use one study window. If a conflict appears, save your unsaved copy before reloading.
If saving pauses because data is unreadable, keep your good backup safe and restore it.
The reminder tracks download requests. The app keeps details for the last 25 attempts.
Timed sections keep running after you leave and can submit when you return.

## Run locally

Use Node.js 22 or 24 with npm and Python 3.10 or newer. The app and release checks have
no package dependencies. From the directory containing `index.html` run

```sh
npm test
npm run serve
```

Open http://127.0.0.1:8000/ in a browser. Press Control+C to stop. The local server only
serves app files. If necessary, use `PORT=8765 npm run serve` and open that port instead.
Each port has its own browser storage. Opening the HTML directly disables some features.

## Maintain and test

The project uses HTML, CSS, plain JavaScript, localStorage, IndexedDB and a service worker.

| Location | Purpose |
| --- | --- |
| `index.html`, `css/`, `assets/icons/` | Page shell, themes, responsive layout and icons |
| `js/app.js`, `js/search.js` | Study screens, exams, reporting and local search |
| `js/boot.js`, `js/storage.js`, `js/pwa.js` | Startup, progress and installation status |
| `data/` | Questions, revision maps, notes, catalog, tracker and generated topic index |
| `manifest.webmanifest`, `sw.js` | Installation identity and verified offline cache |
| `scripts/`, `tests/` | Builds, restricted preview and regression checks |

Keep the historical BoardReady identifiers, original IDs, answer maps and relative paths.
After a reviewed change to `data/content.js` or `data/tracker-topics.json`, regenerate with
`node scripts/build-topics.cjs`. Inspect the diff and confirm the topic IDs and note links.
Keep UTF-8 and LF. Use two spaces for web code and four for Python.

`npm test` verifies the existing hashes, versions, content, worker and unit tests.
For a new release, update the package, index, app, boot, worker, browser checks and this
heading. Finish editing before `npm run build` refreshes the SHA-256 table in `sw.js`.
`npm run release` runs the build and tests together. Review and commit the resulting worker.

The separate browser suite needs Python Playwright and Chromium. A virtual environment
outside the project keeps development packages out of the site.

```sh
python3 -m venv ../nurselyt-browser
source ../nurselyt-browser/bin/activate
python3 -m pip install playwright
python3 -m playwright install chromium
npm run test:browser
```

Alternatively set `CHROMIUM_PATH` to an installed Chromium executable. For an in-place
upgrade test, extract a trusted previous release into a sibling folder. For example, run
`python3 tests/upgrade.py ../NurseLyt-2.0.1 --path NurseLyt` or use `--path BoardReady`.
To compare study files, run `node tests/content-lint.cjs . ../NurseLyt-2.0.1`.

## Deploy, install and update

After release checks and permission review, publish the project root over HTTPS.
On GitHub Pages keep the existing branch, publishing folder, domain and path. Include
`.nojekyll` and leave the verified bytes unchanged. For a runtime-only host, publish
`index.html`, `sw.js`, `manifest.webmanifest`, `assets/icons/`, `css/`, `js/`,
`data/content.js` and `data/topics.js` together. Replace the worker last if copying in
stages. Keep private files, credentials, backups and Git metadata off the web server.

Wait for **Ready for offline study**. Use **Install NurseLyt** or the browser's install
menu. On iPhone or iPad use Safari → Share → Add to Home Screen. After an update, save
your work and close every app window and tab. Reopen online, check the footer and topic
search, then reopen offline. Avoid clearing site data during an upgrade.

## Educational use and rights

Practice scores, difficulty estimates and search suggestions are study aids. NurseLyt
does not provide official board questions, adaptive scoring, a passing prediction or
medical advice. Check clinical guidance and keys with current authoritative sources.

The bank identifies uploaded HTML and notes, CHN mock and rationale PDFs, an NCLEX-RN PDF,
BoardReady drafts and original practice material. Online sets link to RNpedia. Source
labels do not establish ownership. The supplied project includes no general license grant.
Obtain permission for third-party redistribution and independent educator review before
public use. External material belongs to its respective rights holders.

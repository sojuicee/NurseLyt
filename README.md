# BoardReady Reviewer V1.4.11

Offline-first nursing study tool for PNLE, NCLEX and mock board preparation. Version 1.4.11 protects saved progress, excludes flagged content from scores, improves practice filters and accessibility, and adds backup reminders. The V1.4.10 study data and historical-answer handling are preserved.

## Start locally

From the project root, run `npm run serve` and visit http://localhost:8000/. Python 3 is needed for this development server. Node.js and npm are only needed for developer tools, not for students using the hosted app.

## Update and deploy

1. Review and format the source files. Use two spaces and LF line endings.
2. Run `npm run release` to generate matching hashes and execute all validation tests. No npm install is required.
3. Run `git add .` and `git --no-pager diff --cached --stat` to review changes.
4. Commit and push only if tests pass. Check the GitHub Pages deployment and test on real devices.

See [update instructions](docs/UPDATE_EXISTING.md), [deployment guide](docs/DEPLOYMENT_GUIDE.md), [student guide](docs/USER_GUIDE.md), [changelog](docs/CHANGELOG.md) and [QA report](docs/QA_REPORT.md).

## Automated checks

`npm test` runs release validation, service-worker simulation, content lint and 22 Node application/storage tests. No npm install is required. `npm run release` regenerates the hashes and runs the tests after deliberate source changes. The existing Prettier configuration is retained; format before running the release command, not after.

Optional browser tests (development-only):

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
npm run test:browser
```

For environments that block localhost, `python3 tests/browser-smoke.py --in-memory` checks the rendered interface but skips real storage and service-worker tests. See [QA results](docs/QA_REPORT.md), [audit tracker](docs/AUDIT_TRACKER.md) and [independent audit](docs/INDEPENDENT_AUDIT.html).

## Project map

| Path | Purpose |
|---|---|
| `index.html` | HTML application shell |
| `css/styles.css` | Styles, themes and responsive layouts |
| `js/app.js` | Study interface, examinations and smart learning |
| `js/boot.js` | Application startup |
| `js/pwa.js` | Install and offline status |
| `js/storage.js` | Local progress and IndexedDB mirror |
| `data/content.js` | 1,096 questions, 635 study topics, 37 online sets |
| `assets/icons/` | App icons |
| `manifest.webmanifest`, `sw.js` | PWA metadata and service worker |
| `scripts/` | Developer build tools |
| `tests/` | Automated validation |
| `docs/` | Release documentation |

If you format files manually, run `npm run release` again before committing. Increment the release identifier for changes to worker logic and update the app, boot and footer version strings consistently. The cache revision additionally changes when cached asset bytes change.

## Limits

This is a static application, not a cloud service. Browser storage may be cleared or evicted. Keep a backup and use the same hosted address to preserve local progress. Clinical accuracy and third-party redistribution permissions require independent review before public distribution. Real iPhone, iPad and Android tests remain necessary.

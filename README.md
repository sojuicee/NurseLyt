# BoardReady Reviewer V1.4.10

Offline-first nursing study tool for PNLE, NCLEX and mock board preparation. Version 1.4.10 revises 247 concept-recall questions and 10 additional practice items. New attempts use the revised questions. Saved answers retain their original choices and scoring.

## Start locally

From the project root, run `npm run serve` and visit http://localhost:8000/. Python 3 is needed for this development server. Node.js and npm are only needed for developer tools, not for students using the hosted app.

## Update and deploy

1. Review and format the source files. Use two spaces and LF line endings.
2. Run `npm run release` to generate matching hashes and execute all validation tests. No npm install is required.
3. Run `git add .` and `git --no-pager diff --cached --stat` to review changes.
4. Commit and push only if tests pass. Check the GitHub Pages deployment and test on real devices.

See [update instructions](docs/UPDATE_EXISTING.md), [deployment guide](docs/DEPLOYMENT_GUIDE.md), [student guide](docs/USER_GUIDE.md), [changelog](docs/CHANGELOG.md) and [QA report](docs/QA_REPORT.md).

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

# NurseLyt Reviewer v2.0.1

This is the deployable topic library update for the supplied NurseLyt v2.0.0 project. From **Study notes**, choose **Browse topics**. The 626 library entries point to 635 original notes. The question bank retains 1,096 questions, including 41 reference-only items. The 37 external practice sets need a connection.

- [Update your existing project on macOS](docs/UPDATE_EXISTING.md)
- [Deploy to a static host](docs/DEPLOYMENT_GUIDE.md)
- [Student guide](docs/USER_GUIDE.md)
- [Changes](docs/CHANGELOG.md), [QA report](docs/QA_REPORT.md) and [historical audit](docs/AUDIT_TRACKER.md)

## Local preview

Use Node.js 22 or 24 for release checks and Python 3 for the preview. There are no runtime package dependencies. In the project folder run

```sh
npm test
npm run serve
```

Open http://127.0.0.1:8000/ and stop the server with Control+C. Use a normal browser. Opening the HTML in a file viewer can disable features.

## Maintenance

The UI and topic reader are in `js/app.js` and `css/styles.css`. Local search runs in `js/search.js`. The scripts `js/boot.js`, `js/storage.js`, `js/pwa.js` and `sw.js` handle startup, saved progress and offline installation.

`data/content.js` contains the question bank, notes, revision maps and online catalog. `data/tracker-topics.json` holds checklist titles. Only after changing those inputs should you regenerate `data/topics.js` with `node scripts/build-topics.cjs`. Review the diff for changes to IDs and counts. The compatibility keys and service worker prefix retain the historical BoardReady name.

Format changes before running `npm run release`. That command refreshes the worker integrity table and runs the release checks. Use `npm test` to verify existing hashes without changing them. For browser tests see the QA report.

## Limits

This is an independent study tool. Review educational accuracy and permissions for third-party material before public redistribution. Progress stays in the browser. Save a backup before changing browsers, devices or hosting addresses.

Created by @joshoucreates\_ · NurseLyt Reviewer · 2026–2027

# Host NurseLyt v2.0.1

Use the [update guide](UPDATE_EXISTING.md) for the existing repository. The static project is ready to serve over HTTPS. It needs no API server or build step on the host.

## Files

Extract the project and keep its relative paths. For a hosting service that expects only public files, copy these entries together into the publishing directory.

- `index.html`, `sw.js`, `manifest.webmanifest` and `.nojekyll`
- `assets/icons/` and `css/styles.css`
- `data/content.js` and `data/topics.js`
- `js/app.js`, `js/boot.js`, `js/pwa.js`, `js/search.js` and `js/storage.js`

Keep source backups and student files out of the public directory. Keep the existing GitHub Pages repository and branch settings for an in-place update. Relative URLs also work in a subfolder. Changing domains or paths can separate the app from its old stored data and installed worker. Transfer progress by backup when moving.

## Integrity and offline access

Run `npm test` from the full project folder. Publish the release together. If you upload in stages, replace the service worker last. Keep file bytes unchanged during deployment. Automatic minification or injected scripts can invalidate integrity checks. Serve JavaScript, CSS, PNG and the manifest with the correct media types. Allow revalidation of the service worker and entry page.

## Verify on the actual site

1. Verify the footer shows V2.0.1 and the app reports **Ready for offline study**.
2. Open **Study notes → Browse topics** and check for 626 topics with filters cleared. Confirm a search for `D.K.A.` finds Diabetic Ketoacidosis.
3. Confirm **Back to topics** restores the results. Check the Mastered filter after marking a note.
4. Finish a short quiz, reopen and confirm your score. Export a backup and check the file was saved.
5. Enable airplane mode, reopen and repeat the search. External practice websites need a connection.
6. Check a real iPhone, iPad and Android phone in portrait and landscape. Verify large text, keyboard navigation, screen reader labels, the bottom bar and the exam report.

If the app remains on an older version, close every browser tab and installed window for this address. Reopen online after deployment completes. Inspect missing asset errors before retrying. Avoid clearing data. Browser progress has no server copy.

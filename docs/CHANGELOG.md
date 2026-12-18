# NurseLyt v2.0.1

- Replaced variable-width browser buttons with a responsive topic library. The same design works across seven presets and light or dark mode.
- Added a direct Browse topics action, mastery progress, subject badges, first-letter and collection filters, a clear action, a reader with a return path and 24 entries per page.
- Linked the short Acute Phase Management heading to the existing Diverticulitis note. Preserved all original note, topic and question IDs.
- Improved ranking for full titles, common abbreviations and dotted initials. Separated opposite electrolyte terms. Prepared the search index in batches and cached up to 24 ranked searches in memory.
- Updated the browser and release checks for the new interface and verified the in-place offline upgrade.

# NurseLyt v2.0.0

The supplied release introduced the NurseLyt brand, a shared topic library and offline keyword search on the BoardReady study bank.

# V1.4.11 — Safety, Reliability & Quality Assurance

- Protect study progress against stale-window writes with transactional checks and conflict handling (BR-01).
- Request persistent storage and record last backup request; no schema migration (BR-12).
- Exclude flagged questions from all new scored practice. Keep source ethics review and flagged records as reference; update dedicated CHN mock to 80 scorable items (BR-05).
- Fix option shuffling, preserve existing attempt order, and suppress incomplete note lead lines (BR-16, BR-18).
- Show live filter and scorable counts, disable unavailable choices and clear filters (BR-13).
- Improve exam semantics, dialog labels, touch targets and text scaling (BR-14).
- Add content lint, regression tests and optional Playwright smoke tests; document all 22 audit findings (BR-15).
- Preserve all study data, seven themes, progress keys, existing 25-attempt retention, offline assets and update lifecycle. Remove Finder metadata from release package.

# V1.4.10 — Practice question revisions

- Rewrote all 247 concept-recall items to test a specific finding, decision or distinction. Reworked 10 additional items with repeated wording or weak distractors.
- Distributed the correct choices across all four answer positions and retained answer shuffling during practice.
- Preserved question IDs for bookmarks, missed items and scheduled review. Previous answers resolve to their original choices and key. New attempts, retries and unanswered questions in saved sessions use the new wording.
- Made search tolerant of straight, curly and omitted apostrophes in names such as Conn’s disease.

# V1.4.9 — Search, practice and progress recovery

- Load the app scripts in parallel with the study data and prepare searchable text only when needed.
- Reuse the question list and timer during an exam. Check the deadline before accepting input and keep the last NCLEX answer editable when a student cancels submission.
- Clear stale difficulty filters when opening a drill from notes or progress.
- Save one snapshot when starting an exam or resetting appearance. Opening or closing an idle tab no longer writes progress over a newer session.
- Check section scores and saved breaks before restoring a backup. Recover missing local progress from the IndexedDB mirror.
- Check the offline file list with one cache query. Validate package and boot versions in the release tests.

# V1.4.8 — Clean source and release tooling

- Retain uploaded readable source formatting and unchanged educational data.
- Organize release documentation under `docs/`.
- Add npm build, test, release and serve commands without dependencies.
- Recompute cache integrity hashes and include an asset-based cache revision.
- Add optional formatting configuration and disable workspace format-on-save.
- Preserve existing study features and storage keys.

# BoardReady V1.4.7 — Mobile heading polish and deployment stability

- Removed the first-child focus outline that boxed the exam header and report eyebrow. Programmatic navigation still focuses the main landmark; keyboard controls retain visible focus.
- Added consistent heading line-height, exam title/timer/progress spacing and separation before the question card. Applied to all themes and screen sizes.
- Full PWA distribution includes all required JavaScript files, including `boot.js`, `pwa.js` and `storage.js`.
- Added read-only release validation for missing files, exact asset hashes, script syntax, manifest links, version alignment and embedded content counts.
- Service worker uses integrity-checked requests to reject missing or mismatched release assets during installation. A failed install removes its incomplete new cache, leaving the prior active cache alone. A cache miss can be repaired online only with matching release bytes.
- Startup checks and retry message for missing dependencies; online-only warning if PWA initialization fails after reviewer startup.
- Offline status checks compare the active worker release and app release. No forced reload or intentional progress deletion.
- Mobile results spacing and navigation fixes retained, plus minor wrapping polish.
- No changes to question bank, study notes, online sets, appearance presets, progress storage adapter, manifest identity or app icons.
- Standalone backup has updated version labels; hosted-only startup and service-worker features are not included there.
- Browser simulation and read-only preflight passed. Real browser service-worker installation and physical-device testing remain outstanding.

---

# V1.4.6 changelog

- Mobile bottom navigation moved outside sticky header; remains hidden during active exams to avoid accidental exits, returns on results and other pages.
- Removed full-main focus outline while preserving control focus styles. Corrected footer and safe-area spacing.
- Navigation scroll resets occur after rendering, including next/previous question, exam completion and Back to progress. Same-question interactions preserve position; instant feedback scrolls to rationale. Question list expanded state is preserved on same-question interactions.
- Results pagination and Back to progress have independent spacing; on phones the latter is full width. Exam controls use consistent touch-friendly grids.
- Disabled Previous on first question. Bumped service-worker cache release to 1.4.6. Kept storage key, manifest identity, content and all seven themes unchanged.
- No new study content. Real-device regression testing remains necessary.

# V1.4.6 — Mobile layout hotfix

- Prevent full-main focus outline from crossing the creator footer; retain control-level focus indication.
- Move phone bottom navigation outside the sticky header, reserve its space once, and keep it hidden during active exams.
- Reset scrolling after rendering a new page, question, section break or results. Preserve position on answer selection, flags, bookmarks and confidence changes; move to feedback when revealed.
- Align exam navigation buttons and review pagination, improve wrapping, disable Previous on the first question.
- Bump service worker release to 1.4.6; retain existing app identity, storage key and database implementation. No forced reload.
- Preserve all 1,096 questions, 635 topics, 37 online sets and seven themes. No clinical content revision.

## Previous release

# V1.4.5 changelog

- Added manifest, install icons, scoped service worker and offline readiness check.
- Added installation help and waiting-update notice without forced exam reload.
- Split styles, content, app, storage and PWA code into maintainable files without changing question records or study materials.
- Kept the legacy storage key and backup format; added a timestamped IndexedDB mirror to hosted mode. Local-file and hosted storage are separate, so transfer via backup/restore.
- Study goal and Reset study progress use independent columns with a 14px gap; mobile stacks them.
- Initial Reset all progress control uses selected theme accent and soft colors. Final destructive confirmation stays red.
- Refined mobile input font size, safe-area spacing, overflow handling and reduced-motion support.
- Standalone backup HTML retains content and Settings fixes, but not PWA installation/caching or hosted IndexedDB adapter.
- No new questions, no removed questions, no clinical audit or actual deployment in this release.

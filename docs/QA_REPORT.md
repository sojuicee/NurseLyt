# V1.4.11 QA report — Safety, Reliability & Quality Assurance

## Baseline and content preservation

Source: user-supplied V1.4.10 archive, Git archive commit `fbcf20be14dc08110f9ce14789729e21ae6406b3`. Original release gate and all 8 application tests passed before editing. `data/content.js` was not changed, including the 1,096 unique question records, 635 notes, 37 online sets, 257 revised items, and previous-question/recall maps. All seven palettes and storage keys remain. No clinical claims or question answer keys were rewritten. The old report and Claude's independent audit are preserved.

## New behavior

- BR-01: IndexedDB compare-and-write in a single transaction, Web Locks when available, queued same-window saves, early LocalStorage event conflict notification, explicit reload/unsaved-copy dialog. Save & exit waits for queued writes. Storage failure remains visible; no automatic progress merge or reset. If IndexedDB is unavailable and Web Locks are unavailable, LocalStorage comparison and events are best effort, not an atomic multi-window lock. Close other BoardReady windows and wait for saves before closing. Abrupt OS termination can still interrupt pending writes.
- BR-05: No warned item enters a new scored pool. Dedicated CHN mock has 80 items (96 minutes at the existing 1.2 minute rate). NCLEX ethics/management's 10 warned questions stay available as reference, not as a scored quiz. Imported flagged questions likewise remain reference-only. Full PNLE 500-item, NCLEX 85/150-item and custom modes remain. Saved incomplete sessions mark flagged items unscored without changing completed attempts.
- BR-12: Persistent-storage request where supported after a completed attempt. Last backup request date (not confirmation of successful disk write) stored separately; reminder when a backup is not recorded or is at least seven days old. Browser may deny persistence or evict data.
- BR-13: Conditional filter counts, scorable count, unavailable choices disabled, clear filters and disabled Start practice on zero scorable matches. No invented difficulty ratings. Hard remains unavailable.
- BR-14: Answer group labelled by stem, question navigation states announced, dynamically labelled dialogs, 44px note and palette targets, text scale for fixed text and headings. Retained prior focus and layout fixes.
- BR-16: Shuffle built-in items except explicit fixedOrder. Preserve stored option order and historical scoring.
- BR-18: Hide empty/one-word note introductions (31 under the stricter structural check); retain topics, definitions and bullets unchanged. Do not invent definitions.
- BR-15: Integrate structural content lint, storage and app tests; optional repeatable browser smoke suite.

## Executed tests

| Check | Result |
| --- | --- |
| Release gate, JS syntax and 12 required assets | Pass |
| Service-worker simulation (offline shell, integrity rejection, cache repair and updates) | Pass |
| Content lint and exact baseline content comparison | Pass |
| Node application tests | 12/12 passed |
| Node storage tests (including sequential stale writes, competing saves through simulated IDB/locks, rapid saves and persistence denial) | 10/10 passed |
| Chromium in-memory browser suite: safe pools, shuffling, filter states, accessible exam, scoring, backup date and layout | 6/6 passed |
| Layout: seven themes, light/dark, five widths, extra-large text, note targets and library overflow | Pass (70 Settings combinations) |
| Chromium actual hosted navigation, real multi-window saving and offline cold reopening | Not executed: environment rejects localhost navigation (`ERR_BLOCKED_BY_ADMINISTRATOR`) |
| Physical Safari/iOS/iPadOS/Android and VoiceOver/TalkBack | Pending |

The browser suite in `tests/browser-smoke.py` supports hosted and `--in-memory` modes. In-memory mode injects the source HTML, CSS and JS in Chromium with a stub storage adapter; it does not test actual IndexedDB, service workers or network deployment. The Node storage fixture models transaction ordering and locks rather than real browser timing. Run the hosted suite on the developer Mac and real-device acceptance checks before widening distribution. Node tests, browser tests and content results are reproducible using the commands in README. `npm test` does not require dependencies. Optional Playwright is development-only.

## Remaining risks and deferred work

All 22 Claude findings appear in `AUDIT_TRACKER.md`; high-priority BR-02 permanent score archive, BR-03 safe apply-now updates, BR-04 cue bias and BR-06 permissions remain open. No schema migration or new permanent archive in this release. The existing last-25 detailed-attempt retention limit remains, so export a backup before updating and preserve earlier backups. BR-08/09/10/11 are also deferred to the data-model release. Content lint is structural, not clinical verification. Known flagged items remain in the library for historical/reference compatibility. Educator review and redistribution permission are required before wider distribution. PWA identity, manifest and worker lifecycle are unchanged apart from the version/hash metadata. Existing older app versions cannot enforce the new storage guard; close all old windows before reopening V1.4.11.

# V1.4.10 QA report

Revised all 247 definition-based concept questions and 10 other practice items. The new choices use clinical findings, care decisions or related terms. For example, Q0634 asks about the aldosterone and renin pattern in Conn’s disease. The 247 recall keys occupy positions A through D 62, 62, 62 and 61 times respectively before shuffling.

The automatic checks found four distinct options, one valid answer and no verbatim option embedded in the question for all 257 revisions. None of these choices repeats a complete study-note definition. All 1,096 question IDs, 635 notes and 37 online sets were retained. These checks cover wording and scoring. Independent clinical review remains pending.

The old text, options, answers and rationales for all 257 items were compared against V1.4.9. Chromium testing covered an upgrade from V1.4.8 with a saved answer to Q0634. Offline, the old choice and the revised answer both scored correctly in their respective attempts, and the bookmark and both scores persisted on reload. The application tests also cover restoring an old backup with a mix of answered and unanswered items.

`npm run release` passed all release, service-worker and eight application tests. The release also passed the Chromium checks for mobile and desktop practice, backup restoration, exam timing and storage recovery.

# V1.4.9 QA report

The original release checks passed after restoring the missing `.nojekyll` file and reconstructing all four supplied icon sizes and variants. All 12 original assets matched the SHA-256 digests in the V1.4.8 worker. The V1.4.9 study data, stylesheet, manifest and icons match those same original files byte for byte.

## Performance

| Measurement | V1.4.8 | V1.4.9 |
|---|---:|---:|
| Median answer update in a 1,000-question drill | 5.8 ms | 2.0 ms |
| Calls to normalize text at startup | 7,237 | 5,506 |
| Calls to normalize text per repeated all-subject notes search | 635 | 1 |
| Progress snapshots written to local storage on a fresh launch | 1 | 0 |
| Progress snapshots written to local storage at exam start | 2 | 1 |

The timing is the median of five run medians per version in headless Chromium 156 at 390 × 844 CSS pixels with service workers blocked. Each run alternated between the first two options, discarded three warm-up selections and measured 30 more. Each measurement included the synchronous answer handler, local save and layout. It excluded background IndexedDB completion and screen presentation. The first search now prepares the text it needs. Actual device timings will vary.

## Verification

- `npm run release` passed integrity, version, syntax, content-count, service-worker and application checks. The study library contains 1,096 questions, 635 topics and 37 online sets.
- In Chromium at 375 × 812 and 1280 × 850, browser checks covered navigation, question filters, note mastery, keyboard focus, bookmarks, feedback, scoring, all advertised exam sizes, timer expiry and cancellation on the last NCLEX question.
- The installed V1.4.8 worker kept an active practice session while V1.4.9 waited. The updated app recovered the answer, bookmark and flag after closing and reopening, including offline reload.
- Browser checks covered export, reset, valid and invalid restores, import deduplication, recovery from an IndexedDB snapshot, closing a stale tab and restricted storage.

Testing used local HTTP on loopback. Physical iPhone, iPad and Android installation, the production host and clinical accuracy require separate verification.

# V1.4.8 QA report

The uploaded formatted source files were compared against the previous V1.4.7 repair package. All eight text-based cached assets differed at byte level; the evaluated content object was identical. Original icons were recovered from the prior package because icon files were not uploaded separately. The study-data content and question IDs are unchanged. No independent clinical audit was undertaken.

The complete package uses the user's already formatted source with fresh SHA-256 hashes, a new release identifier and a cache revision based on the asset list. Existing style layers and app logic are retained rather than undertaking a risky structural rewrite. The tests check the exact asset bytes, required files, syntax, manifest, counts and simulated service-worker operations. Actual browser/device storage, deployment and installation remain separate acceptance tests.

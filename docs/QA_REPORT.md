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

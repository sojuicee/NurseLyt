# BoardReady audit tracker

Baseline: Claude’s independent V1.4.10 audit, included unchanged as `INDEPENDENT_AUDIT.html`. Baseline source: user-supplied V1.4.10 archive at commit fbcf20be14dc08110f9ce14789729e21ae6406b3. This tracker records the implementation and evidence for V1.4.11. No clinical or licensing finding is independently verified.

| ID | Severity | Finding | Target | Status | Acceptance plan |
|---|---|---|---|---|---|
| BR-01 | high | A stale window can silently overwrite newer progress | 1.4.11 | Implemented; simulated tests passed; real-origin test pending | Transactional compare-and-write in IndexedDB; Web Locks where supported; queued same-window writes and explicit conflict dialog. Sequential LocalStorage guard only if both atomic mechanisms unavailable. |
| BR-02 | high | Only the last 25 exam attempts are kept; older scores are deleted | 1.4.12 | Open — deferred | Permanent score summary archive; retain detailed attempts separately. Do not alter the 25-attempt limit in this patch. |
| BR-03 | high | Updates wait until every window is closed, and students cannot trigger them | 1.5.0 | Open — deferred | Student-triggered update only when safe; coordinate all clients and test device lifecycle. |
| BR-04 | high | The correct option is usually the longest one | Content track | Open — deferred | Lint cue bias by source. Rewrite distractors only in a dedicated clinically reviewed content release. |
| BR-05 | high | Known-flawed items are scored in two exams | 1.4.11 | Implemented; automated and DOM checks passed | All new scored pools exclude warned questions, including custom drills and imported items; CHN 80 items; ethics 10 reference-only. Resumed flagged items unscored; completed history untouched. |
| BR-06 | high | Provenance and redistribution rights of third-party content are not recorded | Content track | Open — deferred | Record origins and verified permissions; replace unlicensed material or obtain permission before wider public distribution. |
| BR-07 | med | Mock exams draw almost the whole question pool every time | 1.5.0 | Open — deferred | Prefer unseen questions and display pool exposure without implying readiness. |
| BR-08 | med | Saved state is trusted on load; malformed data can lock the app | 1.4.12 | Open — deferred | Tolerant state validation and recoverable raw snapshots. |
| BR-09 | med | Backups can become unrestorable after a question is revised again | 1.4.12 | Open — deferred | Versioned backup envelope and restore fixtures for older revisions. |
| BR-10 | med | Old attempts are re-graded against the current answer key | 1.4.12 | Open — deferred | Attempt snapshots and immutable historical scoring; retain existing V1.4.10 revision maps. |
| BR-11 | med | No safety net before restore, reset, or replacing a saved exam | 1.4.12 | Open — deferred | Recovery snapshot before restore, reset or session replacement. |
| BR-12 | med | No request for persistent storage and no backup reminders | 1.4.11 | Implemented; simulated and DOM tests passed | Request persistence after first completed attempt; backup request date stored separately, reminder after seven days or no recorded backup. Browser may deny persistence. |
| BR-13 | med | Difficulty labels are mostly rules, and “Hard” always returns nothing | 1.4.11 | Implemented; automated and DOM checks passed | Accurate conditional counts, disabled unavailable options, reset filters and scorable count. Difficulty remains estimated; no invented Hard ratings. |
| BR-14 | med | Exam screen and text-size gaps for assistive technology | 1.4.11 | Implemented; DOM/layout tests passed; AT pending | Answer group and palette states, dynamic dialog labels, 44px note/palette targets, scaled fixed text. Real VoiceOver/TalkBack pending. |
| BR-15 | med | Critical flows are untested and the Chromium checks are not in the repo | 1.4.11 | Implemented in part; 22 Node tests and 6 DOM suites passed | Content lint, storage race, practice pools and browser smoke script added. Three hosted-browser checks remain pending; broader end-to-end and CI deferred. |
| BR-16 | low | A loose pattern stops 26 questions from being shuffled | 1.4.11 | Implemented; tests passed | Explicit fixedOrder flag; built-ins audited for positional options; deterministic and repeated shuffle checks passed. |
| BR-17 | low | Timed sections auto-submit when reopened after the deadline | 1.5.0 | Open — deferred | Practice-only pause policy; preserve strict exam simulation timing. |
| BR-18 | low | 22 study notes have empty or one-word definitions | 1.4.11 | Implemented; tests passed | Suppress 31 empty or one-word introductions with the stricter check; retain every note and bullet. Duplicate Nutrition topic remains unchanged. |
| BR-19 | low | Navigation: no back-button support, orphaned screens, heavy Home header | 1.5.0 | Open — deferred | Routing/back navigation with exam guard and less intrusive offline panel. |
| BR-20 | low | Structure and hard-coded patches make changes risky | Later | Open — deferred | Incremental modularization and CSS consolidation with regression coverage. |
| BR-21 | low | No exploitable XSS found; hardening opportunities remain | Later | Open — deferred | Event delegation, output validation, CSP and origin isolation review. |
| BR-22 | info | Small release-hygiene items | 1.5.0 | Open — deferred | Central release metadata, line-ending protection, install metadata and icons. Preserve cache identity. |

## Evidence and limitations

- All 22 audit findings tracked. Deferred findings are open, not resolved. BR-04 statistics are measured by the new lint test; cue-bias corrections and educator review remain separate.
- V1.4.10 source passed its release gate before edits. The complete content.js (including all question revisions and old answer maps) is byte-identical to the supplied archive.
- Tests exercise sequential and simultaneous competing writes in simulated stores. Real browser multi-window storage, installed-app lifecycle, offline reopening and physical devices must be tested against deployment.
- V1.4.12 storage schema and permanent score archive are deliberately not introduced; existing 25-attempt history limit remains. Existing backups retain their format and keys.
- A stale window can export its unsaved copy, but automatic merging is intentionally not attempted. If both IndexedDB and Web Locks are unavailable, LocalStorage guards cannot guarantee atomic concurrent writes. Use one active window in that situation.
- Clinical accuracy, third-party permission, accessibility with actual assistive technology, and production deployment remain unverified.

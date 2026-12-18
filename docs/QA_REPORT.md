# NurseLyt v2.0.1 quality report

Baseline was the supplied NurseLyt v2.0.0 project. The update retains its local storage keys, app scope, seven themes, original topic IDs, original questions and note mastery. The archive excludes the supplied Git metadata. No remote deployment was performed.

| Check              | Local result                                                                                 |
| ------------------ | -------------------------------------------------------------------------------------------- |
| Release validation | 14 offline assets passed SHA-256 integrity, manifest and version checks                      |
| Node tests         | 32 passed covering the app, storage and search                                               |
| Service worker     | Simulated install, rejection, cache retention, activation and repair passed                  |
| Content comparison | Parsed study data and topic records matched the supplied v2.0.0 release                      |
| Browser tests      | 11 of 11 suites passed over localhost in headless Chromium 133                               |
| Upgrade checks     | The 2.0.0 to 2.0.1 update passed on two separate test paths, `/BoardReady/` and `/NurseLyt/` |
| Format             | Prettier for release source, Black for Python and a deterministic generator for topic data   |

The layout test measured equal card widths, spacing, minimum heights and horizontal overflow at 320, 375, 390, 430, 600, 748, 768, 820, 860, 1024, 1280 and 1440 CSS pixels. It exercised all seven presets in light and dark mode with normal and extra-large text. The reader, partial and completed mastery, pagination, no matches, filter resets, offline search and return flow have separate checks. The browser script now checks v2.0.1 and loads both search and topic scripts in its optional in-memory mode.

The catalog has 626 entries, including one cross-reference. Nine titles span subjects. All 635 note IDs remain intact. The PNLE tracker filter shows 479 distinct library entries after grouping. The header counts individual mastered notes. The 1,096 built-in questions include 41 excluded from new scored practice. The 37 online collections require an internet connection.

The upgrade test used temporary profiles with an existing cache, an attempt, a saved quiz, a theme, a bookmark and a mastered note. Both runs retained the same path across versions. They do not test a move between URLs. The existing 25-report history limit remains.

## Repeat checks

Run `npm test` to verify the packaged release. To exercise a fresh local browser, install Playwright in a Python environment. The optional upgrade and comparison commands take an extracted original project directory.

```sh
python3 -m pip install playwright
python3 -m playwright install chromium
npm run test:browser
python3 tests/upgrade.py /path/to/v2.0.0/NurseLyt
python3 tests/upgrade.py /path/to/v2.0.0/NurseLyt --path NurseLyt
node tests/content-lint.cjs . /path/to/v2.0.0/NurseLyt
```

See [release logs](RELEASE_TEST_RESULTS.txt), [browser and upgrade logs](BROWSER_TEST_RESULTS.txt) and [content lint](CONTENT_LINT_RESULTS.txt). The historical [audit tracker](AUDIT_TRACKER.md) records the 22 prior findings. This interface patch leaves open content and storage items for separate review.

## Limitations

Headless Chromium does not establish physical iPhone, iPad, Android, Safari, VoiceOver or TalkBack compatibility. Test on devices before broad rollout. This release has no independent clinical accuracy review, third-party redistribution review or live production check. Search terms are discovery aids only.

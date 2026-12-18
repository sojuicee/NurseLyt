"""Optional development-only Playwright suite. Serves a local project, never the live site.
Uses a temporary browser profile. No existing study progress is accessed or changed.
Run: python3 tests/browser-smoke.py
Optional --in-memory skips origin-dependent checks.
Requires: pip install playwright; python3 -m playwright install chromium
"""

import argparse
import functools
import http.server
import json
import os
import re
from pathlib import Path
import threading

from playwright.sync_api import sync_playwright

VIEWPORTS = {
    320: 568, 375: 812, 390: 844, 414: 896, 430: 932, 600: 900, 768: 1024,
    820: 1180, 1024: 768, 1280: 800, 1366: 768, 1440: 900, 1920: 1080,
}


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def wait_app(page, url):
    page.goto(url, wait_until="load", timeout=15000)
    page.wait_for_function("typeof window.BRAppRelease === 'string'", timeout=15000)
    return page.evaluate("window.BRAppRelease")


def run_suite(browser, url, root, in_memory):
    results = []

    def run(name, test, hosted_only=False):
        if in_memory and hosted_only:
            results.append((name, "SKIP", "Requires a hosted origin"))
            print(*results[-1], sep=" | ", flush=True)
            return
        context = browser.new_context(viewport={"width": 390, "height": 844})
        try:
            page = context.new_page()
            page.set_default_timeout(5000)
            errors = []
            page.on("pageerror", lambda exc: errors.append(str(exc)))
            page.on("dialog", lambda dialog: dialog.accept())
            if in_memory:
                html = (root / "index.html").read_text()
                html = re.sub(r"<link\b[^>]*>", "", html)
                html = re.sub(r"<script\b[^>]*\bsrc=[^>]*>\s*</script>", "", html)
                page.set_content(html, wait_until="domcontentloaded")
                page.add_style_tag(content=(root / "css/styles.css").read_text())
                page.evaluate("""() => {
                  const items = new Map();
                  Object.defineProperty(window, 'localStorage', {value: {
                    getItem: key => items.get(key) ?? null,
                    setItem: (key, value) => items.set(key, String(value)),
                    removeItem: key => items.delete(key),
                  }});
                  window.BRStorage = {initial:{}, available:true, save:()=>true,
                    requestPersistence:async()=>false, flush:async()=>true};
                }""")
                for path in (
                    "data/content.js",
                    "data/topics.js",
                    "js/search.js",
                    "js/app.js",
                ):
                    page.add_script_tag(content=(root / path).read_text())
            else:
                wait_app(page, url)
            require(page.evaluate("window.BRAppRelease") == "2.0.2", "Wrong release")
            test(context, page)
            require(not errors, str(errors))
            results.append((name, "PASS", ""))
        except Exception as error:
            results.append((name, "FAIL", str(error)))
        finally:
            context.close()
        print(*results[-1], sep=" | ", flush=True)

    def stale_window(context, a):
        b = context.new_page()
        b.on("dialog", lambda dialog: dialog.accept())
        wait_app(b, url)
        a.evaluate("""() => {
          const q = BANK.find(x => !x.warning && x.answers.length === 1);
          setup('drill', q.np, [q.id]);
          startConfigured();
          choose(q.answers[0]);
          complete();
        }""")
        attempt = a.evaluate("state.history[0].id")
        a.wait_for_function(
            "JSON.parse(localStorage.getItem('boardready2027-v1') || '{}').history?.length > 0"
        )
        # The older window attempts to write after the first window saved.
        b.evaluate("async () => {toggleBookmark(BANK[0].id); await BRStorage.flush();}")
        b.wait_for_selector("#storage-conflict[open]")
        b.reload()
        b.wait_for_function("!!window.BRAppRelease")
        require(
            b.evaluate("id => state.history.some(r => r.id === id)", attempt),
            "BR-01: completed attempt was lost",
        )

    def safe_pools(_context, page):
        for mode in (
            "exact",
            "rnsource",
            "subject",
            "full",
            "mockfull",
            "custom",
            "rn85",
            "rn150",
            "drill",
            "smart",
            "quick",
            "due",
        ):
            data = page.evaluate(
                """mode => {
                  state.session = null;
                  const drill = ["drill", "smart", "quick", "due"].includes(mode);
                  const warned = BANK.filter(q => q.warning).slice(0, 10).map(q => q.id);
                  setup(mode, "NP1", drill ? warned : null);
                  if (dlg.open) startConfigured();
                  const session = state.session;
                  if (dlg.open) dlg.close();
                  const items = session?.sections.flatMap(section => section.items) || [];
                  const flaggedScored = items
                    .filter(item => !item.unscored && map.get(item.id)?.warning)
                    .map(item => item.id);
                  return { count: items.length, flaggedScored };
                }""",
                mode,
            )
            require(
                not data["flaggedScored"],
                f"BR-05: {mode} scores flagged questions: {data['flaggedScored']}",
            )
            expected = {
                "exact": 80,
                "rnsource": 0,
                "subject": 100,
                "full": 500,
                "mockfull": 500,
                "custom": 25,
                "rn85": 85,
                "rn150": 150,
                "drill": 0,
                "smart": 0,
                "quick": 0,
                "due": 0,
            }
            require(data["count"] == expected[mode], f"Wrong {mode} item count: {data}")

    def shuffle(_context, page):
        unchanged = page.evaluate("""() => {
          return BANK.filter(q => !q.fixedOrder && q.options.length >= 2).filter(q => {
            const identity = q.options.map((_, i) => i).join(',');
            return Array.from({ length: 32 }, () => makeItem(q).order.join(","))
              .every(order => order === identity);
          }).map(q => q.id);
        }""")
        require(not unchanged, f"BR-16: items never shuffled in 32 trials: {unchanged}")

    def filters(_context, page):
        page.evaluate("go('bank')")
        page.locator("#banksearch").fill("__boardready_no_match_8b1b2__")
        require(
            "0" in page.locator("#bankcount").inner_text(),
            "BR-13: no zero-result count",
        )
        start = page.get_by_role("button", name="Start practice", exact=True)
        require(
            start.count() == 0 or start.is_disabled(),
            "BR-13: empty pool can still start practice",
        )
        clear = page.get_by_role("button", name="Clear filters", exact=False).first
        require(clear.is_visible(), "BR-13: no clear-filters action")
        clear.click()
        require(
            page.locator("#banksearch").input_value() == "",
            "BR-13: search was not cleared",
        )
        options = page.locator("#app select option").evaluate_all(
            "els => els.map(e => ({value:e.value, text:e.textContent, disabled:e.disabled}))"
        )
        require(
            any(x["disabled"] for x in options),
            "BR-13: expected a disabled empty category",
        )

    def exam_accessibility(_context, page):
        page.evaluate("""() => {
          const q = BANK.find(x => !x.warning && x.answers.length === 1);
          setup('drill', q.np, [q.id]);
          startConfigured();
          choose(q.answers[0]);
          flag();
        }""")
        labels = page.locator(".palette button").evaluate_all(
            "els => els.map(e => e.getAttribute('aria-label') || '')"
        )
        require(
            any("answered" in x.lower() and "flagged" in x.lower() for x in labels),
            "BR-14: palette does not expose answered and flagged state",
        )
        # Either a semantic fieldset or a labelled ARIA group is acceptable.
        grouped = page.locator(".option").first.evaluate(
            "e => !!e.closest('fieldset, [role=group], [role=radiogroup]')"
        )
        require(grouped, "BR-14: answer choices have no semantic group")
        require(
            page.locator("#dlg").get_attribute("aria-labelledby")
            == "active-dialog-title",
            "Dialog label missing",
        )
        page.evaluate("checkAnswer(); complete()")
        require(page.locator("#resultitems").count() == 1, "Missing result screen")
        require(
            page.evaluate(
                "state.history[0].total === 1 && state.history[0].right === 1"
            ),
            "Scoring regression",
        )

    def layout(_context, page):
        page.evaluate("state.preferences.text='extra'; applyPreferences()")
        presets = page.evaluate("PRESETS.map(p => p.id)")
        require(len(presets) == 7, "Theme preset count changed")
        for width, height in VIEWPORTS.items():
            page.set_viewport_size({"width": width, "height": height})
            for preset in presets:
                for theme in ("light", "dark"):
                    page.evaluate(
                        """([preset, theme]) => {
                          state.preferences.preset = preset;
                          state.preferences.theme = theme;
                          applyPreferences();
                          go("settings");
                        }""",
                        [preset, theme],
                    )
                    require(
                        page.evaluate(
                            "document.documentElement.scrollWidth <= innerWidth + 1"
                        ),
                        f"Overflow: {width} {preset} {theme}",
                    )
            page.evaluate("go('notes')")
            targets = page.locator("#notelist summary").evaluate_all(
                "els => els.map(e => e.getBoundingClientRect().height)"
            )
            require(bool(targets), "No study notes rendered")
            require(
                min(targets) >= 44,
                f"BR-14: study note tap target under 44px at {width}px",
            )
            page.evaluate("openBank()")
            require(
                page.evaluate("document.documentElement.scrollWidth <= innerWidth+1"),
                f"Library overflow at {width}",
            )
        measure = """text => {
          state.preferences.text = text;
          applyPreferences();
          return parseFloat(getComputedStyle(document.querySelector(".source")).fontSize);
        }"""
        normal = page.evaluate(measure, "normal")
        large = page.evaluate(measure, "extra")
        require(large > normal, "Secondary text did not scale")

    def backup(_context, page):
        page.evaluate("go('settings')")
        require(
            "Not recorded" in page.locator("#backup-status").inner_text(),
            "Backup age missing",
        )
        with page.expect_download() as download:
            page.get_by_role("button", name="Download backup").click()
        require(
            download.value.suggested_filename.endswith("Progress.json"),
            "Wrong backup filename",
        )
        require(
            "0 days ago" in page.locator("#backup-status").inner_text(),
            "Backup date not updated",
        )

    def concurrent_windows(context, first):
        second = context.new_page()
        wait_app(second, url)
        first.evaluate(
            "() => {setTimeout(()=>BRStorage.save({history:[{id:'A'}]}),1000)}"
        )
        second.evaluate(
            "() => {setTimeout(()=>BRStorage.save({history:[{id:'B'}]}),1000)}"
        )
        first.wait_for_timeout(1800)
        require(
            first.evaluate("BRStorage.conflicted")
            != second.evaluate("BRStorage.conflicted"),
            "Expected one conflict",
        )
        durable = first.evaluate(
            "JSON.parse(localStorage.getItem('boardready2027-v1')).history[0].id"
        )
        require(durable in ("A", "B"), "No committed snapshot")
        winner = first if durable == "A" else second
        require(not winner.evaluate("BRStorage.conflicted"), "Winning snapshot lost")

    def offline(context, page):
        page.wait_for_function("!!navigator.serviceWorker.controller", timeout=30000)
        page.locator('.pwa-panel[data-ready="true"]').wait_for(timeout=30000)
        page.get_by_role("button", name="App help").click()
        require("Home Screen" in page.locator("#dialogbody").inner_text(), "Install guidance")
        page.keyboard.press("Escape")
        context.set_offline(True)
        try:
            page.reload(wait_until="load", timeout=15000)
            page.wait_for_function("!!window.BRAppRelease", timeout=15000)
            require(
                page.evaluate("BANK.length") == 1096,
                "Offline question bank count changed",
            )
        finally:
            context.set_offline(False)

    def library_layout(_context, page):
        page.evaluate("go('review')")
        page.get_by_role("button", name="Browse topics", exact=True).click()
        cards = page.locator("#topiclist .topiccard")
        require(
            cards.count() == 24
            and page.locator("#topiccount").inner_text() == "626 topics",
            "Wrong library size",
        )
        for width in [*VIEWPORTS, 748, 860]:
            page.set_viewport_size({"width": width, "height": 820})
            problems = page.evaluate("""() => {
              const failures = [];
              for (const text of ["normal", "extra"]) {
                for (const preset of PRESETS) {
                  for (const theme of ["light", "dark"]) {
                    Object.assign(state.preferences, { text, preset: preset.id, theme });
                    applyPreferences();
                    const list = document.querySelector("#topiclist");
                    const box = list.getBoundingClientRect();
                    const cards = [...list.querySelectorAll(".topiccard")];
                    const [first, next, last] = cards.map(c => c.getBoundingClientRect());
                    const uneven = cards.some(card => {
                      const rect = card.getBoundingClientRect();
                      return Math.abs(rect.width - first.width) > 1 ||
                        card.scrollWidth > card.clientWidth + 1 || rect.height < 44;
                    });
                    const spacing = innerWidth >= 860
                      ? next.left - first.right < 9 || last.top - first.bottom < 8
                      : next.top - first.bottom < 8;
                    const overflow = document.documentElement.scrollWidth > innerWidth + 1;
                    const aligned = Math.abs(box.left - first.left) <= 1 &&
                      Math.abs(box.right - next.right) <= 1;
                    if (uneven || spacing || overflow || !aligned) {
                      failures.push([text, preset.id, theme]);
                    }
                  }
                }
              }
              return failures;
            }""")
            require(not problems, f"Layout problems at {width}px: {problems}")
        page.set_viewport_size({"width": 320, "height": 640})
        page.evaluate("topicview.page=26;renderTopics()")
        require(
            cards.count() == 2
            and page.get_by_role("button", name="Next", exact=True).is_disabled(),
            "Last page",
        )
        page.get_by_role("button", name="Previous", exact=True).click()
        require(cards.count() == 24 and page.evaluate("topicview.page===25"), "Paging")
        page.locator("#topics-letter").select_option("T")
        require(
            page.evaluate(
                "topicview.page === 0 && [...document.querySelectorAll('.topic-copy strong')]"
                ".every(e => e.textContent.startsWith('T'))"
            ),
            "Letter filter",
        )
        page.locator("#clear-topics").click()
        page.locator("#topics-status").select_option("tracker")
        require(page.locator("#topiccount").inner_text() == "479 topics", "Tracker")
        page.locator("#topicsearch").fill("xyzzyxyzzy")
        require(
            cards.count() == 0 and page.locator(".topic-empty").is_visible(),
            "No results state",
        )
        page.locator("#clear-topics").click()
        require(cards.count() == 24, "Clear filters")
        page.locator("#topicsearch").fill("heart failure")
        page.locator("#topics-np").select_option("NP3")
        cards.first.click()
        require(
            page.locator(".topic-reader h1").inner_text() == "Heart Failure",
            "Exact title rank",
        )
        require(page.locator(".master-control").count() == 2, "Two linked notes")
        require(
            page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),
            "Reader overflow",
        )
        page.locator(".master-control input").first.check()
        page.locator(".library-back").click()
        require(
            page.locator("#topicsearch").input_value() == "heart failure"
            and page.locator("#topics-np").input_value() == "NP3",
            "Lost result context",
        )
        require("1 mastered" in cards.first.inner_text(), "Partial mastery")
        cards.first.click()
        page.locator(".master-control input").last.check()
        page.locator(".library-back").click()
        page.locator("#topics-status").select_option("done")
        require(
            cards.count() == 1 and page.locator(".topic-complete").is_visible(),
            "Mastery filter",
        )
        page.locator("#clear-topics").click()
        page.locator("#topicsearch").fill("acute phase management")
        cards.first.click()
        require(
            "Diverticulitis" in page.locator(".topic-reader h1").inner_text(),
            "Unlinked tracker entry",
        )

    def library_saved(context, page):
        page.evaluate("go('topics')")
        page.locator("#topicsearch").fill("HTN")
        page.locator(".topiccard").first.click()
        require(
            page.locator(".topic-reader h1").inner_text() == "Hypertension",
            "HTN result",
        )
        page.locator(".master-control input").first.check()
        page.evaluate("BRStorage.flush()")
        page.wait_for_function("!!navigator.serviceWorker.controller", timeout=30000)
        context.set_offline(True)
        page.reload()
        page.wait_for_function("!!window.BRAppRelease")
        page.evaluate("go('topics')")
        page.locator("#topics-status").select_option("done")
        require(
            "Hypertension" in page.locator(".topiccard").first.inner_text(),
            "Offline saved note",
        )
        page.locator("#clear-topics").click()
        page.locator("#topicsearch").fill("D.K.A.")
        require(
            "Diabetic Ketoacidosis" in page.locator(".topiccard").first.inner_text(),
            "Offline search",
        )
        page.locator("#clear-topics").click()
        page.evaluate("view.kind='missed';view.difficulty='hard'")
        page.locator("#topicsearch").fill("Hypertension")
        page.locator(".topiccard").first.click()
        page.get_by_role("button", name="Practice this topic").click()
        require(
            page.evaluate(
                "filtered().some(x=>!x.warning) && view.kind==='all' && view.difficulty==='all'"
            ),
            "Stale drill filter",
        )
        context.set_offline(False)

    def screen_geometry(_context, page):
        page.evaluate("""() => {
          state.preferences.text = "extra";
          state.preferences.theme = "dark";
          applyPreferences();
          setup("drill", "NP1", ["Q0001", "Q0002"]);
          startConfigured();
          choose(0);
          flag();
        }""")
        measure = """() => {
          const problems = [];
          if (document.documentElement.scrollWidth > innerWidth + 1) problems.push("overflow");
          const seen = new Set();
          for (const el of document.querySelectorAll("[id]")) {
            if (seen.has(el.id)) problems.push("duplicate id " + el.id);
            seen.add(el.id);
          }
          const controls = "button, select, summary, .topiccard, .stem, .exam-title, h1";
          for (const control of document.querySelectorAll(controls)) {
            if (!control.clientWidth) continue;
            const box = control.getBoundingClientRect();
            // Heading glyphs can extend past line boxes when overflow is visible.
            const clipsY = getComputedStyle(control).overflowY !== "visible";
            if (box.left < -1 || box.right > innerWidth + 1 ||
                control.scrollWidth > control.clientWidth + 1 ||
                (clipsY && control.scrollHeight > control.clientHeight + 1)) {
              problems.push("clipped " + control.outerHTML.slice(0, 80));
            }
          }
          const groups = ".grid, .footnav, .between, .pagebuttons, .flex, .result-actions, " +
            ".mobile-bottom-nav, .toolbar, .weekly, .library-tools, .topiccard, .stats";
          for (const group of document.querySelectorAll(groups)) {
            const boxes = [...group.children]
              .filter(el => el.clientWidth)
              .map(el => el.getBoundingClientRect());
            for (let i = 0; i < boxes.length; i++) {
              const a = boxes[i];
              for (const b of boxes.slice(i + 1)) {
                const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
                const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
                if (overlapX > 1 && overlapY > 1) problems.push("overlap " + group.className);
              }
            }
          }
          return problems;
        }"""

        def inspect(screen):
            problems = page.evaluate(measure)
            require(not problems, f"{screen} {page.viewport_size}: {problems[:3]}")

        for screen in ("exam", "result", "history", "home", "topics", "settings"):
            if screen == "result":
                page.evaluate("complete()")
                page.locator("#resultfilter").select_option("flag")
                require(page.locator(".reviewitem").count() == 1, "Flag review")
                page.locator("#resultfilter").select_option("all")
            else:
                page.evaluate("name => go(name)", screen)
            for width, height in VIEWPORTS.items():
                page.set_viewport_size({"width": width, "height": height})
                inspect(screen)

    def navigation_and_appearance(_context, page):
        for width, height in VIEWPORTS.items():
            page.set_viewport_size({"width": width, "height": height})
            mobile = page.locator(".mobile-bottom-nav")
            require(mobile.is_visible() == (width <= 600), f"Wrong navigation at {width}")
            if width <= 600:
                for name in ("home", "review", "practice", "history", "settings"):
                    mobile.locator(f'[data-page="{name}"]').click()
                    require(page.evaluate("page") == name, f"Wrong mobile page at {width}")
        page.evaluate("go('settings')")
        for preset in page.evaluate("PRESETS.map(p => p.id)"):
            page.locator(f'input[value="{preset}"] + .preset-inner').click()
            require(page.evaluate("state.preferences.preset") == preset, "Preset not selected")
            for mode in ("dark", "light"):
                page.emulate_media(color_scheme=mode)
                page.locator("#appearancemode").select_option("system")
                require(
                    page.evaluate("getComputedStyle(document.documentElement).colorScheme") == mode,
                    f"System appearance {preset} {mode}",
                )
                colors = page.evaluate("getComputedStyle(document.body).backgroundColor")
                page.locator("#appearancemode").select_option(mode)
                require(
                    colors == page.evaluate("getComputedStyle(document.body).backgroundColor"),
                    f"System palette {preset} {mode}",
                )

    def transfer(_context, page):
        page.evaluate("""async () => {
          go("notes");
          document.querySelector("#notelist input").click();
          toggleBookmark("Q0001");
          await BRStorage.flush();
          go("settings");
        }""")
        with page.expect_download() as download:
            page.get_by_role("button", name="Download backup").click()
        require(download.value.suggested_filename == "NurseLyt_V2.0.2_Progress.json", "Version")
        data = json.loads(download.value.path().read_text())
        require(data["mastered"] and data["bookmarks"], "Missing progress")
        page.evaluate("resetProgressDialog()")
        page.locator("#resetconfirm").check()
        page.locator("#resetcommit").click()
        page.evaluate("restoreDialog()")
        field = page.locator("#restorefile")
        field.set_input_files({"name": "bad.json", "mimeType": "application/json", "buffer": b"{"})
        page.get_by_role("button", name="Restore", exact=True).click()
        page.wait_for_function("document.querySelector('#restorestatus').textContent.length > 0")
        require(not page.evaluate("state.bookmarks.Q0001"), "Failed restore changed progress")
        field.set_input_files({
            "name": "backup.json",
            "mimeType": "application/json",
            "buffer": json.dumps(data).encode(),
        })
        page.get_by_role("button", name="Restore", exact=True).click()
        page.wait_for_function("page === 'home' && !BRStorage.pending")
        page.reload()
        page.wait_for_function("!!window.BRAppRelease")
        require(page.evaluate("state.mastered") == data["mastered"], "Mastery lost")
        require(page.evaluate("state.bookmarks") == data["bookmarks"], "Bookmarks lost")

    def import_safety(_context, page):
        page.evaluate("importDialog()")
        source = page.locator("#importfile")
        button = page.get_by_role("button", name="Import", exact=True)
        marker = '<b id="injected">SafeLabel</b>'
        question = {
            "np": "NP2",
            "q": marker,
            "options": [marker, "Other"],
            "answers": [1],
            "rationale": marker,
            "context": marker,
        }

        def upload(questions):
            source.set_input_files({
                "name": "questions.json",
                "mimeType": "application/json",
                "buffer": json.dumps(questions).encode(),
            })
            button.click()

        upload([question, {**question, "answers": [2]}])
        page.wait_for_function("document.querySelector('#importstatus').textContent.length > 0")
        require(page.evaluate("state.imports.length === 0"), "Partially imported invalid bank")
        upload([question, {**question, "options": ["Other", marker]}])
        page.wait_for_function("page === 'bank' && !BRStorage.pending")
        page.locator("#banksearch").fill("SafeLabel")
        page.locator("#banklist summary").click()
        require(marker in page.locator("#banklist").inner_text(), "Question not preserved")
        require(page.locator("#injected").count() == 0, "Imported HTML was interpreted")
        require(page.locator("#bankstart").is_disabled(), "Imported question was scorable")
        page.locator("#banklist button").click()
        page.evaluate("BRStorage.flush()")
        page.reload()
        page.wait_for_function("!!window.BRAppRelease")
        require(
            page.evaluate("state.imports.length === 1 && state.bookmarks[state.imports[0].id]"),
            "Import deduplication or bookmark failure",
        )

    def timed_session(_context, page):
        page.evaluate("""() => {
          const ids = BANK.filter(q => !q.warning && q.answers.length === 1)
            .slice(0, 2).map(q => q.id);
          setup("drill", "NP1", ids);
        }""")
        page.locator('input[name="timing"][value="timed"]').check()
        page.get_by_role("button", name="Start attempt").click()
        page.evaluate("choose(get().q.answers[0]); flag()")
        page.locator(".questionnav summary").press("Enter")
        page.locator(".palette button").nth(1).press("Enter")
        require(page.evaluate("state.session.pos === 1"), "Keyboard navigation failed")
        deadline = page.evaluate("get().sec.deadline")
        page.evaluate("saveAndExit()")
        page.reload()
        page.get_by_role("button", name="Continue saved session").click()
        require(page.evaluate("get().sec.deadline") == deadline, "Timer was reset")
        require(page.evaluate("get().s.pos === 1 && get().sec.items[0].flag"), "Session lost")
        page.evaluate("get().sec.deadline = Date.now() - 1; tick(); tick()")
        require(page.evaluate("state.history.length === 1 && !state.session"), "Expiry failure")
        page.locator("#resultfilter").select_option("wrong")
        require(page.locator(".reviewitem").count() == 1, "Blank item missing")
        require(page.evaluate("state.history[0].percent === 50"), "Expiry score")

    def unreadable_save(_context, page):
        page.evaluate("localStorage.setItem('boardready2027-v1', '{invalid')")
        page.reload()
        page.wait_for_function("!!window.BRAppRelease")
        require("Saving is paused" in page.locator("#save-notice").inner_text(), "No warning")
        page.evaluate("toggleBookmark('Q0001'); BRStorage.flush()")
        raw = page.evaluate("localStorage.getItem('boardready2027-v1')")
        require(raw == "{invalid", "Original data overwritten")

    run("Untrusted import, duplicates and bookmarks", import_safety, True)
    run("Timed resume, keyboard palette, expiry and review", timed_session, True)
    run("Unreadable progress is retained", unreadable_save, True)
    run("Exam, report, navigation geometry and unique IDs", screen_geometry)
    run("Mobile navigation and system appearance", navigation_and_appearance)
    run("Backup, malformed file rejection and restore", transfer, True)
    run(
        "Topic library layout, paging, filters, shared notes and mastery",
        library_layout,
    )
    run("Offline search, retained mastery and related practice", library_saved, True)

    run("BR-01 real-browser stale window", stale_window, True)
    run("BR-01 concurrent-window save", concurrent_windows, True)
    run("BR-05 safe exam pools", safe_pools)
    run("BR-16 option shuffle", shuffle)
    run("BR-13 filters and empty state", filters)
    run("BR-14 exam semantics", exam_accessibility)
    run("BR-14 responsive settings and tap targets", layout)
    run("BR-12 backup age", backup)
    run("Offline reopening", offline, True)
    print(json.dumps(results, indent=2))
    return all(result[1] != "FAIL" for result in results)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "root", type=Path, nargs="?", default=Path(__file__).resolve().parents[1]
    )
    parser.add_argument(
        "--in-memory",
        action="store_true",
        help="Run DOM tests without a hosted origin; skip real storage and service worker tests",
    )
    args = parser.parse_args()
    root = args.root.resolve()
    require((root / "index.html").is_file(), "Project root must contain index.html")
    handler = functools.partial(QuietHandler, directory=str(root))
    with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{server.server_port}/"
        try:
            with sync_playwright() as playwright:
                options = {"headless": True, "args": ["--no-proxy-server"]}
                if os.environ.get("CHROMIUM_PATH"):
                    options["executable_path"] = os.environ["CHROMIUM_PATH"]
                browser = playwright.chromium.launch(**options)
                try:
                    passed = run_suite(browser, url, root, args.in_memory)
                finally:
                    browser.close()
        finally:
            server.shutdown()
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())

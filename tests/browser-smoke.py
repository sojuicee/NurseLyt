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
            require(page.evaluate("window.BRAppRelease") == "2.0.1", "Wrong release")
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
              const ids = mode === 'drill' || mode === 'smart' || mode === 'quick' || mode === 'due'
                ? BANK.filter(q => q.warning).slice(0, 10).map(q => q.id) : null;
              setup(mode, 'NP1', ids);
              if (document.querySelector('#dlg[open]')) startConfigured();
              const s = state.session;
              if (document.querySelector('#dlg[open]')) dlg.close();
              return s ? {
                count: s.sections.flatMap(x => x.items).length,
                flaggedScored: s.sections.flatMap(x => x.items).filter(i => !i.unscored && map.get(i.id)?.warning).map(i => i.id),
              } : { count: 0, flaggedScored: [] };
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
            return Array.from({ length: 32 }, () => makeItem(q).order.join(',')).every(order => order === identity);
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
            "BR-13: no unavailable options disabled (use a baseline with at least one empty category)",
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
        for width, height in (
            (320, 568),
            (390, 844),
            (768, 1024),
            (1024, 768),
            (1440, 900),
        ):
            page.set_viewport_size({"width": width, "height": height})
            for preset in presets:
                for theme in ("light", "dark"):
                    page.evaluate(
                        """([preset,theme]) => {
                      state.preferences.preset=preset;
                      state.preferences.theme=theme;
                      applyPreferences(); go('settings');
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
        normal = page.evaluate(
            "state.preferences.text='normal';applyPreferences();parseFloat(getComputedStyle(document.querySelector('.source')).fontSize)"
        )
        large = page.evaluate(
            "state.preferences.text='extra';applyPreferences();parseFloat(getComputedStyle(document.querySelector('.source')).fontSize)"
        )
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
        for width in [320, 375, 390, 430, 600, 748, 768, 820, 860, 1024, 1280, 1440]:
            page.set_viewport_size({"width": width, "height": 820})
            problems = page.evaluate("""() => {
              const failures = [];
              for(const text of ['normal','extra']){
                for(const preset of PRESETS){
                  for (const theme of ['light','dark']) {
                    Object.assign(state.preferences,{text,preset:preset.id,theme});
                    applyPreferences();
                    const list=document.querySelector('#topiclist');
                    const box=list.getBoundingClientRect();
                    const cards=[...list.querySelectorAll('.topiccard')];
                    const first=cards[0].getBoundingClientRect();
                    const next=cards[1].getBoundingClientRect();
                    const last=cards[2].getBoundingClientRect();
                    const wide=innerWidth>=860;
                    const uneven=cards.some(c=>Math.abs(c.getBoundingClientRect().width-first.width)>1 || c.scrollWidth > c.clientWidth+1 || c.getBoundingClientRect().height<44);
                    if(uneven || document.documentElement.scrollWidth>innerWidth+1 ||
                       Math.abs(box.left-first.left)>1 || Math.abs(box.right-next.right)>1 ||
                       (wide ? next.left-first.right<9 || last.top-first.bottom<8 : next.top-first.bottom<8))
                        failures.push([text,preset.id,theme]);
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
                "topicview.page===0 && [...document.querySelectorAll('.topic-copy strong')].every(e=>e.textContent.startsWith('T'))"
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

"""Exercise a real previous release and its worker under the same local URL."""

import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import shutil
import tempfile
import threading

from playwright.sync_api import sync_playwright


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def copy_release(source, target):
    shutil.copytree(
        source,
        target,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns(".git", "node_modules", ".venv", "__pycache__"),
    )


def version(folder):
    return json.loads((folder / "package.json").read_text(encoding="utf-8"))["version"]


def open_release(context, url, expected, errors):
    page = context.new_page()
    page.on("dialog", lambda dialog: dialog.accept())
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(url)
    page.wait_for_function(
        "expected => window.BRAppRelease === expected && !!navigator.serviceWorker.controller",
        arg=expected,
    )
    return page


def test(browser, url, target, release):
    old, new = version(target), version(release)
    errors = []
    context = browser.new_context(viewport={"width": 390, "height": 844})
    page = open_release(context, url, old, errors)
    question = page.evaluate("""
        async () => {
          const q = BANK.find(item => !item.warning && item.answers.length === 1);
          setup("drill", q.np, [q.id]);
          startConfigured();
          choose(q.answers[0]);
          complete();
          state.mastered["NP4:16"] = true;
          state.bookmarks[q.id] = true;
          setPref("preset", "rose");
          startSmart("quick");
          startConfigured();
          choose(0);
          if (typeof saveAndExit === "function") await saveAndExit();
          else {
            save();
            go("home");
          }
          await BRStorage.flush?.();
          return q.id;
        }
    """)
    saved = page.evaluate("JSON.parse(JSON.stringify(state))")
    old_caches = page.evaluate("caches.keys()")
    assert len(old_caches) == 1 and old in old_caches[0]
    copy_release(release, target)
    page.evaluate("async () => (await navigator.serviceWorker.ready).update()")
    page.wait_for_function(
        "async () => !!(await navigator.serviceWorker.getRegistration()).waiting"
    )
    assert page.evaluate("window.BRAppRelease") == old

    # Observe activation outside the worker scope so the observer cannot block it.
    observer = context.new_page()
    observer.goto(url + "../observer.html")
    page.close()
    observer.wait_for_function(
        """async ([url, version]) => {
          const registration = await navigator.serviceWorker.getRegistration(url);
          const cachesForOrigin = await caches.keys();
          return registration?.active?.state === "activated" && !registration.waiting &&
            cachesForOrigin.length === 1 && cachesForOrigin[0].includes(version);
        }""",
        arg=[url, new],
    )
    observer.close()

    page = open_release(context, url, new, errors)
    assert page.evaluate("state.mastered['NP4:16'] && state.preferences.preset === 'rose'")
    assert page.evaluate("id => state.bookmarks[id] === true", question)
    assert page.evaluate("state.session") == saved["session"]
    assert page.evaluate("state.history") == saved["history"]
    assert page.evaluate("state.daily") == saved["daily"]
    assert page.evaluate("state.itemStats") == saved["itemStats"]
    assert page.evaluate("state.reviewPlan") == saved["reviewPlan"]
    assert page.evaluate("data => validProgress(data).session", saved) == saved["session"]
    caches = page.evaluate("caches.keys()")
    assert len(caches) == 1 and new in caches[0]
    page.evaluate("go('exam')")
    assert page.locator('.option[aria-pressed="true"]').count() == 1
    page.evaluate("saveAndExit()")
    page.wait_for_function("!BRStorage.pending")
    context.set_offline(True)
    page.reload()
    page.wait_for_function("v => window.BRAppRelease === v", arg=new)
    assert page.evaluate("""
        matchingTopics({ ...defaultTopics(), q: "high blood pressure" })[0].title === "Hypertension"
          && state.history[0].percent === 100
    """)
    assert page.evaluate("state.session") == saved["session"]
    assert not errors, errors
    print(
        f"PASS {old} to {new} under /{target.name}/ with cache replacement, theme, bookmark, "
        "mastery, history, statistics, backup validation and offline quiz recovery"
    )
    context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument("--path", choices=["BoardReady", "NurseLyt"], default="BoardReady")
    args = parser.parse_args()
    release = Path(__file__).resolve().parents[1]
    if version(args.previous) not in {"1.4.10", "2.0.0", "2.0.1"}:
        raise ValueError("Use an original BoardReady 1.4.10 or NurseLyt 2.0.0 or 2.0.1 folder.")
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / args.path
        copy_release(args.previous, target)
        (target.parent / "observer.html").write_text("<title>Update check</title>")
        handler = functools.partial(Handler, directory=folder)
        with http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
            threading.Thread(target=server.serve_forever, daemon=True).start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(
                        executable_path=os.environ.get("CHROMIUM_PATH"),
                        args=["--no-proxy-server"],
                    )
                    try:
                        url = f"http://127.0.0.1:{server.server_port}/{args.path}/"
                        test(browser, url, target, release)
                    finally:
                        browser.close()
            finally:
                server.shutdown()


if __name__ == "__main__":
    main()

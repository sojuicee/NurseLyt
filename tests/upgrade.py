"""Exercise an in-place hosted upgrade, using a temporary, disposable browser profile.
Run python3 tests/upgrade.py /path/to/extracted/NurseLyt-2.0.0
"""

from pathlib import Path
import argparse
import functools
import http.server
import os
import shutil
import tempfile
import threading
import time
from playwright.sync_api import sync_playwright


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def until(page, expression):
    deadline = time.monotonic() + 25
    while time.monotonic() < deadline:
        try:
            if page.evaluate(expression):
                return
        except Exception as error:
            if "context was destroyed" not in str(error):
                raise
        page.wait_for_timeout(100)
    raise RuntimeError(expression)


def test(browser, url, target, release):
    ctx = browser.new_context(viewport={"width": 390, "height": 844})
    p = ctx.new_page()
    p.on("dialog", lambda d: d.accept())
    p.goto(url)
    until(p, "window.BRAppRelease==='2.0.0' && !!navigator.serviceWorker.controller")
    p.evaluate("""async()=>{
        const q=BANK.find(q=>!q.warning&&q.answers.length===1)
        setup('drill',q.np,[q.id]);startConfigured();choose(q.answers[0]);complete();
        state.mastered['NP4:16']=true;state.bookmarks[q.id]=true;
        setPref('preset','rose');
        startSmart("quick");startConfigured();choose(0);await saveAndExit()
        await BRStorage.flush()
    }""")
    before = p.evaluate("JSON.stringify(state.history[0])")
    original = p.evaluate("JSON.stringify(state.session)")
    shutil.copytree(
        release,
        target,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns(".git", "node_modules"),
    )
    p.evaluate(
        "async()=>{const r=await navigator.serviceWorker.ready;await r.update()}"
    )
    until(p, "navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)")
    assert p.evaluate("window.BRAppRelease==='2.0.0'")
    p.close()
    p = ctx.new_page()
    p.goto(url)
    until(p, "window.BRAppRelease==='2.0.1' && !!navigator.serviceWorker.controller")
    assert p.evaluate(
        "state.mastered['NP4:16']===true&&state.preferences.preset==='rose'&&state.bookmarks[BANK[0].id]===true"
    )
    assert p.evaluate("JSON.stringify(state.session)") == original
    assert p.evaluate(
        """before=>{
      const r=JSON.parse(before);
      return ["id","title","total","right","percent","date"].every(k=>r[k]===state.history[0][k])
    }""",
        before,
    )
    p.evaluate("go('exam')")
    assert p.locator('.option[aria-pressed="true"]').count() == 1
    p.evaluate("saveAndExit()")
    until(p, "!BRStorage.pending")
    ctx.set_offline(True)
    p.reload()
    until(p, "window.BRAppRelease==='2.0.1'")
    assert p.evaluate(
        "matchingTopics({...defaultTopics(),q:'high blood pressure'})[0].title==='Hypertension'&&state.history[0].percent===100"
    )
    print(
        f"PASS V2.0.0 to V2.0.1 under /{target.name}/ with offline cache, theme, bookmark, mastery, score and active quiz"
    )
    ctx.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("previous", type=Path)
    parser.add_argument(
        "--path", choices=["BoardReady", "NurseLyt"], default="BoardReady"
    )
    args = parser.parse_args()
    release = Path(__file__).resolve().parents[1]
    if not (args.previous / "index.html").is_file():
        raise ValueError("Supply the extracted V2.0.0 project directory.")
    with tempfile.TemporaryDirectory() as folder:
        target = Path(folder) / args.path
        shutil.copytree(
            args.previous, target, ignore=shutil.ignore_patterns(".git", "node_modules")
        )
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
                        test(
                            browser,
                            f"http://127.0.0.1:{server.server_port}/{args.path}/",
                            target,
                            release,
                        )
                    finally:
                        browser.close()
            finally:
                server.shutdown()


if __name__ == "__main__":
    main()

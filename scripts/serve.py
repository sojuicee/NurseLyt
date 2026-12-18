"""Preview the PWA locally without exposing backups, Git metadata or directory listings."""

import os
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = {
    "index.html",
    "manifest.webmanifest",
    "sw.js",
    "assets/icons/apple-touch-icon.png",
    "assets/icons/icon-192.png",
    "assets/icons/icon-512.png",
    "assets/icons/maskable-512.png",
    "css/styles.css",
    "data/content.js",
    "data/topics.js",
    "js/app.js",
    "js/boot.js",
    "js/pwa.js",
    "js/search.js",
    "js/storage.js",
}


class Preview(SimpleHTTPRequestHandler):
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".webmanifest": "application/manifest+json",
    }

    def send_head(self):
        path = urlsplit(self.path).path
        name = "index.html" if path == "/" else path.removeprefix("/")
        file = ROOT / name
        if name not in PUBLIC or file.resolve() != file or not file.is_file():
            self.send_error(404)
            return None
        self.path = "/" + name
        return super().send_head()


if __name__ == "__main__":
    os.chdir(ROOT)
    port = int(os.environ.get("PORT", "8000"))
    with ThreadingHTTPServer(("127.0.0.1", port), Preview) as server:
        print(f"NurseLyt preview at http://127.0.0.1:{server.server_port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            print("Preview stopped.")

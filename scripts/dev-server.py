"""Local dev server for Nano Habits: like `python3 -m http.server`, but tells the
browser never to cache, so a reload always gets every file fresh. (Mixing a cached
old module with new ones breaks the page.)

    python3 scripts/dev-server.py          # http://127.0.0.1:8123/
    python3 scripts/dev-server.py 9000
"""
import functools
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


port = int(sys.argv[1]) if len(sys.argv) > 1 else 8123
handler = functools.partial(NoCacheHandler, directory=str(ROOT))
with http.server.ThreadingHTTPServer(("127.0.0.1", port), handler) as server:
    print(f"Nano Habits on http://127.0.0.1:{port}/")
    server.serve_forever()

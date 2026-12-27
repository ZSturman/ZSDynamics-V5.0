#!/usr/bin/env python3
"""Preview the Next.js export with Firebase Hosting's clean URL behavior."""
import json
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from socketserver import TCPServer


class ExportServer(ThreadingHTTPServer):
    # Parallel browsers and Next prefetch can open more than the default five
    # queued connections. Keep local preview transport out of app diagnostics.
    request_queue_size = 128
    daemon_threads = True

    def server_bind(self):
        # This preview binds an explicit loopback address. HTTPServer's reverse
        # DNS lookup can hang in mDNS before listen(), delaying browser checks.
        TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]


REDIRECTS = {
    rule["source"]: rule
    for rule in json.loads((Path(__file__).resolve().parent.parent / "firebase.json").read_text())["hosting"].get("redirects", [])
}


class ExportHandler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def do_GET(self):
        # Emulate the exact-path redirects in firebase.json.
        path, _, query = self.path.partition("?")
        if target := REDIRECTS.get(path):
            self.send_response(target["type"])
            self.send_header("Location", target["destination"] + (f"?{query}" if query else ""))
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        super().do_GET()

    def translate_path(self, path):
        translated = super().translate_path(path)
        clean_route = Path(translated + ".html")
        return str(clean_route) if clean_route.is_file() else translated

    def send_error(self, code, message=None, explain=None):
        # Firebase Hosting answers unknown paths with the exported 404.html and status 404.
        page = Path(self.directory) / "404.html"
        if code != 404 or not page.is_file():
            return super().send_error(code, message, explain)
        body = page.read_bytes()
        self.send_response(404)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)


if __name__ == "__main__":
    root = Path(__file__).resolve().parent.parent / "out"
    if not (root / "index.html").is_file():
        raise SystemExit("Run npm run build before previewing the export.")
    server = ExportServer(("127.0.0.1", 3001), partial(ExportHandler, directory=str(root)))
    print("Portfolio export: http://127.0.0.1:3001", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()

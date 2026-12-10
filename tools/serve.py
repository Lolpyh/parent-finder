"""Serve the project on http://localhost:8000/ for trying the page on your own computer.

Usage: python tools/serve.py [port]
Then open http://localhost:8000/docs/ (the page) or http://localhost:8000/tests/preview.html.
Stop with Ctrl+C.

Why a server: the page is split into JavaScript modules, and browsers refuse to
load modules from a file opened by double-clicking (file://). GitHub Pages is a
web server, so the published page works without this.

Python's own `python -m http.server` can send .js files with the wrong type on
Windows (it reads the type from the registry), and browsers then refuse them as
modules. This server always sends the right type.
"""

import functools
import http.server
import sys
import threading

from project_paths import PROJECT_ROOT

DEFAULT_PORT = 8000


class ProjectRequestHandler(http.server.SimpleHTTPRequestHandler):
    """Serves files from the project folder with correct types and no log noise."""

    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".css": "text/css",
        ".json": "application/json",
        ".png": "image/png",
    }

    def log_message(self, format, *args):
        pass  # keep the console quiet: one line per file is not useful here


def create_server(port):
    """A server for the project folder. Port 0 picks any free port."""
    handler = functools.partial(ProjectRequestHandler, directory=str(PROJECT_ROOT))
    return http.server.ThreadingHTTPServer(("127.0.0.1", port), handler)


def start_in_background():
    """Start a server on a free port in a background thread. Returns (server, base_url)."""
    server = create_server(0)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    port = server.server_address[1]
    return server, f"http://127.0.0.1:{port}"


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT_PORT
    try:
        server = create_server(port)
    except OSError as error:
        sys.exit(f"Could not start the server on port {port} (is it already in use?): {error}")
    print(f"Page:    http://localhost:{port}/docs/")
    print(f"Preview: http://localhost:{port}/tests/preview.html (your own veterans)")
    print("Stop with Ctrl+C.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")


if __name__ == "__main__":
    main()

"""Lightweight HTTP server and CMS API for the European fashion buyer site."""

from __future__ import annotations

import argparse
import base64
import json
import mimetypes
import re
import threading
import urllib.error
import urllib.parse
import uuid
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from scraper import scrape_product_url

ROOT_DIR = Path(__file__).resolve().parent
DATA_FILE = ROOT_DIR / "data" / "catalog.json"
UPLOADS_DIR = ROOT_DIR / "assets" / "uploads"
CATALOG_LOCK = threading.Lock()


def read_catalog() -> dict[str, Any]:
    with CATALOG_LOCK:
        return json.loads(DATA_FILE.read_text(encoding="utf-8"))


def write_catalog(payload: dict[str, Any]) -> None:
    DATA_FILE.parent.mkdir(parents=True, exist_ok=True)
    with CATALOG_LOCK:
        tmp = DATA_FILE.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(payload, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        tmp.replace(DATA_FILE)


class BuyerSiteHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, directory=str(ROOT_DIR), **kwargs)

    def end_headers(self) -> None:
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _send_json(self, data: Any, status: int = HTTPStatus.OK) -> None:
        body = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _read_json_body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length", "0"))
        if length <= 0 or length > 20 * 1024 * 1024:
            raise ValueError("Invalid request body size")
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/health":
            self._send_json({"ok": True, "mode": "server"})
            return
        if parsed.path == "/api/catalog":
            try:
                self._send_json(read_catalog())
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.INTERNAL_SERVER_ERROR)
            return
        if parsed.path == "/":
            self.path = "/index.html"
        super().do_GET()

    def do_PUT(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/catalog":
            try:
                body = self._read_json_body()
                if not isinstance(body, dict) or "products" not in body or "brands" not in body:
                    self._send_json({"error": "Invalid catalog format"}, HTTPStatus.BAD_REQUEST)
                    return
                write_catalog(body)
                self._send_json({"ok": True, "catalog": body})
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return
        self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)

    def do_POST(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path == "/api/import-url":
            try:
                body = self._read_json_body()
                url = str(body.get("url") or "").strip()
                if not url.startswith(("http://", "https://")):
                    self._send_json(
                        {"error": "Укажите корректную ссылку, начинающуюся с http:// или https://"},
                        HTTPStatus.BAD_REQUEST,
                    )
                    return
                download_img = bool(body.get("downloadImage", True))
                product = scrape_product_url(
                    url, uploads_dir=UPLOADS_DIR, download_image=download_img
                )
                self._send_json({"ok": True, "product": product})
            except urllib.error.HTTPError as exc:
                self._send_json(
                    {
                        "error": (
                            f"Сайт вернул HTTP {exc.code}. Возможно, стоит защита от ботов — "
                            "товар можно добавить вручную во вкладке «Товары»."
                        )
                    },
                    HTTPStatus.BAD_GATEWAY,
                )
            except Exception as exc:
                self._send_json(
                    {"error": f"Не удалось загрузить страницу: {exc}"},
                    HTTPStatus.BAD_GATEWAY,
                )
            return

        if parsed.path == "/api/upload-image":
            try:
                body = self._read_json_body()
                data_url = str(body.get("dataUrl") or "")
                match = re.match(r"^data:(image/[a-zA-Z0-9.+-]+);base64,(.+)$", data_url)
                if not match:
                    self._send_json({"error": "Invalid image data"}, HTTPStatus.BAD_REQUEST)
                    return
                mime_type, b64_data = match.group(1), match.group(2)
                raw = base64.b64decode(b64_data)
                if len(raw) > 10 * 1024 * 1024:
                    self._send_json({"error": "Image too large (max 10 MB)"}, HTTPStatus.BAD_REQUEST)
                    return
                ext = mimetypes.guess_extension(mime_type) or ".jpg"
                if ext == ".jpe":
                    ext = ".jpg"
                UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
                filename = f"upload-{uuid.uuid4().hex[:10]}{ext}"
                (UPLOADS_DIR / filename).write_bytes(raw)
                self._send_json({"ok": True, "path": f"assets/uploads/{filename}"})
            except Exception as exc:
                self._send_json({"error": str(exc)}, HTTPStatus.BAD_REQUEST)
            return

        self._send_json({"error": "Not found"}, HTTPStatus.NOT_FOUND)


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the European fashion buyer server.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8080)
    args = parser.parse_args()

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    server = ThreadingHTTPServer((args.host, args.port), BuyerSiteHandler)
    print(f"Serving BUY CULTURE at http://{args.host}:{args.port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down...")
        server.server_close()


if __name__ == "__main__":
    main()

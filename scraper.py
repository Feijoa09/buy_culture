"""Product URL scraper for European fashion and cosmetics storefronts.

Extracts structured product metadata (title, brand, price, currency, image,
description) from JSON-LD (schema.org/Product), OpenGraph meta tags, and HTML
fallbacks. Can also cache product images locally in assets/uploads/.
"""

from __future__ import annotations

import argparse
import html
import json
import mimetypes
import re
import ssl
import urllib.error
import urllib.parse
import urllib.request
import uuid
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)


class _MetaAndLdParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.meta: dict[str, str] = {}
        self.json_ld_blocks: list[str] = []
        self.title_parts: list[str] = []
        self._in_title = False
        self._in_ld = False
        self._ld_buf: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        if tag_l == "meta":
            key = (
                attr_map.get("property")
                or attr_map.get("name")
                or attr_map.get("itemprop")
                or ""
            ).strip().lower()
            content = attr_map.get("content", "").strip()
            if key and content and key not in self.meta:
                self.meta[key] = content
        elif tag_l == "title":
            self._in_title = True
        elif tag_l == "script":
            if attr_map.get("type", "").lower().startswith("application/ld+json"):
                self._in_ld = True
                self._ld_buf = []

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l == "title":
            self._in_title = False
        elif tag_l == "script" and self._in_ld:
            self._in_ld = False
            raw = "".join(self._ld_buf).strip()
            if raw:
                self.json_ld_blocks.append(raw)
            self._ld_buf = []

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title_parts.append(data)
        if self._in_ld:
            self._ld_buf.append(data)


def _ssl_context() -> ssl.SSLContext:
    ctx = ssl.create_default_context()
    return ctx


def fetch_html(url: str, timeout: int = 15) -> tuple[str, str]:
    """Fetch HTML from a URL and return (final_url, html_text)."""
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9,ru;q=0.8,fr;q=0.7",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
        final_url = resp.geturl()
        raw = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        try:
            text = raw.decode(charset, errors="replace")
        except LookupError:
            text = raw.decode("utf-8", errors="replace")
        return final_url, text


def _find_product_node(obj: Any) -> dict[str, Any] | None:
    if isinstance(obj, dict):
        node_type = obj.get("@type")
        types = node_type if isinstance(node_type, list) else [node_type]
        if any(isinstance(t, str) and "product" in t.lower() for t in types):
            return obj
        if "@graph" in obj and isinstance(obj["@graph"], list):
            for item in obj["@graph"]:
                found = _find_product_node(item)
                if found:
                    return found
        for val in obj.values():
            if isinstance(val, (dict, list)):
                found = _find_product_node(val)
                if found:
                    return found
    elif isinstance(obj, list):
        for item in obj:
            found = _find_product_node(item)
            if found:
                return found
    return None


def _extract_image_value(image_val: Any, base_url: str) -> str:
    if isinstance(image_val, str):
        return urllib.parse.urljoin(base_url, image_val.strip())
    if isinstance(image_val, list) and image_val:
        return _extract_image_value(image_val[0], base_url)
    if isinstance(image_val, dict):
        for key in ("url", "contentUrl", "@id"):
            if isinstance(image_val.get(key), str):
                return urllib.parse.urljoin(base_url, image_val[key].strip())
    return ""


def _parse_price_number(raw: Any) -> float | None:
    if raw is None:
        return None
    if isinstance(raw, (int, float)):
        return float(raw)
    s = str(raw).strip()
    if not s:
        return None
    # Handle European formats like "1.290,00" or "890,50" or "890.50"
    cleaned = re.sub(r"[^\d.,]", "", s)
    if not cleaned:
        return None
    if "," in cleaned and "." in cleaned:
        if cleaned.rfind(",") > cleaned.rfind("."):
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        parts = cleaned.split(",")
        if len(parts[-1]) == 2:
            cleaned = cleaned.replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    try:
        return round(float(cleaned), 2)
    except ValueError:
        return None


def _extract_price_from_offers(offers: Any) -> tuple[float | None, str]:
    if isinstance(offers, list) and offers:
        return _extract_price_from_offers(offers[0])
    if isinstance(offers, dict):
        price = _parse_price_number(
            offers.get("price")
            or offers.get("lowPrice")
            or (offers.get("priceSpecification") or {}).get("price")
        )
        currency = str(offers.get("priceCurrency") or "").upper()
        return price, currency
    return None, ""


def download_image_to_uploads(
    image_url: str, uploads_dir: Path, timeout: int = 15
) -> str | None:
    """Download an image URL into uploads_dir and return its filename."""
    if not image_url or not image_url.startswith(("http://", "https://")):
        return None
    uploads_dir.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(
        image_url,
        headers={"User-Agent": USER_AGENT, "Accept": "image/*,*/*;q=0.8"},
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_ssl_context()) as resp:
            content_type = (resp.headers.get("Content-Type") or "").split(";")[0].strip()
            data = resp.read(12 * 1024 * 1024)  # 12 MB cap
            if not data:
                return None
    except Exception:
        return None

    ext = mimetypes.guess_extension(content_type) or ""
    if not ext or ext == ".jpe":
        path_ext = Path(urllib.parse.urlparse(image_url).path).suffix.lower()
        ext = path_ext if path_ext in {".jpg", ".jpeg", ".png", ".webp", ".avif"} else ".jpg"
    filename = f"import-{uuid.uuid4().hex[:10]}{ext}"
    (uploads_dir / filename).write_bytes(data)
    return filename


def scrape_product_url(
    url: str, uploads_dir: Path | None = None, download_image: bool = True
) -> dict[str, Any]:
    """Scrape a European store product page and return normalized fields."""
    final_url, text = fetch_html(url)
    parser = _MetaAndLdParser()
    parser.feed(text)

    product_ld: dict[str, Any] | None = None
    for block in parser.json_ld_blocks:
        try:
            parsed = json.loads(block)
        except json.JSONDecodeError:
            continue
        product_ld = _find_product_node(parsed)
        if product_ld:
            break

    meta = parser.meta
    title = ""
    brand = ""
    description = ""
    image_url = ""
    price: float | None = None
    currency = ""

    if product_ld:
        title = str(product_ld.get("name") or "").strip()
        brand_val = product_ld.get("brand")
        if isinstance(brand_val, dict):
            brand = str(brand_val.get("name") or "").strip()
        elif isinstance(brand_val, str):
            brand = brand_val.strip()
        description = str(product_ld.get("description") or "").strip()
        image_url = _extract_image_value(product_ld.get("image"), final_url)
        price, currency = _extract_price_from_offers(product_ld.get("offers"))

    if not title:
        title = (
            meta.get("og:title")
            or meta.get("twitter:title")
            or "".join(parser.title_parts).strip()
        )
    if not brand:
        brand = meta.get("product:brand") or meta.get("og:site_name") or ""
    if not description:
        description = (
            meta.get("og:description")
            or meta.get("description")
            or meta.get("twitter:description")
            or ""
        )
    if not image_url:
        raw_img = meta.get("og:image") or meta.get("og:image:secure_url") or meta.get("twitter:image") or ""
        if raw_img:
            image_url = urllib.parse.urljoin(final_url, raw_img)

    if price is None:
        price = _parse_price_number(
            meta.get("product:price:amount")
            or meta.get("og:price:amount")
            or meta.get("price")
        )
    if not currency:
        currency = (
            meta.get("product:price:currency")
            or meta.get("og:price:currency")
            or ""
        ).upper()

    # Regex fallback for EUR price in visible HTML
    if price is None:
        m = re.search(r"(?:€|EUR)\s*([0-9][0-9\s.,]{0,12})|([0-9][0-9\s.,]{0,12})\s*(?:€|EUR)", text)
        if m:
            price = _parse_price_number(m.group(1) or m.group(2))
            if price is not None and not currency:
                currency = "EUR"

    local_image = ""
    if download_image and uploads_dir is not None and image_url:
        saved = download_image_to_uploads(image_url, uploads_dir)
        if saved:
            local_image = f"assets/uploads/{saved}"

    domain = urllib.parse.urlparse(final_url).netloc.replace("www.", "")
    if not brand and domain:
        brand = domain.split(".")[0].capitalize()

    return {
        "name": html.unescape(title).strip()[:180],
        "brandName": html.unescape(brand).strip()[:80],
        "description": html.unescape(description).strip()[:600],
        "price": price,
        "currency": currency or "EUR",
        "image": local_image or image_url,
        "remoteImage": image_url,
        "sourceUrl": final_url,
        "origin": "Европа",
    }


def main() -> None:
    ap = argparse.ArgumentParser(description="Scrape product metadata from a European store URL.")
    ap.add_argument("url", help="Product page URL")
    ap.add_argument("--no-download", action="store_true", help="Do not download image locally")
    args = ap.parse_args()

    uploads_dir = Path(__file__).resolve().parent / "assets" / "uploads"
    result = scrape_product_url(
        args.url, uploads_dir=uploads_dir, download_image=not args.no_download
    )
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

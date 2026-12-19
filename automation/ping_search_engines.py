#!/usr/bin/env python3
"""Notify IndexNow about changed, verified public pages; dry run by default."""
import argparse
from collections import defaultdict
from html.parser import HTMLParser
import json
import re
import sys
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from urllib.robotparser import RobotFileParser
from xml.etree import ElementTree

ENDPOINT = "https://api.indexnow.org/indexnow"
HOSTS = {
    "litgnosis.com": "/indexnow-key.txt",
    "lityfied.com": "/414fecff57ab42f1900ce3de9f823ddb.txt",
}
SITEMAP_NS = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
UA = "LitGnosis-IndexNow-ReleaseCheck/1.0"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Metadata(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canonicals, self.directives = [], []

    def handle_starttag(self, tag, attrs):
        attrs = {k: v or "" for k, v in attrs}
        if tag == "link" and "canonical" in attrs.get("rel", "").lower().split():
            self.canonicals.append(attrs.get("href"))
        if tag == "meta" and attrs.get("name", "").lower() in {"robots", "bingbot", "yandex", "naverbot", "yeti"}:
            self.directives.append(attrs.get("content", ""))


def checked_url(url):
    u = urlsplit(url)
    if u.scheme != "https" or u.netloc not in HOSTS or u.query or u.fragment or not re.fullmatch(r"/[a-zA-Z0-9/_\-.]*", u.path):
        raise ValueError("Only unparameterized HTTPS paths on the two owned hosts are permitted.")
    if "//" in u.path or any(segment in {".", ".."} for segment in u.path.split("/")):
        raise ValueError("Enter a normalized canonical path.")
    if u.path.split("/")[1] in {"admin", "api", "automation", "checkout", "member", "private", "studio-editor"}:
        raise ValueError("Never submit private or operational routes.")
    return u.netloc


def fetch(url, max_size=2_000_000, payload=None):
    headers = {"User-Agent": UA}
    data = None
    if payload is not None:
        headers["Content-Type"] = "application/json; charset=utf-8"
        data = json.dumps(payload).encode()
    with build_opener(NoRedirect()).open(Request(url, headers=headers, data=data), timeout=18) as response:
        body = response.read(max_size + 1)
        if len(body) > max_size:
            raise ValueError("Unexpected response size.")
        return response.status, response.headers, body


def text_at(url, max_size=2_000_000, fetcher=fetch):
    status, headers, body = fetcher(url, max_size=max_size)
    if status != 200:
        raise ValueError(f"Preflight HTTP {status}: {url}")
    return headers, body.decode("utf-8-sig")


def preflight(host, urls, fetcher=fetch):
    base = f"https://{host}"
    key_url = base + HOSTS[host]
    key_headers, key_text = text_at(key_url, 256, fetcher)
    key = key_text.strip()
    if not key_headers.get("Content-Type", "").lower().startswith("text/plain") or not re.fullmatch(r"[A-Za-z0-9-]{8,128}", key):
        raise ValueError("Hosted site verification file did not return a valid plain-text key.")
    _, xml = text_at(base + "/sitemap.xml", fetcher=fetcher)
    root = ElementTree.fromstring(xml)
    sitemap = {loc.text for loc in root.findall(f"{SITEMAP_NS}url/{SITEMAP_NS}loc")}
    _, robots_text = text_at(base + "/robots.txt", fetcher=fetcher)
    robots = RobotFileParser()
    robots.parse(robots_text.splitlines())
    if not all(robots.can_fetch(agent, key_url) for agent in ("*", "bingbot", "YandexBot", "Yeti")):
        raise ValueError("Robots rules block the key verification file.")
    for url in urls:
        if url not in sitemap or not all(robots.can_fetch(agent, url) for agent in ("*", "bingbot", "YandexBot", "Yeti")):
            raise ValueError(f"Page must be present in the sitemap and allowed by robots: {url}")
        headers, html = text_at(url, fetcher=fetcher)
        meta = Metadata()
        meta.feed(html)
        restrictions = [headers.get("X-Robots-Tag", "")] + meta.directives
        if meta.canonicals != [url] or any(re.search(r"\b(?:noindex|none)\b", d, re.I) for d in restrictions):
            raise ValueError(f"Page must have one self-canonical and be indexable: {url}")
    return {"host": host, "key": key, "keyLocation": key_url, "urlList": urls}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("urls", nargs="+", help="Exact canonical URLs changed in this release")
    parser.add_argument("--submit", action="store_true", help="Send one IndexNow request per verified host")
    args = parser.parse_args(argv)
    groups = defaultdict(list)
    try:
        for url in dict.fromkeys(args.urls):
            groups[checked_url(url)].append(url)
        if sum(map(len, groups.values())) > 100:
            raise ValueError("Submit at most 100 changed pages per run.")
    except ValueError as exc:
        parser.error(str(exc))
    failures = 0
    for host, urls in groups.items():
        try:
            payload = preflight(host, urls)
            if args.submit:
                status, _, _ = fetch(ENDPOINT, 16_384, payload=payload)
                if status not in {200, 202}:
                    raise ValueError(f"Unexpected IndexNow HTTP {status}")
                outcome = "accepted" if status == 200 else "received; key validation pending"
                print(f"{host}: IndexNow HTTP {status} ({outcome}); {len(urls)} URL(s).", flush=True)
            else:
                print(f"{host}: dry run passed for {len(urls)} URL(s); nothing sent.", flush=True)
        except HTTPError as exc:
            failures += 1
            print(f"{host}: HTTP {exc.code} from {urlsplit(exc.url).hostname}; no automatic retry.", file=sys.stderr, flush=True)
        except (OSError, URLError, ValueError, ElementTree.ParseError) as exc:
            failures += 1
            print(f"{host}: {exc}", file=sys.stderr, flush=True)
    return bool(failures)


if __name__ == "__main__":
    sys.exit(main())

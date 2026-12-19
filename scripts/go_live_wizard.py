#!/usr/bin/env python3
"""Prepare public Lityfied and Lit Gnosis releases. Python standard library only."""
import argparse
import hashlib
import html
import json
import os
import re
import struct
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit, urlunsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

STUDIO = ("LitGnosis/Lityfied", "migration/railway-full-lityfied-readonly-20261121",
          "srv-dc8b94lg1s2s739anaqg", "https://lityfied.com", "/healthz")
PUBLISHER = ("LitGnosis/litg-agent", "render/litgnosis-default-restore-20261123",
             "srv-dc2g2ibrjlhs73ckepog", "https://litgnosis.com", "/api/health")
CONFIG = "public/config/live-endpoints.js"
REGISTRY = "public/media/episodes/approved-editions.js"
STUDIO_LINKS = "public/universe/links.html"
PUBLISHER_VIDEO = "growth/home-media/live-endpoints.cjs"
PANEL = "growth/launch-wizard/panel.html"
INSTALLER = "scripts/install-launch-wizard.cjs"
MESSAGE = "launch: configure live endpoints and Episode 1 media"
BEGIN, END = "<!-- launch-wizard:begin -->", "<!-- launch-wizard:end -->"
FIELDS = {
    "bundle": "$27 Sovereign Bundle checkout (Gumroad / Fourthwall / live Stripe)",
    "workbook": "Free Transformation Workbook public signup/download (Brevo / MailerLite / Lit Gnosis)",
    "amazon": "Amazon KDP exact book listing (not the KDP dashboard)",
    "ingram": "Ingram-distributed edition: Bookshop.org or Barnes & Noble product page",
    "digital": "Draft2Digital Books2Read book link",
    "merch": "Public merch checkout or storefront (Printful / Gelato / Fourthwall)",
    "faire": "Faire wholesale brand storefront",
    "youtube": "Official YouTube channel", "instagram": "Official Instagram profile",
    "x": "Official X profile", "tiktok": "Official TikTok profile",
    "telegram": "Official Telegram channel", "snapchat": "Official Snapchat profile",
    "kick": "Official Kick channel", "rumble": "Official Rumble channel",
    "spotify": "Exact Spotify podcast show",
    "clipper": "Public rights-cleared Google Drive clipper folder",
    "affiliate": "Public signup for the owner-verified 50% affiliate offer",
}
PAYMENT = [(r"[a-z0-9-]+\.gumroad\.com", r"/l/[\w-]+"),
           (r"[a-z0-9-]+\.fourthwall\.com", r"/products/[\w-]+"),
           (r"buy\.stripe\.com", r"/[A-Za-z0-9]{10,}")]
RULES = {
    "bundle": PAYMENT,
    "workbook": [(r"(?:www\.)?litgnosis\.com", r"/(?:vault|workbook)(?:\.html)?"),
                 (r"(?:[a-z0-9-]+\.)?sibforms\.com", r"/serve/[A-Za-z0-9_-]+"),
                 (r"(?:[a-z0-9-]+\.)?mailerlite\.io", r"/(?:forms|subscribe)/[A-Za-z0-9_/-]+"),
                 (r"(?:[a-z0-9-]+\.)?subscribepage\.io", r"/[\w-]+")],
    "amazon": [(r"(?:www\.)?amazon\.(?:com|co\.uk|ca|com\.au|de|fr|in|co\.jp|es|it|com\.br|com\.mx)",
                r"/(?:dp|gp/product)/[A-Za-z0-9]{10}")],
    "ingram": [(r"(?:www\.)?bookshop\.org", r"/(?:p/)?books/[A-Za-z0-9_/%.-]+"),
               (r"(?:www\.)?barnesandnoble\.com", r"/w/[A-Za-z0-9_/%.-]+")],
    "digital": [(r"(?:www\.)?books2read\.com", r"/u/[A-Za-z0-9_-]+")],
    "merch": [(r"[a-z0-9-]+\.fourthwall\.com", r"/(?:products|collections)/[\w-]+"),
              (r"[a-z0-9-]+\.fourthwall\.com", r"/"),
              (r"[a-z0-9-]+\.printful\.me", r"/(?:product/[\w-]+)?"),
              (r"(?:www\.)?litgnosis\.com", r"/store")],
    "faire": [(r"(?:www\.)?faire\.com", r"/(?:brand|direct)/[\w-]+")],
    "youtube": [(r"(?:www\.)?youtube\.com", r"/(?:channel/UC[A-Za-z0-9_-]{22}|@[A-Za-z0-9_.-]{3,40})")],
    "instagram": [(r"(?:www\.)?instagram\.com", r"/[A-Za-z0-9._]{2,30}")],
    "x": [(r"(?:www\.)?(?:x|twitter)\.com", r"/[A-Za-z0-9_]{2,15}")],
    "tiktok": [(r"(?:www\.)?tiktok\.com", r"/@[A-Za-z0-9_.]{2,30}")],
    "telegram": [(r"t\.me", r"/(?:s/)?[A-Za-z][A-Za-z0-9_]{4,31}")],
    "snapchat": [(r"(?:www\.)?snapchat\.com", r"/(?:@|add/)[A-Za-z][A-Za-z0-9_.-]{2,19}")],
    "kick": [(r"(?:www\.)?kick\.com", r"/[A-Za-z0-9_][A-Za-z0-9_.-]{1,48}")],
    "rumble": [(r"(?:www\.)?rumble\.com", r"/(?:c|user)/[A-Za-z0-9_.-]+")],
    "spotify": [(r"open\.spotify\.com", r"/show/[A-Za-z0-9]{22}")],
    "clipper": [(r"drive\.google\.com", r"/drive/(?:u/\d+/)?folders/[A-Za-z0-9_-]{8,}")],
    "affiliate": [(r"[a-z0-9-]+\.gumroad\.com", r"/affiliates")],
}
GENERIC = {"login", "signup", "home", "explore", "search", "settings", "about",
           "reels", "accounts", "privacy", "terms", "browse", "admin", "support"}
VIDEO = re.compile(r"[A-Za-z0-9_-]{11}\Z")
REGISTRY_BLOCK = re.compile(r"(\bconst approved\s*=\s*Object\.freeze\()([\s\S]*?)(\);)")
CONFIG_BLOCK = re.compile(r"(\bexport const launchWizardLinks\s*=\s*Object\.freeze\()([\s\S]*?)(\);)")
ASSET_SLOTS = [("vespera-closeup", "1", "character"), ("citadel-bg", "3", "background"),
               ("lantern-gate", "5", "background")]
DURATIONS = (6000, 6000, 5000, 6000, 7000, 4000)


def git(root, *args):
    p = subprocess.run(("git", *args), cwd=root, capture_output=True, text=True,
                       env={**os.environ, "GIT_TERMINAL_PROMPT": "0"}, check=False)
    if p.returncode:
        raise ValueError(f"Git {args[0]} failed in {root.name}; check authentication and repository state.")
    return p.stdout.rstrip("\n")


def check_repo(root, spec, push=False):
    if Path(git(root, "rev-parse", "--show-toplevel")).resolve() != root.resolve():
        raise ValueError("Select a repository root, not a nested directory.")
    pattern = r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)"
    for mode in ((), ("--push",)):
        origin = git(root, "remote", "get-url", *mode, "origin")
        if not re.fullmatch(pattern + re.escape(spec[0]) + r"(?:\.git)?", origin, re.I):
            raise ValueError(f"Origin must be github.com/{spec[0]}. Use a credential helper, not a token in the URL.")
    if push:
        if git(root, "branch", "--show-current") != spec[1]:
            raise ValueError(f"Check out the Render branch {spec[1]} before starting.")
        ref = "refs/heads/" + spec[1]
        remote = git(root, "ls-remote", "--heads", "origin", ref).split()
        if remote != [git(root, "rev-parse", "HEAD"), ref]:
            raise ValueError("Local HEAD differs from production's Git branch; sync it first. Nothing pushed.")


def clean_url(key, value):
    if not value or len(value) > 600 or re.search(r"[\s<>\x00-\x1f\x7f\\]", value) or "%0" in value.lower():
        raise ValueError("Enter an exact public HTTPS URL.")
    u = urlsplit(value)
    if (u.scheme != "https" or not u.hostname or u.username is not None or u.password is not None
            or u.port is not None or u.fragment or u.query):
        raise ValueError("Only public HTTPS URLs without credentials, tracking parameters, or fragments are accepted.")
    path = u.path.rstrip("/") or "/"
    if (any(x in (".", "..") for x in path.split("/")) or "%2e" in path.lower()
            or path.lstrip("/").lower() in GENERIC
            or not any(re.fullmatch(host, u.hostname) and re.fullmatch(p, path) for host, p in RULES[key])):
        raise ValueError("Use the exact public listing, channel, or offer page for this provider.")
    return urlunsplit(("https", u.hostname, path, "", ""))


def ask(label, validate=None):
    while True:
        value = input(label + " [Enter to skip]: ").strip()
        if not value:
            return None
        try:
            return validate(value) if validate else value
        except ValueError as e:
            print(e)


def yes(label):
    return input(label + " [y/N]: ").strip().lower() == "y"


def json_object(text, pattern, optional=False):
    matches = list(pattern.finditer(text))
    if not matches and optional:
        return None, {}
    if len(matches) != 1:
        raise ValueError("Expected exactly one known configuration block; review the current repository schema.")
    out = json.loads(matches[0].group(2))
    if not isinstance(out, dict):
        raise ValueError("Expected an object in the managed configuration block.")
    return matches[0], out


def set_block(text, match, obj):
    body = json.dumps(obj, ensure_ascii=True, indent=2).replace("<", "\\u003c")
    if not match:
        return text.rstrip() + "\n\n// Public destinations only. Never store API keys or webhook URLs here.\nexport const launchWizardLinks = Object.freeze(" + body + ");\n"
    return text[:match.start(2)] + body + text[match.end(2):]


def panel(links):
    names = {"bundle": "$27 Sovereign Bundle", "workbook": "Free Transformation Workbook",
             "amazon": "Shop on Amazon", "ingram": "Ingram-distributed edition",
             "digital": "Find an eBook retailer via Books2Read", "merch": "Shop official merch",
             "faire": "Lit Gnosis wholesale on Faire", "spotify": "Listen on Spotify",
             "clipper": "Public clipper kit", "affiliate": "Verified affiliate signup (50%)",
             "featured": "Watch the featured Lit Gnosis video"}
    items = []
    for k in (*FIELDS, "featured"):
        if k in links:
            value = ("https://www.youtube.com/watch?v=" + video_id(links[k])
                     if k == "featured" else clean_url(k, links[k]))
            items.append('<li><a href="' + html.escape(value, quote=True) + '" rel="noopener noreferrer">'
                         + html.escape(names.get(k, FIELDS.get(k, k))) + "</a></li>")
    return (BEGIN + '\n<section aria-labelledby="launch-links-heading"><h2 id="launch-links-heading">'
            "More official links</h2><ul>\n" + "\n".join(items) + "\n</ul></section>\n" + END) if items else ""


def studio_page(text, insertion):
    old = re.compile(re.escape(BEGIN) + r"[\s\S]*?" + re.escape(END))
    if BEGIN in text or END in text:
        if text.count(BEGIN) != 1 or text.count(END) != 1 or len(old.findall(text)) != 1:
            raise ValueError("Unexpected managed links panel markers.")
        return old.sub(lambda _: insertion, text)
    if text.count("</main>") != 1:
        raise ValueError("Could not find the official links page insertion point.")
    return text.replace("</main>", insertion + "\n</main>")


def video_id(value):
    if not VIDEO.fullmatch(value):
        raise ValueError("Enter the 11-character YouTube video ID, not the URL.")
    return value


def replace_one(source, pattern, value):
    res, n = re.subn(pattern, lambda m: m[1] + value, source)
    if n != 1:
        raise ValueError("The publisher cinema configuration changed; review its current keys.")
    return res


def publisher_plan(root, links):
    payload = panel(links)
    src = root / INSTALLER
    if src.exists() and src.read_text() != PUBLISHER_INSTALLER:
        raise ValueError("Publisher launch installer changed; refusing to overwrite it.")
    pkg = (root / "package.json").read_text()
    cfg = json.loads(pkg)
    hook = "node " + INSTALLER
    build = cfg["scripts"]["build"]
    if hook not in build:
        the_old = json.dumps(build, ensure_ascii=False)
        if pkg.count(the_old) != 1:
            raise ValueError("Publisher build script changed format; update the build hook explicitly.")
        pkg = pkg.replace(the_old, json.dumps(build + " && " + hook, ensure_ascii=False))
    plan = {PANEL: payload.encode(), INSTALLER: PUBLISHER_INSTALLER.encode(), "package.json": pkg.encode()}
    if "featured" in links:
        source = (root / PUBLISHER_VIDEO).read_text()
        source = replace_one(source, r"(FEATURED_YOUTUBE_VIDEO_ID:\s*)['\"][A-Za-z0-9_-]*['\"]", "'" + video_id(links["featured"]) + "'")
        source = replace_one(source, r"(FEATURED_YOUTUBE_EMBED_VERIFIED:\s*)(?:true|false)", "true")
        plan[PUBLISHER_VIDEO] = source.encode()
    return plan


PUBLISHER_INSTALLER = """'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'generated-site/public/links/index.html');
const panel = fs.readFileSync(path.join(root, 'growth/launch-wizard/panel.html'), 'utf8');
const previous = fs.readFileSync(file, 'utf8');
const main = /<\\/main>/g;
const prior = /<!-- launch-wizard:begin -->[\\s\\S]*?<!-- launch-wizard:end -->/g;
if ((previous.match(main) || []).length !== 1 || (previous.match(prior) || []).length > 1)
  throw Error('Could not find a unique adult official-links panel.');
const next = prior.test(previous)
  ? previous.replace(prior, () => panel)
  : previous.replace(main, () => panel + '\\n</main>');
if (next !== previous) fs.writeFileSync(file, next);
"""


def image_meta(data, suffix):
    if suffix == ".png" and len(data) >= 45 and data[:16] == b"\x89PNG\r\n\x1a\n\0\0\0\rIHDR" and data.endswith(b"IEND\xaeB\x60\x82"):
        size = struct.unpack(">II", data[16:24])
    elif suffix == ".webp" and len(data) >= 30 and data[:4] == b"RIFF" and data[8:12] == b"WEBP" and int.from_bytes(data[4:8], "little") + 8 == len(data):
        kind = data[12:16]
        if kind == b"VP8X":
            size = tuple(1 + int.from_bytes(data[i:i+3], "little") for i in (24, 27))
        elif kind == b"VP8L" and data[20] == 0x2f:
            n = int.from_bytes(data[21:25], "little")
            size = (1 + (n & 16383), 1 + ((n >> 14) & 16383))
        elif kind == b"VP8 " and data[23:26] == b"\x9d\x01\x2a":
            size = tuple(v & 16383 for v in struct.unpack("<HH", data[26:30]))
        else:
            raise ValueError("Unsupported WebP structure.")
    elif suffix in (".jpg", ".jpeg") and data.startswith(b"\xff\xd8") and data.endswith(b"\xff\xd9"):
        i, size = 2, (0, 0)
        while i + 8 < len(data) and data[i] == 255:
            mark = data[i+1]
            length = int.from_bytes(data[i+2:i+4], "big")
            if mark == 255:
                i += 1
                continue
            if mark in (192, 193, 194):
                hh, ww = struct.unpack(">HH", data[i+5:i+9])
                size = (ww, hh)
                break
            if length < 2 or mark == 218:
                break
            i += 2 + length
    else:
        raise ValueError("Artwork must be a real PNG, JPEG, or WebP, not a renamed file.")
    if any(not 32 <= n <= 8192 for n in size) or size[0] * size[1] > 32_000_000:
        raise ValueError("Artwork dimensions must be 32–8192 px and at most 32 megapixels.")
    return dict(zip(("width", "height"), size))


def mp3_meta(data):
    i = 0
    if data.startswith(b"ID3"):
        if len(data) < 10 or any(n > 127 for n in data[6:10]):
            raise ValueError("Malformed MP3 metadata.")
        i = 10 + sum(v << s for v, s in zip(data[6:10], (21, 14, 7, 0))) + (10 if data[5] & 16 else 0)
    ms = 0
    while i + 4 <= len(data):
        if len(data) - i == 128 and data[i:i+3] == b"TAG":
            i = len(data)
            break
        h = int.from_bytes(data[i:i+4], "big")
        version, layer, bitrate, sr = (h >> 19) & 3, (h >> 17) & 3, (h >> 12) & 15, (h >> 10) & 3
        if h >> 21 != 2047 or version == 1 or layer != 1 or bitrate in (0, 15) or sr == 3:
            raise ValueError("Not an ordinary framed Layer III MP3; export a clean MP3.")
        hz = (44100, 48000, 32000)[sr] // (1 if version == 3 else 2 if version == 2 else 4)
        rates = (0,32,40,48,56,64,80,96,112,128,160,192,224,256,320) if version == 3 else (0,8,16,24,32,40,48,56,64,80,96,112,128,144,160)
        i += (144000 if version == 3 else 72000) * rates[bitrate] // hz + ((h >> 9) & 1)
        ms += (1152 if version == 3 else 576) * 1000 / hz
    if i != len(data) or ms < 50:
        raise ValueError("Truncated or empty MP3.")
    return {"durationMs": round(ms)}


def load_asset(value, slot, max_duration=None):
    try:
        p = Path(value).expanduser().resolve(strict=True)
        if not p.is_file() or not 0 < p.stat().st_size <= 20_000_000:
            raise ValueError("Choose an ordinary file smaller than 20 MB.")
        data = p.read_bytes()
    except OSError:
        raise ValueError("Cannot read that file.") from None
    suffix = p.suffix.lower()
    if max_duration is not None:
        if suffix != ".mp3":
            raise ValueError("Choose an MP3 for this beat.")
        meta = mp3_meta(data)
        if meta["durationMs"] > max_duration:
            raise ValueError(f"Narration exceeds the {max_duration / 1000:g}-second beat. Export a shorter take.")
        base = "public/media/audio/the-programming/"
    else:
        meta = image_meta(data, suffix)
        base = "public/media/episodes/the-programming/"
    name = base + slot + "-" + hashlib.sha256(data).hexdigest()[:16] + suffix
    return name, data, meta


def collect_media(root):
    edits, chosen = {}, []
    print("\nEpisode 1 pilot preview: artwork and optional narration for the six existing beats.")
    for name, beat, role in ASSET_SLOTS:
        item = ask(f"{name} artwork for beat {beat}", lambda v: load_asset(v, name))
        if item:
            chosen.append((beat, role, item))
    for i, duration in enumerate(DURATIONS, 1):
        item = ask(f"Voiceover MP3 for beat {i} (max {duration / 1000:g}s)",
                   lambda v: load_asset(v, f"pilot-beat-{i}-voice", duration))
        if item:
            chosen.append((str(i), "voice", item))
    if not chosen:
        return edits
    print("These files will enter the public repository if pushed. Keep the unpublished feature and private assets out.")
    if not yes("Confirm rights clearance, picture continuity, captions/transcript, and a successful playback review"):
        print("Media not imported.")
        return edits
    def receipt(v):
        if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9 ._:/-]{0,99}", v):
            raise ValueError("Enter a short public-safe review reference, not a private URL or credential.")
        return v
    rights, qa = ask("Public-safe rights review reference", receipt), ask("Public-safe playback/QA reference", receipt)
    if not rights or not qa:
        print("Media not imported without both review references.")
        return edits
    source = (root / REGISTRY).read_text()
    match, registry = json_object(source, REGISTRY_BLOCK)
    row = registry.setdefault("pilot", {})
    row.update(rightsReceipt=rights, qaReceipt=qa)
    for beat, role, (name, data, meta) in chosen:
        url = "/" + name.removeprefix("public/")
        row.setdefault("beats", {}).setdefault(beat, {})[role] = url
        row.setdefault("audio" if role == "voice" else "artwork", {})[url] = meta
        edits[name] = data
    for row_beat in row["beats"].values():
        sizes = [row["artwork"][row_beat[k]] for k in ("background", "character", "foreground")
                 if row_beat.get(k) in row.get("artwork", {})]
        if sizes and any(s != sizes[0] for s in sizes):
            raise ValueError("Artwork layers for the same beat must share one canvas size.")
    edits[REGISTRY] = set_block(source, match, registry).encode()
    return edits


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def get(url, token=None, payload=None):
    hdr = {"Accept": "*/*", "User-Agent": "LitGnosis-Launch-Wizard/1", "Cache-Control": "no-cache"}
    if token:
        hdr["Authorization"] = "Bearer " + token
    data = None
    if payload is not None:
        hdr["Content-Type"] = "application/json"
        data = json.dumps(payload).encode()
    try:
        with build_opener(NoRedirect()).open(Request(url, data=data, headers=hdr), timeout=15) as res:
            return res.read(4_000_001)
    except HTTPError as e:
        raise ValueError(f"{urlsplit(url).hostname} returned HTTP {e.code}.") from None
    except (URLError, TimeoutError, OSError):
        raise ValueError(f"Could not verify {urlsplit(url).hostname}.") from None


def verify_public(spec, insertion="", retries=1):
    for i in range(retries):
        try:
            home = get(spec[3] + "/")
            health = json.loads(get(spec[3] + spec[4]))
            if not re.search(rb"<title[^>]*>[^<]*(?:Lit Gnosis|Lityfied)", home, re.I) or health.get("status") != "ok":
                raise ValueError("Homepage branding or service health did not match.")
            if insertion and insertion.encode() not in get(spec[3] + "/links?launch_verify=" + str(int(time.time()))):
                raise ValueError("The current link panel is not yet visible on production.")
            print(f"Verified {spec[3]} homepage, health" + (", and new links." if insertion else "."))
            return
        except ValueError:
            if i == retries - 1:
                raise
            time.sleep(6)


def render_deploy(spec, sha, token):
    base = f"https://api.render.com/v1/services/{spec[2]}/deploys"
    data = json.loads(get(base, token))
    known = [d["deploy"] for d in data if d["deploy"].get("commit", {}).get("id") == sha]
    deploy = next((d for d in known if d.get("status") in
                   ("created","queued","build_in_progress","update_in_progress","pre_deploy_in_progress","live")), None)
    if not deploy:
        deploy = json.loads(get(base, token, {"commitId": sha}))
    did = deploy.get("id", "")
    if not re.fullmatch(r"dep-[a-z0-9]+", did):
        raise ValueError("Render did not return a valid deploy receipt.")
    print(f"Tracking Render release: https://dashboard.render.com/web/{spec[2]}/deploys/{did}")
    for _ in range(90):
        deploy = json.loads(get(base + "/" + did, token))
        status = deploy.get("status")
        if status == "live":
            if deploy.get("commit", {}).get("id") != sha:
                raise ValueError("Render reported a different commit live.")
            return
        if status in ("deactivated","build_failed","update_failed","canceled","pre_deploy_failed"):
            raise ValueError(f"Render release ended with status {status}.")
        time.sleep(8)
    raise ValueError("Render is not live yet. Follow the printed deploy receipt; do not submit IndexNow yet.")


def write(root, plan):
    for k, data in plan.items():
        path = root / k
        if path.is_symlink() or not path.resolve().is_relative_to(root):
            raise ValueError(f"Refusing a symlink or an out-of-repository path: {k}")
        path.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
            tmp = Path(f.name)
            try:
                f.write(data)
                f.flush()
                tmp.chmod(0o644)
                os.replace(tmp, path)
            finally:
                tmp.unlink(missing_ok=True)


def dashboard_urls():
    print("""
External dashboards (manual, never signed into or configured by the wizard):
GitHub Actions secrets: https://github.com/LitGnosis/Lityfied/settings/secrets/actions
Google Search Console: https://search.google.com/search-console/
Wikidata: https://www.wikidata.org/
Goodreads Author Program: https://www.goodreads.com/author/program
IMDb Contribution: https://contribute.imdb.com/
Render secure webhook environment: https://dashboard.render.com/
""")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--publisher", type=Path, help="Optional separate LitGnosis/litg-agent checkout")
    parser.add_argument("--verify-only", action="store_true", help="Read-only production homepage and health check")
    args = parser.parse_args()
    studio = Path(__file__).resolve().parents[1]
    if args.verify_only:
        verify_public(STUDIO)
        verify_public(PUBLISHER)
        dashboard_urls()
        return
    print("LITYFIED GO LIVE • Enter keeps current values; no secrets belong in public links.")
    print("Gelato fulfils orders behind your public storefront. Configure private Brevo/MailerLite webhooks server-side.")
    check_repo(studio, STUDIO)
    publisher_path = str(args.publisher) if args.publisher else ask("Path to separate litg-agent checkout (required to change LitGnosis.com)")
    pub = Path(publisher_path).expanduser().resolve() if publisher_path else None
    roots = [(studio, STUDIO)] + ([(pub, PUBLISHER)] if pub else [])
    for root, spec in roots:
        check_repo(root, spec)
        if git(root, "status", "--porcelain", "--untracked-files=all"):
            raise ValueError(f"Start with a clean {root.name} checkout; the wizard will not stage unrelated edits.")
    conf = (studio / CONFIG).read_text()
    match, links = json_object(conf, CONFIG_BLOCK, optional=True)
    before = links.copy()
    for k, label in FIELDS.items():
        value = ask(label, lambda x, key=k: clean_url(key, x))
        if not value or value == links.get(k):
            continue
        if k in ("bundle", "merch", "affiliate", "clipper", "workbook"):
            if not yes("Confirm the public URL and applicable terms, delivery, consent or rights"):
                continue
        links[k] = value
    video = ask("Featured Lit Gnosis YouTube ID", video_id)
    if video and yes("Confirm you own this video and it plays in a signed-out embedded player"):
        if not pub:
            print("The ID will appear on Studio /links only; the publisher cinema needs a separate checkout.")
        links["featured"] = video
    insertion = panel(links)
    media = collect_media(studio)
    plan = dict(media)
    if links != before:
        plan[CONFIG] = set_block(conf, match, links).encode()
        page = (studio / STUDIO_LINKS).read_text()
        plan[STUDIO_LINKS] = studio_page(page, insertion).encode()
    pp = publisher_plan(pub, links) if pub and links else {}
    releases = []
    for root, spec, changes in [(studio, STUDIO, plan)] + ([(pub, PUBLISHER, pp)] if pub else []):
        actual = {k: v for k, v in changes.items() if not (root / k).is_file() or (root / k).read_bytes() != v}
        write(root, actual)
        if actual:
            releases.append((root, spec, actual))
        print(f"Building {spec[0]}…")
        subprocess.run(("npm", "run", "build"), cwd=root, check=True)
    if not releases:
        print("Builds passed. No files changed; nothing to push or index.")
        dashboard_urls()
        return
    for root, spec, changes in releases:
        print(f"Prepared {spec[0]}: {', '.join(changes)}")
    if not yes("Commit and push these exact files to the configured production Git branches"):
        print("Saved locally. Nothing pushed, deployed, or indexed.")
        dashboard_urls()
        return
    for root, spec, _ in releases:
        check_repo(root, spec, push=True)
    commits = []
    for root, spec, changes in releases:
        git(root, "add", "--", *changes)
        if set(git(root, "diff", "--cached", "--name-only").splitlines()) != set(changes):
            raise ValueError("Staged files do not match the launch plan; no commit made for this checkout.")
        git(root, "commit", "-m", MESSAGE, "--", *changes)
        sha = git(root, "rev-parse", "HEAD")
        git(root, "push", "origin", "HEAD:refs/heads/" + spec[1])
        print(f"Pushed {spec[0]} {sha}; a push alone is not a deployment.")
        commits.append((spec, sha, changes))
    token = os.environ.get("RENDER_API_KEY")
    if token:
        for spec, sha, _ in commits:
            render_deploy(spec, sha, token)
    else:
        for spec, sha, _ in commits:
            print(f"Manually deploy commit {sha} at https://dashboard.render.com/web/{spec[2]}")
        if not yes("Have you verified those exact commit IDs show Live in Render"):
            print("Deployment unverified. IndexNow was not submitted.")
            dashboard_urls()
            return
    changed_urls = []
    for spec, _, changes in commits:
        include_panel = insertion if STUDIO_LINKS in changes or PANEL in changes else ""
        verify_public(spec, include_panel, retries=6)
        if include_panel:
            changed_urls.append(spec[3] + "/links")
        if PUBLISHER_VIDEO in changes:
            if ('data-video-id="' + links["featured"] + '"').encode() not in get(spec[3] + "/"):
                raise ValueError("Featured cinema video is not present in the live homepage.")
            changed_urls.append(spec[3] + "/")
        if REGISTRY in changes:
            if get(spec[3] + "/media/episodes/approved-editions.js") != changes[REGISTRY]:
                raise ValueError("The new episode manifest is not live.")
            for key in changes:
                if key.startswith("public/media/") and key != REGISTRY:
                    # Exact byte comparison verifies that the new content-addressed path is genuinely live.
                    # The read is bounded by the approved asset length.
                    asset_response(spec[3] + "/" + key.removeprefix("public/"), changes[key])
            changed_urls.append(spec[3] + "/universe/programming-theater/index.html")
    if changed_urls:
        subprocess.run((sys.executable, "automation/ping_search_engines.py", *dict.fromkeys(changed_urls), "--submit"),
                       cwd=studio, check=True)
    dashboard_urls()


def asset_response(url, expected):
    try:
        with build_opener(NoRedirect()).open(Request(url, headers={"Cache-Control":"no-cache"}), timeout=20) as r:
            live = r.read(len(expected) + 1)
    except (HTTPError, URLError, OSError):
        raise ValueError("Unable to fetch a newly published media file.") from None
    if live != expected:
        raise ValueError("A published media path did not return the verified bytes.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, OSError, subprocess.CalledProcessError, EOFError, KeyboardInterrupt) as exc:
        sys.exit("Launch stopped: " + (str(exc) or "input canceled; nothing further was published."))

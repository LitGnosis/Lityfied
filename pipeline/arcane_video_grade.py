#!/usr/bin/env python3
"""Grade SDR MOV/MP4 and stage verified Lityfied video bundles, without networking."""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
REVIEW = ROOT / "stylized_review" / "arcane"
STAGING = PUBLIC / "media" / "arcane"
SLUG = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?")
ASSET = re.compile(r"(?:grade\.mp4|hls/master\.m3u8|hls/v[0-2]/(?:index\.m3u8|seg-[0-9]{5,8}\.ts))")
FF = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin"]
CURVES = "0/0 .16/.115 .36/.315 .69/.735 .88/.907 1/1"
# Common square-pixel footage retains its native size. Odd sizes are rounded down.
SQUARE_DIMS = "scale=w='floor(iw*min(1,1920/max(iw,ih))/2)*2':h='floor(ih*min(1,1920/max(iw,ih))/2)*2':flags=lanczos,setsar=1"
GRADE = (
    "format=yuv444p,bilateral=sigmaS=3.2:sigmaR=0.075:planes=7,format=gbrp,"
    f"curves=master='{CURVES}',"
    "colorbalance=rs=-0.050:gs=0.018:bs=0.042:rh=0.054:gh=0.014:bh=-0.040:pl=1,"
    "split=2[base][hot];"
    "[hot]curves=master='0/0 .58/0 .72/.055 .88/.48 1/1',gblur=sigma=7.5:steps=2[glow];"
    "[base][glow]blend=all_mode=screen:all_opacity=0.15,scale=out_color_matrix=bt709,format=yuv420p"
)


def command(args: list[str | Path]) -> None:
    subprocess.run([str(x) for x in args], check=True)


def probe(path: Path) -> dict:
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-protocol_whitelist", "file,pipe",
        "-show_streams", "-show_format", "-of", "json", str(path),
    ], text=True))


def digest(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def write_json(path: Path, data: object) -> None:
    path.write_text(json.dumps(data, indent=2, sort_keys=True, ensure_ascii=False) + "\n", encoding="utf-8")


def private_path(path: Path) -> Path:
    actual = path.resolve()
    if actual.is_relative_to(PUBLIC.resolve()):
        raise ValueError("First render into a private review directory, not public/.")
    return actual


def new_directory(path: Path) -> Path:
    if path.exists() or path.is_symlink():
        raise ValueError(f"Output already exists; nothing was overwritten: {path}")
    return path


def checked_input(arg: str) -> tuple[Path, dict, dict | None]:
    inp = Path(arg).resolve(strict=True)
    if not inp.is_file() or inp.suffix.lower() not in {".mp4", ".mov"}:
        raise ValueError("Use a local .mp4 or .mov video file.")
    doc = probe(inp)
    if "mov" not in doc.get("format", {}).get("format_name", "").split(","):
        raise ValueError("The input must be a real MP4/MOV container.")
    streams = doc.get("streams", [])
    video = next((s for s in streams if s["codec_type"] == "video" and not s.get(
        "disposition", {}).get("attached_pic")), None)
    if not video:
        raise ValueError("No usable video stream was found.")
    if video.get("color_transfer") in {"smpte2084", "arib-std-b67"} or any(
        "DOVI" in x.get("side_data_type", "") for x in video.get("side_data_list", [])
    ):
        raise ValueError("HDR/Dolby Vision requires a reviewed SDR conversion before grading.")
    if video.get("color_primaries") == "bt2020":
        raise ValueError("Convert wide-gamut BT.2020 to BT.709 before grading.")
    w, h = video["width"], video["height"]
    if w < 4 or h < 4 or w * h > 36_000_000:
        raise ValueError("Unsupported source dimensions.")
    if video.get("sample_aspect_ratio") not in (None, "1:1", "0:1", "N/A"):
        raise ValueError("Normalize non-square source pixels before grading.")
    return inp, video, next((s for s in streams if s["codec_type"] == "audio"), None)


def normalize_hls_master(hls: Path) -> None:
    # FFmpeg can write the master before all VOD renditions finish on short clips.
    # Derive a complete, local master from the finished relative rendition files.
    indexes = sorted(hls.glob("v*/index.m3u8"))
    if len(indexes) not in {2, 3}:
        raise ValueError("HLS verification failed: expected two or three finished rungs.")
    entries = ["#EXTM3U", "#EXT-X-VERSION:6", "#EXT-X-INDEPENDENT-SEGMENTS"]
    for index in indexes:
        segment_seconds: list[float] = []
        segment_sizes: list[int] = []
        for line in index.read_text(encoding="utf-8").splitlines():
            if line.startswith("#EXTINF:"):
                segment_seconds.append(float(line.split(":", 1)[1].split(",", 1)[0]))
            if re.fullmatch(r"seg-[0-9]{5,8}\.ts", line):
                segment_sizes.append((index.parent / line).stat().st_size)
        if not segment_sizes or len(segment_sizes) != len(segment_seconds) or min(segment_seconds) <= 0:
            raise ValueError("Cannot measure throughput for the finished HLS segments.")
        peak = int(1.1 * max(8 * b / t for b, t in zip(segment_sizes, segment_seconds))) + 1
        average = int(8 * sum(segment_sizes) / sum(segment_seconds)) + 1
        # TS segment probing avoids interpreting a playlist outside the validated index.
        segment = next(index.parent.glob("seg-*.ts"))
        v = next(s for s in probe(segment)["streams"] if s["codec_type"] == "video")
        entries += [
            f"#EXT-X-STREAM-INF:BANDWIDTH={peak},AVERAGE-BANDWIDTH={average},"
            f"RESOLUTION={v['width']}x{v['height']}",
            index.relative_to(hls).as_posix(),
        ]
        command([*FF, "-xerror", "-protocol_whitelist", "file,pipe", "-i", index,
                 "-map", "0:v:0", "-map", "0:a:0?", "-f", "null", "-"])
    (hls / "master.m3u8").write_text("\n".join(entries) + "\n", encoding="utf-8")

def render(args: argparse.Namespace) -> None:
    inp, video, audio = checked_input(args.input)
    if args.output:
        raw = Path(args.output)
        new_directory(raw)
    else:
        if REVIEW.resolve() != REVIEW:
            raise ValueError("The default review path may not be redirected through a symlink.")
        name = re.sub(r"[^a-z0-9]+", "-", inp.stem.lower()).strip("-")[:64].rstrip("-") or "clip"
        raw = REVIEW / (name + ("-twos" if args.on_twos else "-graded"))
    out = new_directory(private_path(raw))
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".lityfied-grade-", dir=out.parent) as work:
        stage = Path(work) / "bundle"
        stage.mkdir(mode=0o700)
        mp4 = stage / "grade.mp4"
        timing = ",fps=12,fps=24" if args.on_twos else ""
        graph = f"[0:{video['index']}]{SQUARE_DIMS}{timing},{GRADE}[out]"
        params = [
            *FF, "-xerror", "-protocol_whitelist", "file,pipe", "-i", inp,
            "-filter_complex_threads", "2", "-filter_complex", graph, "-map", "[out]",
        ]
        if audio is not None:
            params += ["-map", f"0:{audio['index']}", "-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2"]
        params += [
            "-map_metadata", "-1", "-map_chapters", "-1",
            "-c:v", "libx264", "-threads", "4", "-preset", "fast", "-crf", "19",
            "-pix_fmt", "yuv420p", "-fps_mode", "vfr", "-movflags", "+faststart",
            "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", mp4,
        ]
        command(params)
        verified = probe(mp4)
        streams = verified.get("streams", [])
        rendered = next((s for s in streams if s.get("codec_type") == "video"), None)
        if not rendered or rendered.get("codec_name") != "h264" or float(verified["format"]["duration"]) <= 0:
            raise ValueError("MP4 export verification failed.")
        command([*FF, "-xerror", "-protocol_whitelist", "file,pipe", "-i", mp4,
                 "-map", "0:v:0", "-map", "0:a:0?", "-f", "null", "-"])
        if not args.mp4_only:
            command([ROOT / "pipeline" / "transcode-hls.sh", mp4, stage / "hls"])
            normalize_hls_master(stage / "hls")
        files = {
            f.relative_to(stage).as_posix(): digest(f)
            for f in sorted(stage.rglob("*")) if f.is_file()
        }
        if not all(ASSET.fullmatch(name) for name in files):
            raise ValueError("Unexpected media bundle filename.")
        receipt = stage / "review.json"
        write_json(receipt, {
            "schema": 1, "files_sha256": files,
            "recipe": "lityfied-painterly-sdr-v1",
            "cadence": "12 sampled poses at 24 fps (on twos)" if args.on_twos else "source timestamps",
            "width": rendered["width"], "height": rendered["height"],
            "duration_seconds": float(verified["format"]["duration"]),
        })
        install_directory(stage, out)
    print(f"Private review bundle: {out}\nReview digest (SHA-256): {digest(out / 'review.json')}")
    if args.mp4_only:
        print("MP4-only review; no HLS generated.")
    else:
        print(f"Adaptive HLS: {out / 'hls' / 'master.m3u8'}")


def install_directory(stage: Path, out: Path) -> None:
    # GNU mv's non-clobber check keeps an existing editor export intact if another run wins.
    command(["mv", "-T", "-n", "--", stage, out])
    if stage.exists():
        raise ValueError(f"Output appeared during processing; nothing was overwritten: {out}")


def verify_playlist_references(bundle: Path, names: set[str]) -> None:
    if "hls/master.m3u8" not in names:
        if any(n.startswith("hls/") for n in names):
            raise ValueError("Adaptive media is missing the master playlist.")
        return
    reached = {"hls/master.m3u8"}
    master = (bundle / "hls" / "master.m3u8").read_text(encoding="utf-8").splitlines()
    variant_lines: list[str] = []
    for line in master:
        if not line or line in {"#EXTM3U", "#EXT-X-INDEPENDENT-SEGMENTS"}:
            continue
        if re.fullmatch(r"#EXT-X-VERSION:[0-9]+", line):
            continue
        if line.startswith("#EXT-X-STREAM-INF:") and "URI=" not in line:
            continue
        if not re.fullmatch(r"v[0-2]/index\.m3u8", line):
            raise ValueError("Unexpected adaptive master playlist reference or tag.")
        variant_lines.append(line)
    if len(set(variant_lines)) not in {2, 3}:
        raise ValueError("Adaptive HLS needs two or three distinct local renditions.")
    for variant in variant_lines:
        index = f"hls/{variant}"
        if index not in names:
            raise ValueError("Adaptive master references an unstaged rendition.")
        reached.add(index)
        lines = (bundle / index).read_text(encoding="utf-8").splitlines()
        if "#EXT-X-ENDLIST" not in lines:
            raise ValueError("Rendition must be a finished VOD playlist.")
        for line in lines:
            if not line or line in {
                "#EXTM3U", "#EXT-X-ENDLIST", "#EXT-X-PLAYLIST-TYPE:VOD", "#EXT-X-INDEPENDENT-SEGMENTS",
            }:
                continue
            if re.fullmatch(r"#EXT-X-(?:VERSION|TARGETDURATION|MEDIA-SEQUENCE):[0-9]+", line):
                continue
            if re.fullmatch(r"#EXTINF:[0-9.]+,", line):
                continue
            if not re.fullmatch(r"seg-[0-9]{5,8}\.ts", line):
                raise ValueError("Renditions may reference only local reviewed TS segments.")
            segment = (Path(index).parent / line).as_posix()
            if segment not in names:
                raise ValueError("A rendition references an unstaged segment.")
            reached.add(segment)
    if reached != {n for n in names if n.startswith("hls/")}:
        raise ValueError("Unexpected unreferenced HLS media.")

def stage_review(args: argparse.Namespace) -> None:
    if not SLUG.fullmatch(args.slug):
        raise ValueError("Use a lowercase dash-separated asset slug (1–80 characters).")
    if not args.receipt.strip() or len(args.receipt) > 180 or re.search(r"[\x00-\x1f\x7f]", args.receipt):
        raise ValueError("Provide a one-line rights and visual/audio approval receipt.")
    review = private_path(Path(args.bundle))
    manifest = review / "review.json"
    if not re.fullmatch(r"[a-f0-9]{64}", args.review_sha256) or digest(manifest) != args.review_sha256:
        raise ValueError("The review manifest does not match its supplied SHA-256.")
    doc = json.loads(manifest.read_text(encoding="utf-8"))
    files = doc.get("files_sha256")
    if doc.get("schema") != 1 or doc.get("recipe") != "lityfied-painterly-sdr-v1" or not isinstance(files, dict):
        raise ValueError("Invalid review manifest.")
    if "grade.mp4" not in files or not all(ASSET.fullmatch(k) for k in files):
        raise ValueError("Unexpected or missing reviewed media files.")
    if {p.relative_to(review).as_posix() for p in review.rglob("*") if p.is_file()} != set(files) | {"review.json"}:
        raise ValueError("The review directory contains unreviewed or missing files.")
    if STAGING.resolve() != STAGING:
        raise ValueError("The site media directory may not be redirected through a symlink.")
    out = new_directory(STAGING / args.slug)
    STAGING.mkdir(parents=True, exist_ok=True)
    if ROOT.stat().st_dev != STAGING.stat().st_dev:
        raise ValueError("Staging needs public/ on the same filesystem as the private workspace.")
    with tempfile.TemporaryDirectory(prefix=".lityfied-stage-", dir=ROOT) as work:
        bundle = Path(work) / "bundle"
        bundle.mkdir()
        for name, sha in files.items():
            origin = review / name
            if origin.resolve() != origin or not origin.is_file():
                raise ValueError(f"Reviewed file must be a regular local file: {name}")
            target = bundle / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(origin, target)
            if digest(target) != sha:
                raise ValueError(f"Media differs from the reviewed export: {name}")
        verify_playlist_references(bundle, set(files))
        write_json(bundle / "release.json", {
            **doc, "review_sha256": args.review_sha256, "approval_receipt": args.receipt,
        })
        install_directory(bundle, out)
    print(f"Staged locally: /media/arcane/{args.slug}/grade.mp4")
    if "hls/master.m3u8" in files:
        print(f"Adaptive URL: /media/arcane/{args.slug}/hls/master.m3u8")
    print("No Git push, CDN upload or website deploy performed.")


def main() -> None:
    cli = argparse.ArgumentParser(description=__doc__)
    commands = cli.add_subparsers(dest="command", required=True)
    grade = commands.add_parser("grade", help="create a private, reviewed-before-public export")
    grade.add_argument("input", help="local SDR MP4 or MOV (for example raw_media/nightline.mov)")
    grade.add_argument("--output", help="fresh private review directory (default: stylized_review/arcane/)")
    grade.add_argument("--on-twos", action="store_true", help="sample at 12 fps and hold each pose for two 24 fps frames")
    grade.add_argument("--mp4-only", action="store_true", help="no HLS (also for previews smaller than 240 pixels on their short side)")
    stage = commands.add_parser("stage-reviewed", help="explicitly stage exact approved exports under public/media/arcane/")
    stage.add_argument("bundle", help="private review bundle directory")
    stage.add_argument("slug", help="new site asset slug")
    stage.add_argument("--review-sha256", required=True, help="exact review.json digest from grade")
    stage.add_argument("--receipt", required=True, help="short non-sensitive rights and visual/audio approval reference")
    args = cli.parse_args()
    try:
        render(args) if args.command == "grade" else stage_review(args)
    except (ValueError, OSError, subprocess.SubprocessError, TypeError, KeyError, StopIteration) as exc:
        print(f"Arcane video grade: {exc}", file=sys.stderr)
        sys.exit(2)


if __name__ == "__main__":
    main()

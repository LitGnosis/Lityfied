#!/usr/bin/env python3
"""Export a selected approved master segment as a local 9:16 review copy."""
import argparse
import json
import math
import subprocess
import sys
import tempfile
from pathlib import Path

W, H = 1080, 1920


def ffprobe(path):
    return json.loads(subprocess.check_output(
        ["ffprobe", "-v", "error", "-show_format", "-show_streams", "-of", "json", str(path)],
        timeout=30))


def duration(info):
    value = float(info["format"]["duration"])
    if not math.isfinite(value) or value <= 0:
        raise ValueError("Missing or invalid media duration")
    return value


def stream(info, kind):
    return next((s for s in info.get("streams", []) if s.get("codec_type") == kind
                 and not s.get("disposition", {}).get("attached_pic")), None)


def export(source, out, start, seconds, framing, allow_silent):
    if out.exists() or out.is_symlink():
        raise ValueError("Choose a new output directory")
    if not math.isfinite(start) or start < 0 or not math.isfinite(seconds) or not 0 < seconds <= 180:
        raise ValueError("Start must be nonnegative and duration must be 0–180 seconds")
    info = ffprobe(source)
    have_audio = stream(info, "audio") is not None
    if not stream(info, "video") or (not have_audio and not allow_silent):
        raise ValueError("A video and audio stream are required unless --allow-silent is explicit")
    if start + seconds > duration(info) + 0.001:
        raise ValueError("The requested window exceeds the source duration")
    # Convert anamorphic inputs to square pixels before constructing the portrait frame.
    fit = (f"scale={W}:{H}:force_original_aspect_ratio=decrease:force_divisible_by=2,"
           f"pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color=0x080911")
    crop = (f"scale={W}:{H}:force_original_aspect_ratio=increase:force_divisible_by=2,"
            f"crop={W}:{H}:(iw-ow)/2:(ih-oh)/2")
    filters = ("scale=w='max(2,trunc(iw*sar/2)*2)':h=ih,setsar=1," +
               (fit if framing == "fit" else crop) + ",setsar=1")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".social-export-", dir=out.parent) as td:
        output = Path(td) / "output"
        output.mkdir()
        media = output / "vertical.mp4"
        subprocess.run(["ffmpeg", "-v", "error", "-nostdin", "-threads", "2",
                        "-filter_threads", "2", "-ss", str(start), "-i", str(source),
                        "-t", str(seconds), "-map", "0:V:0", "-map", "0:a:0?",
                        "-vf", filters, "-c:v", "libx264", "-threads", "2",
                        "-preset", "fast", "-crf", "20", "-pix_fmt", "yuv420p",
                        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
                        "-map_metadata", "-1", str(media)], check=True, timeout=900)
        receipt = ffprobe(media)
        vid, aud = stream(receipt, "video"), stream(receipt, "audio")
        if (not vid or (vid.get("width"), vid.get("height"), vid.get("codec_name"),
                       vid.get("pix_fmt")) != (W, H, "h264", "yuv420p")
                or (have_audio and (not aud or aud.get("codec_name") != "aac"))
                or abs(duration(receipt) - seconds) > 0.15):
            raise ValueError("Rendered file failed portrait, codec, audio or duration verification")
        (output / "manifest.json").write_text(json.dumps({
            "schemaVersion": 1, "status": "review_required", "file": "vertical.mp4",
            "sourceFile": source.name, "startSeconds": start, "requestedSeconds": seconds,
            "durationSeconds": duration(receipt), "width": W, "height": H, "framing": framing,
            "videoCodec": vid["codec_name"], "audioCodec": aud["codec_name"] if aud else None,
            "captionsIncluded": False, "published": False,
            "socialPublishEligible": False, "prepublishGateRequired": True,
            "prepublishGate": "pipeline/social_release_gate.py (audit + authorize)",
        }, indent=2) + "\n", encoding="utf-8")
        if out.exists() or out.is_symlink():
            raise ValueError("Output appeared during export; nothing overwritten")
        output.rename(out)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("--start", type=float, required=True)
    parser.add_argument("--duration", type=float, required=True)
    parser.add_argument("--framing", choices=("fit", "crop"), default="fit")
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--allow-silent", action="store_true")
    args = parser.parse_args(argv)
    try:
        export(args.source, args.out, args.start, args.duration, args.framing, args.allow_silent)
    except (OSError, ValueError, KeyError, subprocess.SubprocessError) as exc:
        print(f"export_social_vertical: {exc}", file=sys.stderr)
        return 1
    print(f"Portrait review copy and verified manifest: {args.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

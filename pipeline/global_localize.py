#!/usr/bin/env python3
"""Create review-only localized caption and optional timed voice tracks."""
import argparse
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, replace
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path

STAMP = r"(\d{2,}):([0-5]\d):([0-5]\d)[,.](\d{3})"
TIMING = re.compile(rf"^{STAMP}[ \t]*-->[ \t]*{STAMP}$")
LANG = re.compile(r"^[a-z]{2,3}(?:-[a-zA-Z0-9]{2,8})*$")
VOICES = {
    "en-us": "en-US-GuyNeural", "es-mx": "es-MX-JorgeNeural",
    "pt-br": "pt-BR-AntonioNeural", "fr-fr": "fr-FR-HenriNeural",
    "de-de": "de-DE-KatjaNeural", "ar-sa": "ar-SA-ZariyahNeural",
    "hi-in": "hi-IN-MadhurNeural", "ja-jp": "ja-JP-KeitaNeural",
    "ko-kr": "ko-KR-SunHiNeural", "id-id": "id-ID-GadisNeural",
}


def argos_code(locale):
    normalized = locale.lower()
    return "pb" if normalized == "pt-br" else normalized.split("-")[0]


def default_voice(locale):
    normalized = locale.lower()
    if "-" in normalized:
        return VOICES.get(normalized)
    return next((voice for key, voice in VOICES.items()
                 if key.startswith(normalized + "-")), None)



@dataclass(frozen=True)
class Cue:
    start: int
    end: int
    text: str


def clock_ms(parts):
    h, m, s, ms = map(int, parts)
    return ((h * 60 + m) * 60 + s) * 1000 + ms


def stamp(ms, separator):
    s, fraction = divmod(ms, 1000)
    m, s = divmod(s, 60)
    h, m = divmod(m, 60)
    return f"{h:02}:{m:02}:{s:02}{separator}{fraction:03}"


def clean_text(text):
    if not isinstance(text, str):
        raise ValueError("Cue text must be a string")
    text = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    if not text or "-->" in text or re.search(r"[\x00-\x08\x0b-\x1f]", text):
        raise ValueError("Cue text is empty or contains invalid characters")
    return text


def read_srt(text):
    cues = []
    for i, block in enumerate(re.split(r"\n[ \t]*\n+", text.strip()), 1):
        lines = block.splitlines()
        if lines and lines[0].strip().isdigit():
            lines.pop(0)
        match = TIMING.fullmatch(lines[0].strip()) if lines else None
        if not match:
            raise ValueError(f"Cue {i}: invalid SRT timing line")
        cues.append(Cue(clock_ms(match.groups()[:4]), clock_ms(match.groups()[4:]),
                        clean_text("\n".join(lines[1:]))))
    return cues


def json_time(row, name):
    plain = name in row
    milli = name + "Ms" in row
    if plain == milli:
        raise ValueError(f"Supply exactly one of {name} or {name}Ms")
    value = row[name if plain else name + "Ms"]
    if plain and isinstance(value, str) and (match := re.fullmatch(STAMP, value)):
        return clock_ms(match.groups())
    if not isinstance(value, (int, float)) or isinstance(value, bool):
        raise ValueError(f"Invalid numeric {name} time")
    value = Decimal(str(value))
    if not value.is_finite() or value < 0 or (milli and value != value.to_integral_value()):
        raise ValueError(f"Invalid {name} time")
    return int((value * (1000 if plain else 1)).to_integral_value(rounding=ROUND_HALF_UP))


def read_input(path):
    text = path.read_text(encoding="utf-8-sig")
    if path.suffix.lower() == ".srt":
        return read_srt(text), {}
    if path.suffix.lower() != ".json":
        raise ValueError("Input must be SRT or JSON")
    payload = json.loads(text)
    rows = payload.get("cues") if isinstance(payload, dict) else payload
    meta = payload.get("metadata", {}) if isinstance(payload, dict) else {}
    if not isinstance(rows, list) or not isinstance(meta, dict):
        raise ValueError("JSON requires a cues array and optional metadata object")
    cues = []
    for row in rows:
        if not isinstance(row, dict):
            raise ValueError("Each JSON cue must be an object")
        cues.append(Cue(json_time(row, "start"), json_time(row, "end"),
                        clean_text(row.get("text"))))
    return cues, meta


def validate(cues, dub):
    if not cues:
        raise ValueError("No cues found")
    prev = Cue(0, 0, "")
    for i, cue in enumerate(cues, 1):
        if cue.start < prev.start or cue.end <= cue.start or cue.end > 86_400_000:
            raise ValueError(f"Cue {i}: invalid/non-monotonic timing or exceeds 24 h")
        if dub and cue.start < prev.end:
            raise ValueError(f"Cue {i}: overlapping cues are not supported for timed dubbing")
        prev = cue


def translator(source, target):
    if source.lower() == target.lower():
        return lambda text: text
    src, dst = map(argos_code, (source, target))
    if src == dst:
        raise ValueError("Regional variants require a human-reviewed translation, not relabeling")
    try:
        from argostranslate.translate import get_translation_from_codes
    except ImportError as exc:
        raise ValueError("Install argostranslate and the language models first") from exc
    model = get_translation_from_codes(src, dst)
    if model is None:
        raise ValueError(f"No installed Argos model path for {src} → {dst}; install models first")
    return model.translate


def localized_metadata(meta, translate):
    result = dict(meta)
    for key in ("title", "description"):
        if key in result:
            if not isinstance(result[key], str):
                raise ValueError(f"Metadata {key} must be a string")
            if result[key].strip():
                result[key] = clean_text(translate(result[key]))
    if "keywords" in result:
        if not isinstance(result["keywords"], list):
            raise ValueError("Metadata keywords must be an array")
        result["keywords"] = [clean_text(translate(clean_text(term))) for term in result["keywords"]]
    return result


def captions(cues, vtt=False):
    sep = "." if vtt else ","
    prefix = "WEBVTT\n\n" if vtt else ""
    return prefix + "\n\n".join(
        f"{n}\n{stamp(c.start, sep)} --> {stamp(c.end, sep)}\n" +
        (html.escape(c.text, quote=False) if vtt else c.text)
        for n, c in enumerate(cues, 1)) + "\n"


def ffmpeg(*args):
    return subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error",
                           "-nostdin", "-y", *map(str, args)], check=True, timeout=120)


def plain_speech(text):
    return " ".join(html.unescape(re.sub(r"</?(?:b|i|u)>", "", text)).split())


def render_dub(cues, voice, out, work, synthesize):
    # Process sequential beats. PCM sample counts make silence exact; only
    # the final whole-track MP3 encode incurs codec delay/padding.
    import wave
    samples_per_ms = 48  # 48 kHz mono
    cursor = 0
    merged = work / "master.wav"
    with wave.open(str(merged), "wb") as wav:
        wav.setparams((1, 2, 48000, 0, "NONE", "not compressed"))

        def silence(samples):
            while samples > 0:
                n = min(samples, 48000)
                wav.writeframesraw(bytes(2 * n))
                samples -= n

        for i, cue in enumerate(cues, 1):
            speech = plain_speech(cue.text)
            if not speech:
                raise ValueError(f"Cue {i}: no speakable text")
            beat = work / f"beat-{i}.mp3"
            pcm = work / f"beat-{i}.pcm"
            synthesize(speech, voice, beat)
            ffmpeg("-i", beat, "-vn", "-ac", 1, "-ar", 48000, "-f", "s16le", pcm)
            data = pcm.read_bytes()
            capacity = (cue.end - cue.start) * samples_per_ms
            samples = len(data) // 2
            if not samples:
                raise ValueError(f"Cue {i}: synthesizer returned no usable audio")
            if samples > capacity:
                raise ValueError(f"Cue {i}: voice is longer than its window; revise timing/text")
            silence((cue.start - cursor) * samples_per_ms)
            wav.writeframesraw(data)
            silence(capacity - samples)
            cursor = cue.end
    ffmpeg("-i", merged, "-c:a", "libmp3lame", "-b:a", "96k", out)


def main(argv=None):
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("input", type=Path)
    p.add_argument("--source", default="en")
    p.add_argument("--target", action="append", required=True, help="Repeat per locale")
    p.add_argument("--out", type=Path, required=True, help="New output directory")
    p.add_argument("--dub", choices=["edge-tts"], help="Opt-in online speech synthesis")
    p.add_argument("--allow-external-tts", action="store_true",
                   help="Confirm you may send the text to the provider and checked output terms")
    p.add_argument("--voice", help="Custom Edge voice, one target only")
    p.add_argument("--title", help="Approved source title, useful with SRT")
    p.add_argument("--description", help="Approved source description, useful with SRT")
    p.add_argument("--keyword", action="append", help="Approved source keyword; repeat as needed")
    a = p.parse_args(argv)
    try:
        if not all(LANG.fullmatch(x) for x in [a.source, *a.target]):
            raise ValueError("Expected BCP 47-like language/locale labels (en, es-MX, pt-BR)")
        if len({x.lower() for x in a.target}) != len(a.target):
            raise ValueError("Duplicate target locale")
        if a.out.exists() or a.out.is_symlink():
            raise ValueError("Choose a new output directory; existing outputs are not overwritten")
        if a.voice and (not a.dub or len(a.target) != 1):
            raise ValueError("--voice requires --dub and exactly one target")
        cues, meta = read_input(a.input)
        meta.update({k: v for k, v in (("title", a.title), ("description", a.description),
                                        ("keywords", a.keyword)) if v is not None})
        validate(cues, a.dub)
        if a.dub:
            if not a.allow_external_tts:
                raise ValueError("Online text transmission requires --allow-external-tts")
            if not shutil.which("ffmpeg"):
                raise ValueError("FFmpeg is required for dubbing")
            try:
                import edge_tts
            except ImportError as exc:
                raise ValueError("Install edge-tts to use the opt-in dubbing path") from exc

            def synthesize(text, voice, beat):
                edge_tts.Communicate(text, voice).save_sync(str(beat))
        a.out.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix=".localize-", dir=a.out.parent) as tmp:
            workspace = Path(tmp)
            output = workspace / "output"
            output.mkdir()
            publishing = output / "publishing"
            publishing.mkdir()
            youtube_localizations = {}
            youtube_keywords = {}
            for locale in a.target:
                translate = translator(a.source, locale)
                track = [replace(c, text=clean_text(translate(c.text))) for c in cues]
                local = output / locale
                local.mkdir()
                (local / "captions.srt").write_text(captions(track), encoding="utf-8")
                (local / "captions.vtt").write_text(captions(track, True), encoding="utf-8")
                metadata = localized_metadata(meta, translate)
                if metadata.get("title") and metadata.get("description"):
                    youtube_localizations[locale] = {k: metadata[k] for k in ("title", "description")}
                if metadata.get("keywords"):
                    youtube_keywords[locale] = metadata["keywords"]
                (local / "metadata.json").write_text(json.dumps({
                    "schemaVersion": 1, "sourceLanguage": a.source, "language": locale,
                    "processing": "identity" if locale.lower() == a.source.lower() else "argos",
                    "dub": "narration.mp3" if a.dub else None,
                    "status": "review_required", "metadata": metadata,
                    "cues": [{"startMs": c.start, "endMs": c.end, "text": c.text} for c in track],
                }, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
                if a.dub:
                    voice = a.voice or default_voice(locale)
                    if not voice:
                        raise ValueError(f"No default voice for {locale}; use --voice")
                    work = workspace / f"audio-{locale}"
                    work.mkdir()
                    render_dub(track, voice, local / "narration.mp3", work, synthesize)
            (publishing / "localized_youtube_metadata.json").write_text(json.dumps({
                "status": "review_required", "sourceLanguage": a.source,
                "localizations": youtube_localizations, "editorialKeywords": youtube_keywords,
                "notes": "Supply source title and description to populate upload metadata. Review before publishing; no upload was attempted."
            }, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf-8")
            if a.out.exists() or a.out.is_symlink():
                raise ValueError("Output directory appeared while rendering; nothing overwritten")
            output.rename(a.out)
    except (ValueError, InvalidOperation, OSError, RuntimeError, subprocess.SubprocessError) as exc:
        print(f"global_localize: {exc}", file=sys.stderr)
        return 1
    print(f"Review outputs written to {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())

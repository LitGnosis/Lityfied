#!/usr/bin/env python3
"""Lityfied local-only prep: private voice auditions, registered WebP layers, SDXL batch graphs."""

import argparse
from contextlib import contextmanager
import hashlib
import importlib
import json
import re
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import wave

ROOT = Path(__file__).resolve().parent.parent
REVIEW = ROOT / "stylized_review" / "production"
IDENT = re.compile(r"[a-z0-9][a-z0-9-]{0,63}\Z")
PRESET = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,63}\Z")
BASENAME = re.compile(r"[a-zA-Z0-9][a-zA-Z0-9_.-]{0,175}\Z")
SHA = re.compile(r"[a-f0-9]{64}\Z")
LANG = re.compile(r"[a-z]{2}(?:-[a-z]{2})?\Z")
ROLES = ("background", "character", "foreground")


def check(ok, message):
    if not ok:
        raise ValueError(message)


def plain(value, field, limit, required=True):
    check(isinstance(value, str) and len(value) <= limit and
          (value.strip() or not required) and not re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", value),
          "Invalid " + field + ".")
    return value.strip()


def matching(value, rule, field):
    check(isinstance(value, str) and bool(rule.fullmatch(value)), "Invalid " + field + ".")
    return value


def local_file(raw, allowed_suffixes, base=None):
    check(isinstance(raw, (str, Path)) and "://" not in str(raw), "Expected local file.")
    path = Path(raw).expanduser()
    if base is not None and not path.is_absolute():
        path = base / path
    path = path.resolve(strict=True)
    check(path.is_file() and path.suffix.lower() in allowed_suffixes, "Unexpected file type: " + path.name)
    return path


def json_file(raw):
    path = local_file(raw, {".json"})
    check(path.stat().st_size <= 2_000_000, "JSON input is too large.")
    data = json.loads(path.read_text(encoding="utf-8-sig"))
    check(isinstance(data, dict), "JSON input must be an object.")
    return path, data


def digest(path):
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


@contextmanager
def private_output(output, key):
    target = Path(output).expanduser() if output else REVIEW / key
    check(not target.is_symlink(), "Do not write through an output symlink.")
    target = target.resolve()
    check("public" not in {part.lower() for part in target.parts}, "Output must remain outside public/.")
    check(not target.exists(), "Output already exists; use a fresh review directory.")
    target.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.TemporaryDirectory(prefix=".lityfied-prep-", dir=target.parent) as temporary:
        stage = Path(temporary)
        yield stage
        target.mkdir(mode=0o700)
        try:
            for item in stage.iterdir():
                item.rename(target / item.name)
        except OSError:
            shutil.rmtree(target)
            raise
    print("Private review output:", target)


def write_json(path, doc):
    path.write_text(json.dumps(doc, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def review_manifest(stage, kind, **extra):
    records = {item.name: digest(item) for item in sorted(stage.iterdir()) if item.is_file()}
    write_json(stage / "review.json", {"format": 1, "kind": kind, "status": "PRIVATE_REVIEW_ONLY",
                                      "outputs_sha256": records, **extra})


def voice_assets(registry, backend, paths, names):
    _, records = json_file(registry)
    check(records.get("backend") == backend, "Rights registry backend does not match.")
    for key, path in paths.items():
        expected = matching(records.get(key + "_sha256"), SHA, key + " SHA-256")
        check(digest(path) == expected, "Local " + key + " does not match its reviewed SHA-256.")
    voices = records.get("voices")
    check(isinstance(voices, dict), "Expected a per-voice registry.")
    for name, language in names.items():
        entry = voices.get(name)
        check(isinstance(entry, dict) and entry.get("review_allowed") is True and
              entry.get("language") == language, "Voice not cleared for local review in this language: " + name)
        plain(entry.get("source"), "voice source", 500)
        plain(entry.get("license_note"), "voice license note", 500)


def voice_command(args):
    source, doc = json_file(args.script)
    job = matching(doc.get("episode"), IDENT, "episode slug")
    plain(doc.get("source_receipt"), "owner script approval receipt", 300)
    rows = doc.get("lines")
    check(isinstance(rows, list) and 1 <= len(rows) <= 150, "Expected 1–150 script lines.")
    script, seen, voices = [], set(), {}
    valid_lang = {"en-us", "en-gb", "es", "fr-fr", "hi", "it", "pt-br", "ja", "zh"}
    length = 0
    for row in rows:
        check(isinstance(row, dict), "Each line must be an object.")
        line = matching(row.get("id"), IDENT, "line id")
        check(line not in seen, "Repeated line id: " + line)
        seen.add(line)
        label = matching(row.get("voice"), PRESET, "voice preset")
        language = matching(row.get("language"), LANG, "language")
        check(language in valid_lang, "Unsupported language for this pack.")
        if args.backend == "piper":
            check(language in {"en-us", "en-gb"}, "Piper here is restricted to ready local English eSpeak voices.")
        check(label not in voices or voices[label] == language, "Conflicting languages for voice: " + label)
        voices[label] = language
        text = plain(row.get("text"), "line text", 1200)
        length += len(text)
        speed = row.get("speed", 1.0)
        check(type(speed) in {float, int} and 0.75 <= speed <= 1.25, "Speed must be 0.75–1.25.")
        script.append((line, label, language, text, speed))
    check(length <= 28_000, "Total narration text exceeds 28,000 characters.")
    model = local_file(args.model, {".onnx"})
    extras = {}
    if args.backend == "kokoro":
        check(args.voices and not args.config, "Kokoro requires --voices and no --config.")
        extras["voice_pack"] = local_file(args.voices, {".bin", ".npz"})
    else:
        check(args.config and not args.voices and len(voices) == 1,
              "Piper requires --config and exactly one voice preset per run.")
        config, cfg = json_file(args.config)
        lcode = str(cfg.get("language", {}).get("code", "")).lower().replace("_", "-")
        check(cfg.get("phoneme_type") == "espeak" and cfg.get("num_speakers") == 1 and
              cfg.get("espeak", {}).get("voice") in {"en", "en-us", "en-gb", "en-gb-x-rp"} and
              lcode == next(iter(voices.values())),
              "Use an existing single-speaker English eSpeak Piper model/config.")
        extras["config"] = config
    voice_assets(args.rights, args.backend, {"model": model, **extras}, voices)
    # Reject Python-network access even if a future dependency tries a cloud fallback.
    def deny_network(event, _):
        if event in {"socket.connect", "socket.getaddrinfo", "socket.gethostbyname", "socket.gethostbyaddr"}:
            raise RuntimeError("A dependency attempted network access.")
    sys.addaudithook(deny_network)
    try:
        import onnxruntime
    except ImportError as error:
        raise ValueError("Install the reviewed local ONNX Runtime separately.") from error
    onnxruntime.disable_telemetry_events()
    encode_mp3 = getattr(args, "format", "wav") == "mp3"
    ffmpeg = shutil.which("ffmpeg") if encode_mp3 else None
    check(not encode_mp3 or ffmpeg, "Local FFmpeg is required for private MP3 output.")
    with private_output(args.output, job + "-voice") as stage:
        if args.backend == "kokoro":
            try:
                from kokoro_onnx import Kokoro
                import numpy as np
            except ImportError as error:
                raise ValueError("Install the reviewed offline Kokoro ONNX dependencies separately.") from error
            options = onnxruntime.SessionOptions()
            options.intra_op_num_threads = 2
            options.inter_op_num_threads = 1
            session = onnxruntime.InferenceSession(str(model), sess_options=options,
                                                   providers=["CPUExecutionProvider"])
            synth = Kokoro.from_session(session, str(extras["voice_pack"]))
            check(set(voices) <= set(synth.get_voices()), "Voice is not present in the local Kokoro pack.")
        else:
            try:
                backend = importlib.import_module("piper_tts")
            except ImportError as error:
                raise ValueError("Install the reviewed offline Piper runtime (1.9+) separately.") from error
            synth = backend.PiperVoice.load(str(model), config_path=str(extras["config"]), use_cuda=False)
        timings = {}
        for line, label, language, text, speed in script:
            dest = stage / (line + ".wav")
            with wave.open(str(dest), "wb") as wav:
                if args.backend == "kokoro":
                    samples, rate = synth.create(text, voice=label, lang=language, speed=speed)
                    samples = np.asarray(samples, dtype=np.float32)
                    check(samples.ndim == 1 and len(samples) >= 400 and np.all(np.isfinite(samples)) and
                          np.max(np.abs(samples)) > 0.001, "Missing or invalid Kokoro render.")
                    wav.setparams((1, 2, int(rate), 0, "NONE", "not compressed"))
                    wav.writeframes((samples.clip(-1, 1) * 32767).astype("<i2").tobytes())
                else:
                    cfg = backend.SynthesisConfig(length_scale=1 / speed, volume=0.8, sentence_silence=0.18,
                                                  normalize_audio=False)
                    synth.synthesize_wav(text, wav, syn_config=cfg)
            with wave.open(str(dest), "rb") as result:
                count, rate = result.getnframes(), result.getframerate()
                check(8000 <= rate <= 48000 and 0.05 <= count / rate <= 300 and result.getnchannels() == 1,
                      "Invalid WAV render.")
                check(any(result.readframes(count)), "Silent or empty WAV render.")
            if encode_mp3:
                mp3 = dest.with_suffix(".mp3")
                local_ffmpeg = [ffmpeg, "-nostdin", "-xerror", "-v", "error",
                                "-protocol_whitelist", "file,pipe"]
                subprocess.run(local_ffmpeg + ["-i", str(dest), "-map_metadata", "-1", "-c:a", "libmp3lame",
                                               "-b:a", "96k", str(mp3)], check=True)
                subprocess.run(local_ffmpeg + ["-i", str(mp3), "-map", "0:a:0", "-f", "null", "-"], check=True)
                dest.unlink()
                dest = mp3
            timings[dest.name] = {"seconds": round(count / rate, 3), "voice": label, "language": language}
        review_manifest(stage, "voice-auditions", backend=args.backend, script_sha256=digest(source),
                        durations=timings, note="Synthetic auditions only. Human direction, pacing, consent and rights review remain required.")


def finish_layers(args):
    try:
        from PIL import Image, ImageOps, ImageCms
        import io
        import numpy as np
    except ImportError as error:
        raise ValueError("Pillow with WebP and NumPy are required for local layer optimization.") from error
    source, doc = json_file(args.shots)
    episode = matching(doc.get("episode"), IDENT, "episode slug")
    plain(doc.get("source_receipt"), "owner image approval receipt", 300)
    shots = doc.get("shots")
    check(isinstance(shots, list) and 1 <= len(shots) <= 40, "Expected 1–40 shots.")
    Image.MAX_IMAGE_PIXELS = 20_000_000
    widths = (480, 960, 1440)
    seen = set()
    dimensions = {}
    with private_output(args.output, episode + "-layers") as stage:
        for shot in shots:
            check(isinstance(shot, dict), "Expected a shot object.")
            name = matching(shot.get("id"), IDENT, "shot id")
            check(name not in seen, "Repeated shot id: " + name)
            seen.add(name)
            art = shot.get("layers")
            check(isinstance(art, dict) and "background" in art and set(art) <= set(ROLES),
                  "Expected registered background, character and/or foreground layer paths.")
            palette = shot.get("palette", "painterly")
            check(palette in {"painterly", "warm", "none"}, "Unknown palette.")
            registered = None
            for role in ROLES:
                if role not in art:
                    continue
                file = local_file(art[role], {".png", ".webp", ".jpg", ".jpeg"}, source.parent)
                with Image.open(file) as im:
                    check(getattr(im, "n_frames", 1) == 1, "Only static art can be used as a registered layer.")
                    clean = ImageOps.exif_transpose(im)
                    w, h = clean.size
                    check(w >= 32 and h >= 32 and w * h <= 20_000_000, "Unsupported shot dimensions.")
                    plate = clean.convert("RGBA")
                    if clean.info.get("icc_profile"):
                        profile = ImageCms.ImageCmsProfile(io.BytesIO(clean.info["icc_profile"]))
                        base = clean if clean.mode in {"RGB", "CMYK", "LAB", "L"} else clean.convert("RGB")
                        rgb = ImageCms.profileToProfile(base, profile,
                                                        ImageCms.createProfile("sRGB"), outputMode="RGB")
                        rgb.putalpha(plate.getchannel("A"))
                        plate = rgb
                registered = registered or plate.size
                check(plate.size == registered, "Layer canvas differs in " + name + ".")
                alpha_range = plate.getchannel("A").getextrema()
                check((role == "background" and alpha_range == (255, 255)) or
                      (role != "background" and alpha_range[0] < alpha_range[1]),
                      "Background must be opaque; overlays need both visible and transparent pixels.")
                variants = sorted({min(limit, w) for limit in widths})
                for width in variants:
                    height = round(h * width / w)
                    img = plate.resize((width, height), Image.Resampling.LANCZOS)
                    # Resize premultiplied alpha (Pillow RGBA resampling) then grade visible RGB only.
                    opacity = img.getchannel("A")
                    if palette != "none":
                        arr = np.asarray(img.convert("RGB"), dtype=np.float32) / 255
                        luma = arr @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
                        tint = np.clip(0.54 - luma, 0, 0.45)[..., None]
                        warm = np.clip(luma - 0.29, 0, 0.5)[..., None]
                        shift = np.array([-0.075, 0.05, 0.10] if palette == "painterly" else [0.035, 0.005, 0.02])
                        arr = np.clip((arr - 0.022) * 1.06, 0, 1) ** 1.04 + tint * shift + warm * np.array([0.115, 0.049, -0.06])
                        img = Image.fromarray(np.uint8(np.clip(arr * 255 + 0.5, 0, 255)))
                        if role != "background":
                            img.putalpha(opacity)
                    dest = stage / f"{name}-{role}-{width}.webp"
                    img.save(dest, format="WEBP", quality=88, alpha_quality=100, method=5, exact=True)
                    with Image.open(dest) as test:
                        test.load()
                        check(test.size == (width, height), "Invalid WebP dimensions.")
                        if role != "background":
                            check(test.convert("RGBA").getchannel("A").tobytes() == opacity.tobytes(),
                                  "WebP did not preserve this layer alpha.")
                    dimensions[dest.name] = {"width": width, "height": height}
        review_manifest(stage, "webp-registered-layers", source_sha256=digest(source), sizes=dimensions,
                        note="Publication is not authorized by this optimization step.")


def comfy_command(args):
    source, doc = json_file(args.shots)
    episode = matching(doc.get("episode"), IDENT, "episode slug")
    plain(doc.get("source_receipt"), "owner input approval receipt", 300)
    jobs = doc.get("jobs")
    check(isinstance(jobs, list) and 1 <= len(jobs) <= 40, "Expected 1–40 keyframe jobs.")
    seen = set()
    models = doc.get("models", {})
    check(isinstance(models, dict), "Expected a models object.")
    k = matching(models.get("checkpoint", "sd_xl_base_1.0.safetensors"), BASENAME, "checkpoint basename")
    c = matching(models.get("controlnet", "control-lora-depth-rank128.safetensors"), BASENAME, "ControlLoRA basename")
    check(k.lower().endswith(".safetensors") and c.lower().endswith(".safetensors") and
          "flux" not in k.lower() and "flux" not in c.lower(), "Use local SDXL/SDXL Depth ControlLoRA safetensors, not FLUX.")
    with private_output(args.output, episode + "-comfy") as stage:
        for row in jobs:
            check(isinstance(row, dict), "Invalid keyframe job.")
            shot = matching(row.get("id"), IDENT, "job id")
            check(shot not in seen, "Repeated keyframe job.")
            seen.add(shot)
            ref = matching(row.get("reference"), BASENAME, "reference image basename")
            depth = matching(row.get("depth"), BASENAME, "depth image basename")
            check(ref.lower().endswith(".png") and depth.lower().endswith(".png"), "Inputs must be PNG basenames in local ComfyUI input/.")
            prompt = plain(row.get("prompt"), "positive prompt", 2400)
            negative = plain(row.get("negative", "blurred expression, watermark, commercial logo, copied character"),
                             "negative prompt", 1200, required=False)
            s = row.get("seed", 417)
            check(type(s) is int and 0 <= s <= 2**32 - 1, "Seed must be a 32-bit unsigned integer.")
            width, height = row.get("width", 1024), row.get("height", 576)
            check(all(type(v) is int and 384 <= v <= 1536 and v % 8 == 0 for v in (width, height)),
                  "Each canvas dimension needs multiples of 8, within 384–1536 pixels.")
            graph = json.loads((ROOT / "pipeline/comfyui_sdxl_keyframe_api.json").read_text(encoding="utf-8"))
            workflow = json.loads((ROOT / "pipeline/comfyui_arcane_dbz_workflow.json").read_text(encoding="utf-8"))
            nodes = {n["id"]: n for n in workflow["nodes"]}
            pairs = {1: ("ckpt_name", 0, k), 2: ("image", 0, ref), 3: ("image", 0, depth),
                     6: ("text", 0, prompt), 7: ("text", 0, negative), 8: ("control_net_name", 0, c),
                     11: ("seed", 0, s), 13: ("filename_prefix", 0, f"Lityfied_{episode}_{shot}")}
            for index, (key, widget, value) in pairs.items():
                graph[str(index)]["inputs"][key] = nodes[index]["widgets_values"][widget] = value
            for i, (key, value) in enumerate((("width", width), ("height", height))):
                graph["10"]["inputs"][key] = nodes[10]["widgets_values"][i] = value
            check({str(n): d["type"] for n, d in nodes.items()} ==
                  {n: d["class_type"] for n, d in graph.items()}, "UI/API graph drift.")
            write_json(stage / f"{shot}.workflow.json", workflow)
            write_json(stage / f"{shot}.api.json", graph)
        review_manifest(stage, "comfyui-sdxl-still-job-templates", source_sha256=digest(source),
                        note="Graphs prepared offline; no GPU inference or cloud transfer performed.")


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    modes = cli.add_subparsers(required=True, dest="operation")
    voice = modes.add_parser("voice", help="synthesize explicitly licensed local voice presets to private WAV or MP3")
    voice.add_argument("--script", required=True)
    voice.add_argument("--backend", choices=("kokoro", "piper"), required=True)
    voice.add_argument("--model", required=True, help="existing local ONNX file")
    voice.add_argument("--voices", help="Kokoro local voice pack")
    voice.add_argument("--config", help="Piper local .onnx.json config")
    voice.add_argument("--rights", required=True, help="local hash-bound registry and license notes")
    voice.add_argument("--output", help="fresh private output folder")
    voice.add_argument("--format", choices=("wav", "mp3"), default="wav", help="private output format (MP3 requires existing FFmpeg)")
    voice.set_defaults(run=voice_command)
    for mode, task, help_text in (
        ("layers", finish_layers, "grade and resize already registered layers"),
        ("comfy-batch", comfy_command, "prepare paired importable UI and API SDXL still workflows")):
        command = modes.add_parser(mode, help=help_text)
        command.add_argument("--shots", required=True)
        command.add_argument("--output", help="fresh private output folder")
        command.set_defaults(run=task)
    args = cli.parse_args()
    try:
        args.run(args)
    except Exception as error:
        # Provider libraries may include script text in exception strings. Keep those private.
        description = str(error) if isinstance(error, (ValueError, OSError)) else type(error).__name__
        print("Local production prep stopped:", description, file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

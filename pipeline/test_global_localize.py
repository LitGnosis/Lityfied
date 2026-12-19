import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from global_localize import argos_code, default_voice, Cue, render_dub

SCRIPT = Path(__file__).with_name("global_localize.py")
SRT = "\ufeff7\r\n00:00:01,050 --> 00:00:02,275\r\nShadows & <b>light</b>\r\n\r\n8\r\n00:00:02.275 --> 00:00:03,750\r\nLantern Valley\r\n"


class Localize(unittest.TestCase):
    def run_cli(self, source, out, *args):
        return subprocess.run([sys.executable, str(SCRIPT), str(source),
                               "--target", "en", "--out", str(out), *args],
                              text=True, capture_output=True)

    def test_ten_voice_defaults_respect_regions(self):
        self.assertEqual(default_voice("en"), "en-US-GuyNeural")
        self.assertEqual(default_voice("ja-JP"), "ja-JP-KeitaNeural")
        self.assertEqual(default_voice("ko-KR"), "ko-KR-SunHiNeural")
        self.assertEqual(default_voice("id-ID"), "id-ID-GadisNeural")
        self.assertEqual(default_voice("pt-br"), "pt-BR-AntonioNeural")
        self.assertIsNone(default_voice("pt-PT"))
        self.assertIsNone(default_voice("es-ES"))
        for locale in ("en", "es", "pt-BR", "fr", "hi", "ja", "ar", "de", "ko", "id"):
            self.assertIsNotNone(default_voice(locale))

    def test_argos_brazilian_model_is_not_generic_portuguese(self):
        self.assertEqual(argos_code("pt-br"), "pb")
        self.assertEqual(argos_code("pt-PT"), "pt")
        self.assertEqual(argos_code("es-MX"), "es")

    def test_srt_and_vtt_keep_timing(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            source, out = root / "sample.srt", root / "out"
            source.write_bytes(SRT.encode())
            result = self.run_cli(source, out)
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("00:00:01,050 --> 00:00:02,275", (out / "en/captions.srt").read_text())
            self.assertIn("Shadows &amp; &lt;b&gt;light&lt;/b&gt;", (out / "en/captions.vtt").read_text())
            result = self.run_cli(source, out)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn("not overwritten", result.stderr)

    def test_json_metadata_and_validation(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            source, out = root / "sample.json", root / "out"
            source.write_text(json.dumps({"cues":[{"start":1.005,"endMs":2350,"text":"The Gate"}],
                "metadata":{"title":"The Programming","keywords":["gnosis"],"id":"master"}}))
            result = self.run_cli(source, out)
            self.assertEqual(result.returncode, 0, result.stderr)
            payload = json.loads((out / "en/metadata.json").read_text())
            self.assertEqual(payload["cues"][0]["startMs"], 1005)
            self.assertEqual(payload["metadata"]["id"], "master")
            self.assertEqual(payload["status"], "review_required")
            source.write_text('[{"startMs":2000,"endMs":1000,"text":"Late"}]')
            result = self.run_cli(source, root / "bad")
            self.assertEqual(result.returncode, 1)
            self.assertFalse((root / "bad").exists())

    def test_dub_privacy_gate(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            source = root / "sample.srt"
            source.write_bytes(SRT.encode())
            result = self.run_cli(source, root / "out", "--dub", "edge-tts")
            self.assertIn("requires --allow-external-tts", result.stderr)
            self.assertFalse((root / "out").exists())

    @unittest.skipUnless(shutil.which("ffmpeg") and shutil.which("ffprobe"), "FFmpeg unavailable")
    def test_dub_builds_timed_mp3_and_rejects_overrun(self):
        def tone(_text, _voice, path):
            subprocess.run(["ffmpeg","-v","error","-y","-f","lavfi","-i",
                            "sine=frequency=440:duration=0.2",str(path)], check=True)
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            render_dub([Cue(250, 600, "a"), Cue(1000, 1500, "b")], "fake",
                       root / "out.mp3", root, tone)
            duration = float(subprocess.check_output(["ffprobe","-v","error",
                "-show_entries","format=duration","-of","csv=p=0",str(root / "out.mp3")]))
            self.assertAlmostEqual(duration, 1.5, delta=0.06)
            with self.assertRaisesRegex(ValueError, "longer"):
                render_dub([Cue(0, 100, "a")], "fake", root / "bad.mp3", root, tone)
            self.assertFalse((root / "bad.mp3").exists())


#!/usr/bin/env python3
"""Original synthetic fixture checks; no model downloads or network."""
from copy import deepcopy
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

PIPELINE = Path(__file__).resolve().parent
CLI = PIPELINE / "generate_voice_and_art.py"


class PrepTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)

    def document(self, name, data):
        out = self.root / name
        out.write_text(json.dumps(data), encoding="utf-8")
        return out

    def run_cli(self, *args, success=True):
        result = subprocess.run([sys.executable, str(CLI), *map(str, args)],
                                check=False, capture_output=True, text=True, timeout=90)
        self.assertEqual(result.returncode, 0 if success else 2, result.stdout + result.stderr)
        return result

    def check_manifest(self, out):
        data = json.loads((out / "review.json").read_text())
        self.assertEqual(data["status"], "PRIVATE_REVIEW_ONLY")
        for name, sha in data["outputs_sha256"].items():
            self.assertEqual(hashlib.sha256((out / name).read_bytes()).hexdigest(), sha)
        return data

    def test_registered_layers_and_alpha(self):
        from PIL import Image
        src = Image.new("RGB", (1000, 500), (198, 115, 65))
        src.save(self.root / "bg.png")
        mask = Image.new("RGBA", (1000, 500), (4, 20, 80, 10))
        mask.paste((200, 50, 70, 230), (20, 90, 700, 416))
        mask.save(self.root / "actor.png")
        project = {"episode": "test-city", "source_receipt": "locally generated synthetic layered test",
                   "shots": [{"id": "shot-01", "palette": "painterly",
                              "layers": {"background": "bg.png", "character": "actor.png"}}]}
        out = self.root / "graded"
        src_path = self.document("layer-input.json", project)
        self.run_cli("layers", "--shots", src_path, "--output", out)
        self.assertEqual(len(self.check_manifest(out)["outputs_sha256"]), 6)
        with Image.open(out / "shot-01-character-1000.webp") as graded:
            self.assertEqual(graded.size, (1000, 500))
            self.assertEqual(graded.getchannel("A").tobytes(), mask.getchannel("A").tobytes())
            self.assertNotEqual(graded.getpixel((180, 100)), mask.getpixel((180, 100)))
            self.assertNotIn("exif", graded.info)
        self.assertFalse((self.root / "public").exists())
        self.run_cli("layers", "--shots", src_path, "--output", out, success=False)
        self.run_cli("layers", "--shots", src_path, "--output", self.root / "public/out", success=False)
        Image.new("RGBA", (999, 500), (250, 135, 65, 20)).save(self.root / "actor.png")
        self.run_cli("layers", "--shots", src_path, "--output", self.root / "mismatch", success=False)
        self.assertFalse((self.root / "mismatch").exists())

    def test_comfy_ui_api_parity_and_bad_inputs(self):
        fixture = {"episode": "city", "source_receipt": "synthetic authored prompt and guides",
                   "jobs": [{"id": "hero", "reference": "hero.png", "depth": "layout.png",
                             "prompt": "A copper lantern in an original city.", "seed": 124}]}
        out = self.root / "prepared"
        self.run_cli("comfy-batch", "--shots", self.document("comfy.json", fixture), "--output", out)
        self.assertEqual(len(self.check_manifest(out)["outputs_sha256"]), 2)
        graph = json.loads((out / "hero.api.json").read_text())
        ui = json.loads((out / "hero.workflow.json").read_text())
        nodes = {n["id"]: n for n in ui["nodes"]}
        self.assertEqual(graph["2"]["inputs"]["image"], "hero.png")
        self.assertEqual(graph["11"]["inputs"]["seed"], 124)
        self.assertEqual(nodes[11]["widgets_values"][0], 124)
        self.assertEqual(len(nodes), 13)
        self.assertEqual(len(ui["links"]), 18)
        bad = deepcopy(fixture)
        bad["jobs"][0]["reference"] = "https://redact.example/hero.png"
        self.run_cli("comfy-batch", "--shots", self.document("bad-url.json", bad), "--output", self.root / "bad", success=False)
        bad = deepcopy(fixture)
        bad["models"] = {"checkpoint": "Flux-Schnell.safetensors"}
        self.run_cli("comfy-batch", "--shots", self.document("bad-model.json", bad), "--output", self.root / "bad", success=False)

    def test_voice_rights_reject_missing_or_changed_files_before_backend(self):
        model = self.root / "test-model.onnx"
        voices = self.root / "test-voices.bin"
        model.write_bytes(b"fixture; not a voice model")
        voices.write_bytes(b"fixture; not a voice pack")
        doc = {"episode": "test", "source_receipt": "original test phrase",
               "lines": [{"id": "first", "text": "The blue lantern waits.", "voice": "synthetic_test", "language": "en-us"}]}
        args = ("voice", "--script", self.document("voice.json", doc), "--backend", "kokoro",
                "--model", model, "--voices", voices)
        rights = {"backend": "kokoro", "model_sha256": "0" * 64, "voice_pack_sha256": "0" * 64, "voices": {}}
        self.assertIn("does not match", self.run_cli(*args, "--rights", self.document("rights.json", rights),
                                                    "--output", self.root / "wrong-hash", success=False).stderr)
        for key, file in (("model", model), ("voice_pack", voices)):
            rights[key + "_sha256"] = hashlib.sha256(file.read_bytes()).hexdigest()
        self.assertIn("not cleared", self.run_cli(*args, "--rights", self.document("empty-rights.json", rights),
                                                 "--output", self.root / "no-license", success=False).stderr)
        self.assertFalse((self.root / "wrong-hash").exists())
        self.assertFalse((self.root / "no-license").exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)

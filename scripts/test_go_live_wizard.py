import json
import subprocess
import tempfile
import unittest
import zlib
from pathlib import Path
from unittest.mock import patch

import go_live_wizard as w


def png(wd=32, ht=32):
    def chunk(kind, payload=b""):
        return (len(payload).to_bytes(4,"big") + kind + payload
                + zlib.crc32(kind + payload).to_bytes(4,"big"))
    dims = wd.to_bytes(4,"big")+ht.to_bytes(4,"big")+bytes([8,2,0,0,0])
    return b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",dims)+chunk(b"IDAT", zlib.compress(bytes((3*wd+1)*ht)))+chunk(b"IEND")


class LaunchWizardTests(unittest.TestCase):
    def test_exact_public_urls_only(self):
        valid = {"bundle":"https://buy.stripe.com/aBcDeFgHiJK", "workbook":"https://d01356.sibforms.com/serve/ABC123",
                 "amazon":"https://www.amazon.com/dp/B0HQ1JGPW4", "ingram":"https://bookshop.org/p/books/a/101",
                 "digital":"https://books2read.com/u/Ab123", "faire":"https://www.faire.com/direct/lit-gnosis",
                 "clipper":"https://drive.google.com/drive/folders/a1b2c3d4e5",
                 "affiliate":"https://example.gumroad.com/affiliates",
                 "spotify":"https://open.spotify.com/show/3lxJAs10OOvi6R69cVUoJF"}
        for k,v in valid.items():
            self.assertEqual(w.clean_url(k,v),v)
        for k,u in [("bundle","https://buy.stripe.com/test_xxx"),("workbook","https://hook.example.com/private"),
                    ("amazon","https://www.amazon.com"),("x","https://x.com/@other"),("kick","https://kick.com/login"),
                    ("youtube","https://www.youtube.com@evil.example/@name"),("faire","https://faire.com.evil.example/direct/foo"),
                    ("clipper","https://drive.google.com/drive/folders/a1b2c3d4e5?key=secret"),
                    ("merch","javascript:alert(1)")]:
            with self.subTest(k=k,u=u), self.assertRaises(ValueError):
                w.clean_url(k,u)
        for value in ("a" * 10, "a"*11+"\n", 'https://youtube.com'):
            with self.assertRaises(ValueError):
                w.video_id(value)

    def test_config_and_panel_preserve_unmanaged_content(self):
        initial = "// comment\nexport const unusedKey={foo:'bar'};\n"
        match, entries = w.json_object(initial, w.CONFIG_BLOCK, optional=True)
        self.assertFalse(entries)
        text = w.set_block(initial, match, {"workbook":"https://litgnosis.com/vault.html", "other":"retain"})
        match, entries = w.json_object(text, w.CONFIG_BLOCK)
        entries["amazon"] = "https://www.amazon.com/dp/B0HQ1JGPW4"
        updated = w.set_block(text, match, entries)
        self.assertTrue(updated.startswith(initial.rstrip()))
        self.assertIn('"other": "retain"', updated)
        orig = '<main><a href="/shop">Shop</a></main>'
        p = w.panel(entries)
        page = w.studio_page(orig, p)
        self.assertEqual(w.studio_page(page,p), page)
        self.assertIn('<a href="/shop">Shop</a>', page)
        self.assertIn(entries["amazon"], page)
        self.assertNotIn("affiliate",page)

    def test_real_media_headers_size_and_duration(self):
        self.assertEqual(w.image_meta(png(),'.png'),{"width":32,"height":32})
        with self.assertRaises(ValueError):
            w.image_meta(b'<svg onload="bad">','.png')
        frame = b'\xff\xfb\x90\x64'+bytes(413)
        self.assertEqual(w.mp3_meta(frame*3),{"durationMs":78})
        with self.assertRaises(ValueError):
            w.mp3_meta(frame*2+b"x")
        with tempfile.TemporaryDirectory() as r:
            f=Path(r)/"narration_test_file.mp3"
            f.write_bytes(frame*3)
            name, _, meta=w.load_asset(str(f),"pilot-beat-1-voice",6000)
            self.assertRegex(name,r"^public/media/audio/the-programming/pilot-beat-1-voice-[0-9a-f]{16}\.mp3$")
            with self.assertRaises(ValueError):
                w.load_asset(str(f),"pilot-beat-1-voice",77)

    def test_media_registry_drives_existing_player(self):
        with tempfile.TemporaryDirectory() as r:
            root=Path(r)
            (root/w.REGISTRY).parent.mkdir(parents=True)
            actual=(Path(__file__).resolve().parents[1]/w.REGISTRY).read_text()
            (root/w.REGISTRY).write_text(actual)
            art=root/"reaction.png"
            art.write_bytes(png())
            with patch("builtins.input", side_effect=[str(art),"","","","","","","","","y","Owner-approved","Playback passed"]):
                edits=w.collect_media(root)
            w.write(root,edits)
            _, cfg = w.json_object((root/w.REGISTRY).read_text(),w.REGISTRY_BLOCK)
            self.assertTrue(cfg["pilot"]["beats"]["1"]["character"].endswith(".png"))
            subprocess.run(["node","-e", """
                global.window={}; require(process.argv[1]);
                const raw={acts:[{image:'/default.webp',duration:6000}]};
                const episode=window.LityfiedApprovedEditions.apply('pilot', raw);
                if (episode===raw || !episode.edition.layered || !episode.acts[0].character.endsWith('.png')) process.exit(1);
            """,str(root/w.REGISTRY)],check=True)

    def test_publisher_installer_and_cinema(self):
        with tempfile.TemporaryDirectory() as r:
            root=Path(r)
            (root/w.PUBLISHER_VIDEO).parent.mkdir(parents=True)
            (root/w.PUBLISHER_VIDEO).write_text("module.exports={FEATURED_YOUTUBE_VIDEO_ID:'',FEATURED_YOUTUBE_EMBED_VERIFIED:false};")
            (root/"package.json").write_text('{"scripts":{"build":"node build.cjs"}}')
            page=root/"generated-site/public/links/index.html"
            page.parent.mkdir(parents=True)
            page.write_text("<main>Keep this</main>")
            opts={"featured":"ABCDEFGHIJK","workbook":"https://litgnosis.com/vault.html"}
            w.write(root,w.publisher_plan(root,opts))
            self.assertIn("'ABCDEFGHIJK'",(root/w.PUBLISHER_VIDEO).read_text())
            self.assertIn("VERIFIED:true",(root/w.PUBLISHER_VIDEO).read_text())
            for _ in range(2):
                subprocess.run(["node",str(root/w.INSTALLER)],check=True)
            self.assertEqual(page.read_text().count(w.BEGIN),1)
            self.assertIn("Keep this",page.read_text())
            self.assertIn("ABCDEFGHIJK",page.read_text())
            self.assertEqual(json.loads((root/"package.json").read_text())["scripts"]["build"],
                             "node build.cjs && node "+w.INSTALLER)

    def test_exact_commit_and_no_duplicate_render_trigger(self):
        sha="a"*40
        deploy={"id":"dep-123","status":"live","commit":{"id":sha}}
        with patch.object(w, "get", side_effect=[json.dumps([{"deploy":deploy}]),json.dumps(deploy)]) as http:
            w.render_deploy(w.STUDIO,sha,"test-token")
            self.assertEqual(http.call_count,2)
            self.assertTrue(all(len(c.args)==2 for c in http.call_args_list))
        with patch.object(w,"get", side_effect=[b"[]",json.dumps(deploy),json.dumps(deploy)]) as http:
            w.render_deploy(w.STUDIO,sha,"test-token")
            self.assertEqual(http.call_args_list[1].args[-1],{"commitId":sha})


if __name__ == "__main__":
    unittest.main()

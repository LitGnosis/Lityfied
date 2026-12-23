#!/usr/bin/env python3
"""No-model/no-network smoke for deterministic draft and private output boundaries."""
import tempfile
import subprocess
import sys
from pathlib import Path
import unittest
import json
from creator_preview import ROOT, draft, validate, target_path

class CreatorPreviewTests(unittest.TestCase):
    def test_draft(self):
        doc=validate(draft('Original idea','The lantern is still burning.','Take the next step.'))
        self.assertEqual(len(doc['beats']),3)
        self.assertEqual(doc['beats'][0]['text'],'The lantern is still burning.')
        self.assertEqual(doc['beats'][-1]['text'],'Take the next step.')
    def test_invalid_script(self):
        for doc in ({'title':'x','beats':[]},{'title':'x','beats':[{'heading':'x','text':'x'*181}]},{}):
            with self.assertRaises(ValueError):validate(doc)
    def test_private_output(self):
        with self.assertRaises(ValueError):target_path(ROOT/'public'/'never-export-here')
        with tempfile.TemporaryDirectory() as t:
            with self.assertRaises(ValueError):target_path(t)
            target=Path(t)/'draft'
            cli=[sys.executable,str(ROOT/'pipeline/creator_preview.py'),'--title','Test','--idea','An original thought.','--action','Reflect.','--draft-only','--output',str(target)]
            subprocess.run(cli,check=True)
            self.assertTrue((target/'script.json').is_file())
            self.assertEqual(json.loads((target/'script.json').read_text())['title'],'Test')
            self.assertNotEqual(subprocess.run(cli,capture_output=True).returncode,0)
            fail=cli.copy(); fail.remove('--draft-only');fail[-1]=str(Path(t)/'render')
            self.assertNotEqual(subprocess.run(fail,capture_output=True).returncode,0)
            self.assertFalse((Path(t)/'render').exists())
    def test_public_copy(self):
        landing=(ROOT/'public/creator-lab/landing.html').read_text()
        self.assertIn('Hosted',landing)
        self.assertIn('invite access are not active',landing)
        self.assertNotIn('Start creating free',landing)
        self.assertNotIn('creator_preview_ui',landing)
        self.assertNotIn('onrender.com/unified',landing)

if __name__=='__main__':unittest.main()

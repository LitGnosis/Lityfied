import unittest, tempfile, json
import sys; sys.dont_write_bytecode=True
from pathlib import Path
import importlib.util
ROOT=Path(__file__).resolve().parents[1]/"public"/"creator-lab"/"longform-tools"
spec=importlib.util.spec_from_file_location("convert", ROOT/"production-pack.py")
convert=importlib.util.module_from_spec(spec); spec.loader.exec_module(convert)
class Test(unittest.TestCase):
    def fixture(self):
        return json.loads((ROOT/'fixture.json').read_text())
    def test_all_styles(self):
        for style in convert.STYLES:
            self.assertEqual(convert.normalise(self.fixture(),style)['duration_frames'],48)
    def test_v2(self):
        d={'schema':'lityfied-screenplay-manifest','version':2,'targetSeconds':1,'scenes':[{'heading':'Scene','shotSlots':[{'id':'s1','startSeconds':0,'durationSeconds':1,'dialogueText':'planned text'}]}],'acts':[{'id':'act-1','shotIds':['s1']}]}
        p=convert.normalise(d,'anime')
        self.assertEqual(p['duration_frames'],24);self.assertEqual(p['shots'][0]['captions'],{});self.assertEqual(p['shots'][0]['planning']['dialogueText'],'planned text')
        with tempfile.TemporaryDirectory() as t:
            source=Path(t)/'script.json';source.write_text(json.dumps(d));dest=Path(t)/'pack';convert.make_pack(source,dest,'anime')
            template=json.loads((dest/'assembly-template.json').read_text());self.assertEqual(template['acts'][0]['clips'][0]['file'],'act-001/shot-0001.mp4')
    def test_legacy(self):
        p=convert.normalise({'duration':5,'timing':[{'start':.5,'end':3,'text':'Hello'}]},'documentary')
        self.assertEqual(p['duration_frames'],120)
        self.assertEqual(p['shots'][0]['captions']['en'][0]['start_frame'],12)
    def test_gap_overlap(self):
        for frame in (23,25):
            p=self.fixture();p['shots'][1]['start_frame']=frame
            with self.assertRaises(ValueError):convert.normalise(p,'anime')
    def test_caption_overlap(self):
        p=self.fixture();p['shots'][0]['captions']['en']=[{'start_frame':0,'end_frame':20,'text':'a'},{'start_frame':19,'end_frame':24,'text':'b'}]
        with self.assertRaises(ValueError):convert.normalise(p,'anime')
    def test_path_escape(self):
        with self.assertRaises(ValueError):convert.path_in(Path.cwd(),'../private.png',{'.png'})
    def test_pack_missing(self):
        with tempfile.TemporaryDirectory() as t:
            dest=Path(t)/'pack';convert.make_pack(ROOT/'fixture.json',dest,'anime')
            status=json.loads((dest/'language-status.json').read_text())
            self.assertIsNone(status['ar']['subtitle_file'])
            self.assertTrue((dest/'captions-en.srt').exists())
            with self.assertRaises(FileExistsError):convert.make_pack(ROOT/'fixture.json',dest,'anime')
if __name__=='__main__':unittest.main()

import hashlib, subprocess, unittest
from contextlib import contextmanager
from unittest.mock import Mock
from uuid import uuid4

from tools import colocated_native_media as m

class Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mp3=subprocess.check_output(['ffmpeg','-v','error','-f','lavfi','-i','sine=duration=1','-f','mp3','-'])
        cls.srt=b'1\n00:00:00,000 --> 00:00:01,000\nReviewed sentence.\n'
    def test_validation(self):
        m.validate_voice(self.mp3,self.srt,1)
        for invalid in (b'invalid',self.srt.replace(b'01,000',b'02,000')):
            with self.assertRaises(ValueError):m.validate_voice(self.mp3,invalid,1)
    def test_atomic_completion_both_assets(self):
        job=uuid4()
        digest=hashlib.sha256(b'Reviewed sentence.').hexdigest()
        c=Mock()
        c.execute.return_value.fetchone.side_effect=[dict(id=job,workspace_id=uuid4(),started_at='now',kind='voice',prompt='Reviewed sentence.'), dict(email='owner',billing_hold=False),dict(n=0),dict(id=job)]
        @contextmanager
        def db():yield c
        self.assertTrue(m.work(['owner'],db=db,voice_job=job,voice_digest=digest,
                        render_voice=lambda _:({'voice.mp3':self.mp3,'captions.srt':self.srt},1),progress=lambda _:None))
        self.assertEqual(c.execute.call_args_list[0].args[1],(['owner'],job,digest))
        self.assertEqual([x.args[1][2] for x in c.execute.call_args_list[-2:]],['voice.mp3','captions.srt'])
    def test_unmatched_never_claimed(self):
        job=uuid4()
        c=Mock()
        c.execute.return_value.fetchone.return_value=None
        @contextmanager
        def db(): yield c
        provider=Mock()
        self.assertFalse(m.work(['owner'],db=db,voice_job=job,voice_digest='a'*64,render_voice=provider,progress=lambda _:None))
        c.execute.assert_called_once()
        provider.assert_not_called()
        self.assertIn('j.id=%s::uuid',m.CLAIM)
        self.assertIn('pg_catalog.sha256',m.CLAIM)
        self.assertIn("j.kind='music'",m.CLAIM)

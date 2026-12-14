import contextlib
import unittest
from unittest.mock import Mock
from tools import colocated_native_media as m

E=dict(LITYFIED_COLOCATED_WORKERS=m.AUTH,LITYFIED_MEDIA_PROVIDER_FENCE='true',LITYFIED_COLOCATED_MEDIA_MODE='native-instrumental-only',
       NATIVE_AUDIO_ENABLED='true',PREPAYMENT_MODE='true',PREPAYMENT_INVITE_EMAILS='Fixture@EXAMPLE.INVALID')

class Tests(unittest.TestCase):
    def test_scope(self):
        self.assertEqual(m.policy(E),(['fixture@example.invalid'],None,None))
        for overrides in ({'AUDIO_PROVIDER':'vendor'},{'PAID_CHECKOUT_ENABLED':'true'},{'PREPAYMENT_INVITE_EMAILS':''},
                          {'LITYFIED_COLOCATED_MEDIA_MODE':'normal'},{'LITYFIED_MEDIA_PROVIDER_FENCE':'false'}):
            with self.assertRaises(ValueError): m.policy(dict(E,**overrides))
    def test_claim_narrow_and_no_paid_dispatch(self):
        c=Mock()
        c.execute.return_value.fetchone.return_value=None
        render=Mock()
        self.assertFalse(m.work(m.policy(E)[0],db=lambda:contextlib.nullcontext(c),synthesize=render,progress=lambda k:None))
        c.execute.assert_called_once_with(m.CLAIM,(['fixture@example.invalid'],None,None))
        self.assertIn("j.kind='music'",m.CLAIM)
        self.assertIn("lower(w.owner_email)=ANY",m.CLAIM)
        self.assertIn("SKIP LOCKED",m.CLAIM)
        render.assert_not_called()
    def test_real_provider_free_media(self):
        audio=m.synthesize('Original deterministic test cue',15)
        self.assertTrue(audio.startswith(b'ID3'))
        self.assertGreater(len(audio),50000)

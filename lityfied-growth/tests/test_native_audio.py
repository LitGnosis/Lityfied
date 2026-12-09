import unittest,shutil
from app import native_audio
class NativeAudioTest(unittest.TestCase):
    def test_speech(self):
        self.assertTrue(shutil.which('espeak-ng'))
        audio,captions,duration=native_audio.speech('A new story begins. The future belongs to creators.')
        self.assertGreater(len(audio),1000)
        self.assertIn(b'00:00:00,000 -->',captions)
        self.assertGreater(duration,1)
    def test_music(self):
        self.assertGreater(len(native_audio.music('original cinematic instrumental',15)),1000)
    def test_caps(self):
        with self.assertRaises(ValueError):native_audio.music('test',31)
        with self.assertRaises(ValueError):native_audio.speech('x'*4001)

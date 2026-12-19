import tempfile, wave, struct, math, unittest
from pathlib import Path
from master_audiobook import master, stats, loudness, probe, cbr_192k, ff

class MasteringTest(unittest.TestCase):
    def fixture(self, path, silent=False, seconds=8):
        with wave.open(str(path), 'wb') as wav:
            wav.setparams((1, 2, 44100, 0, 'NONE', 'not compressed'))
            wav.writeframes(b''.join(struct.pack('<h', 0 if silent else int(4500 * math.sin(2 * math.pi * 400 * n / 44100))) for n in range(seconds * 44100)))

    def test_decoded_output_validates_lufs_true_peak_and_encoding(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            src, dest=root/'fixture.wav', root/'fixture.mp3'
            self.fixture(src)
            row=master(src,dest,1,None,1.0,2.5)
            stream,duration=probe(dest)
            measured=loudness(dest,'anull')
            self.assertAlmostEqual(float(measured['input_i']), row['integrated_lufs'], delta=.01)
            self.assertLessEqual(abs(float(measured['input_i']) + 20), .5)
            self.assertLessEqual(float(measured['input_tp']), -3.0)
            self.assertGreaterEqual(stats(dest)[0], -23.0)
            self.assertAlmostEqual(duration,11.5,delta=.1)
            self.assertEqual(stream['codec_name'],'mp3')
            self.assertEqual(stream['sample_rate'],'44100')
            self.assertEqual(stream['bit_rate'],'192000')
            self.assertEqual(stream['channels'],1)

    def test_variable_bitrate_is_rejected(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            src, dest=root/'fixture.wav', root/'variable.mp3'
            self.fixture(src)
            ff('-i',src,'-ar','44100','-c:a','libmp3lame','-q:a','4',dest)
            self.assertFalse(cbr_192k(dest))

    def test_silence_is_rejected_without_a_master(self):
        with tempfile.TemporaryDirectory() as directory:
            root=Path(directory)
            src, dest=root/'silence.wav', root/'silence.mp3'
            self.fixture(src,silent=True,seconds=2)
            with self.assertRaisesRegex(RuntimeError,'Silent or invalid'):
                master(src,dest,1,None,1.0,2.5)
            self.assertFalse(dest.exists())

if __name__ == '__main__':
    unittest.main()

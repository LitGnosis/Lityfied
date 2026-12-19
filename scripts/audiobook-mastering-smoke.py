from pathlib import Path
import json,subprocess,tempfile
ROOT=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp:
    p=Path(temp);raw=p/'raw';raw.mkdir();out=p/'out'
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','sine=frequency=440:duration=8','-c:a','pcm_s16le',str(raw/'01-test.wav')],check=True)
    subprocess.run([str(ROOT/'publishing/master_audiobook.sh'),'--input',str(raw),'--output',str(out)],check=True)
    report=json.loads((out/'mastering-report.json').read_text())['results'][0]
    assert -23<=report['rms_dbfs']<=-18,report
    assert report['sample_peak_dbfs']<=-3 and report['true_peak_dbtp']<=-3,report
    assert report['bit_rate']==192000 and report['sample_rate']==44100,report
    assert (out/'01-test.mp3').is_file()
    subprocess.run(['ffmpeg','-v','error','-f','lavfi','-i','anullsrc=r=44100:cl=mono','-t','3',str(raw/'02-silence.wav')],check=True)
    bad=subprocess.run([str(ROOT/'publishing/master_audiobook.sh'),'--input',str(raw),'--output',str(p/'bad')])
    assert bad.returncode!=0 and not (p/'bad'/'02-silence.mp3').exists()
print('Audiobook mastering synthetic fixture and silent-input rejection passed')

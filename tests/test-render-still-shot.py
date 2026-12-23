#!/usr/bin/env python3
"""Local synthetic 6-second render/rejection QA, no external assets."""
import json, subprocess, sys, tempfile
from pathlib import Path
TOOL=Path(__file__).resolve().parents[1]/"public"/"creator-lab"/"longform-tools"/"render-still-shot.py"

def run(args,expected=0):
    result=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    assert result.returncode==expected,(result.returncode,result.stdout)
    return result.stdout

with tempfile.TemporaryDirectory(prefix="lityfied-shot-qa-") as td:
    root=Path(td);src=root/"input";src.mkdir(mode=0o700)
    run(["ffmpeg","-v","error","-f","lavfi","-i","color=c=darkgreen:size=1280x720","-frames:v","1","-threads","1",str(src/"still.png")])
    run(["ffmpeg","-v","error","-f","lavfi","-i","sine=frequency=220:sample_rate=44100:duration=3","-c:a","libmp3lame",str(src/"three.mp3")])
    run(["ffmpeg","-v","error","-f","lavfi","-i","sine=frequency=220:sample_rate=48000:duration=7",str(src/"seven.wav")])
    args=[sys.executable,str(TOOL),"--input-root",str(src),"--image","still.png","--seconds","6","--resolution","720","--shot-id","shot-one","--review-rights-confirmed","--motion","still"]
    reject=root/"rejected";result=run(args+["--output-dir",str(reject),"--audio","seven.wav"],2)
    assert "exceeds the planned shot" in result and not reject.exists()
    output=root/"review";tail=["--output-dir",str(output),"--audio","three.mp3","--caption","Literal %{pts}: safe caption."]
    result=json.loads(run(args+tail))
    assert result["frames"]==144 and result["duration_seconds"]==6 and result["decoded"] and result["decoded_audio_samples"]==144000 and result["padded_silence_samples"]==144000
    assert "Literal %{pts}" in (output/"shot-one.srt").read_text()
    unchanged=(output/"shot-one.mp4").read_bytes()
    assert "Refusing to overwrite" in run(args+tail,2)
    assert (output/"shot-one.mp4").read_bytes()==unchanged
    print("Actual 720p/H264/AAC fixed six seconds, MP3 padding, literal unexpanded caption, too-long refusal before output, no overwrite PASS")

"""Build-time two-scene assembly check. Uses synthetic test tones, never paid AI."""
import tempfile, pathlib, subprocess, json, re
from worker.stitch import stitch
def ff(*args):
    subprocess.run(["ffmpeg","-y","-hide_banner","-loglevel","error",*args],check=True)
with tempfile.TemporaryDirectory() as d:
    root=pathlib.Path(d)
    clips=[]
    for idx,freq in enumerate((440,660)):
        path=root/f"scene{idx}.mp4"
        ff("-f","lavfi","-i","color=c=blue:s=320x180:r=24:d=2","-f","lavfi","-i",f"sine=frequency={freq}:sample_rate=48000:duration=2","-c:v","libx264","-c:a","aac","-t","2",str(path))
        clips.append({"path":str(path),"durationSeconds":2})
    for res in [(320,180),(3840,2160)]:
        out=stitch({"clips":clips},root,root/f"out-{res[0]}",*res,preset="ultrafast")
        probe=json.loads(subprocess.check_output(["ffprobe","-v","error","-show_streams","-show_format","-of","json",out]))
        assert abs(float(probe["format"]["duration"])-4)<0.15, probe["format"]
        assert any(s["codec_type"]=="audio" for s in probe["streams"])
        assert any(s["codec_type"]=="video" and (s["width"],s["height"])==res for s in probe["streams"])
        for start in (0.3,2.3):
            p=subprocess.run(["ffmpeg","-hide_banner","-ss",str(start),"-i",out,"-t","1","-vn","-af","volumedetect","-f","null","-"],capture_output=True,text=True,check=True)
            match=re.search(r"mean_volume: (-?[0-9.]+) dB",p.stderr)
            assert match and float(match.group(1))>-40,p.stderr
    print("PASS: two scenes, four seconds, non-silent audio in both scenes, preview and 4K")

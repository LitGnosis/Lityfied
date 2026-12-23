#!/usr/bin/env python3
"""Synthetic owner-local tests. --long includes actual 30- and 120-minute files."""
import argparse, json, subprocess, sys, tempfile
from pathlib import Path

TOOL=Path(__file__).resolve().parents[1]/"public"/"creator-lab"/"longform-tools"/"stitch-feature.py"

def run(args,expected=0):
    r=subprocess.run(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,text=True)
    assert r.returncode==expected,(r.returncode,r.stdout)
    return r.stdout

def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument("--long",action="store_true");a=parser.parse_args()
    with tempfile.TemporaryDirectory(prefix="lityfied-stitch-qa-") as td:
        root=Path(td);src=root/"input";src.mkdir(mode=0o700)
        run(["ffmpeg","-v","error","-f","lavfi","-i","color=c=navy:size=160x90:rate=24:duration=6","-f","lavfi","-i","sine=frequency=440:sample_rate=48000:duration=6","-c:v","libx264","-threads","1","-c:a","aac","-shortest",str(src/"alpha.mp4")])
        run(["ffmpeg","-v","error","-f","lavfi","-i","color=c=darkred:size=96x128:rate=25:duration=6","-c:v","libvpx","-threads","1","-an",str(src/"beta.webm")])
        (src/"corrupt.mp4").write_bytes(b"not video");(src/"link.mp4").symlink_to(src/"alpha.mp4")
        base={"schema":"lityfied-longform/v1","width":160,"height":90,"fps":24}
        def spec(stem,acts):
            p=root/(stem+".json");p.write_text(json.dumps({**base,"acts":acts}));return p
        def invoke(manifest,out,extra=(),expected=0):
            return run([sys.executable,str(TOOL),str(manifest),"--input-root",str(src),"--output",str(out),*extra],expected)
        for i,bad in enumerate(["../secret.mp4","https://example.invalid/video.mp4","pipe:0","link.mp4","corrupt.mp4"]):
            f=spec("bad-"+str(i),[{"id":"invalid","clips":[{"file":bad}]}]);out=root/("bad-output-"+str(i))
            invoke(f,out,expected=2);assert not out.exists()
        for i,expected in enumerate([5,6.01,-1]):
            f=spec("bad-timing-"+str(i),[{"id":"one","clips":[{"file":"alpha.mp4","expected_seconds":expected}]}]);out=root/("bad-timing-out-"+str(i))
            invoke(f,out,expected=2);assert not out.exists()
        bad_total=spec("bad-total",[{"id":"one","clips":[{"file":"alpha.mp4","expected_seconds":6}]}])
        data=json.loads(bad_total.read_text());data["expected_total_seconds"]=7;bad_total.write_text(json.dumps(data))
        invoke(bad_total,root/"bad-total-output",expected=2);assert not (root/"bad-total-output").exists()
        small=spec("small",[{"id":"one","clips":[{"file":"alpha.mp4","expected_seconds":6},{"file":"beta.webm","expected_seconds":6}]}])
        data=json.loads(small.read_text());data["expected_total_seconds"]=12;small.write_text(json.dumps(data))
        out=root/"public"/"review";invoke(small,out,expected=2);assert not out.exists()
        out=root/"resume";out.mkdir(mode=0o700);sentinel=out/"feature-review.mp4";sentinel.write_bytes(b"synthetic sentinel")
        invoke(small,out,["--act-masters"],2);assert sentinel.read_bytes()==b"synthetic sentinel";sentinel.unlink()
        resumed=invoke(small,out,["--act-masters"]);assert "REUSE clip" in resumed and "REUSE act-one-review.mp4" in resumed
        receipt=json.loads((out/"feature-receipt.json").read_text());assert receipt["seconds"]==12 and receipt["decoded"]
        assert "REUSE feature-review.mp4" in invoke(small,out,["--act-masters"])
        print("Mixed inputs, invalid paths/media, planned duration mismatch, public guard, verified partial resume and no overwrite PASS",flush=True)
        if a.long:
            for minutes,acts in ((30,5),(120,10)):
                n=minutes*60//6//acts
                p=spec(str(minutes),[{"id":f"act-{i+1}","clips":[{"file":"alpha.mp4" if j%2==0 else "beta.webm"} for j in range(n)]} for i in range(acts)])
                out=root/(str(minutes)+"-out");print(invoke(p,out),flush=True)
                receipt=json.loads((out/"feature-receipt.json").read_text());assert receipt["seconds"]==60*minutes and receipt["frames"]==60*minutes*24 and receipt["decoded"]
                assert "REUSE feature-review.mp4" in invoke(p,out)
                print(f"Synthetic {minutes}-minute test passed, {receipt['frames']} frames; not a real film.",flush=True)

if __name__=="__main__":main()

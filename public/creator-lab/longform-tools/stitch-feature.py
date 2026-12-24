#!/usr/bin/env python3
"""Owner-local, resumable exact-order film assembly; no network or publishing."""
import argparse, hashlib, json, math, os, re, shutil, stat, subprocess, sys, tempfile
from fractions import Fraction
from pathlib import Path, PurePosixPath

SCHEMA = "lityfied-longform/v1"
VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".m4v"}
MAX_SECONDS = 14400
MAX_CLIPS = 6000
MAX_ACTS = 100
MAX_SOURCE_SECONDS = 1800

def require(ok, message):
    if not ok:
        raise ValueError(message)

def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()

def digest(obj):
    return hashlib.sha256(canonical(obj)).hexdigest()

def sha(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()

def json_file(path):
    require(path.is_file() and not path.is_symlink(), f"Missing or unsafe receipt: {path.name}")
    require(path.stat().st_size <= 16 * 1024 * 1024, f"Receipt too large: {path.name}")
    return json.loads(path.read_text(encoding="utf-8"))

def atom_json(path, obj):
    # Receipt updates intentionally replace only this tool's state, never media.
    require(not path.is_symlink(), f"Unsafe receipt symlink: {path.name}")
    fd, temp = tempfile.mkstemp(prefix=".receipt-", dir=path.parent)
    try:
        with os.fdopen(fd, "wb") as f:
            f.write(canonical(obj) + b"\n")
            f.flush(); os.fsync(f.fileno())
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)

def private_directory(path):
    path = path.absolute()
    require(path.resolve() == path, "Output path must not contain symlinks or parent traversals.")
    require(not any(part.lower() in {"public", ".git", "static", "node_modules"} for part in path.parts), "Output must be outside public/static/Git directories.")
    # Disallow making a private derivative inside a Git worktree, even if ignored.
    require(not any((ancestor / ".git" / "HEAD").is_file() or (ancestor / ".git").is_file() for ancestor in (path, *path.parents)), "Choose a private output outside any Git worktree.")
    path.mkdir(parents=True, mode=0o700, exist_ok=True)
    require(path.is_dir() and not path.is_symlink(), "Unsafe output directory.")
    require(not (stat.S_IMODE(path.stat().st_mode) & 0o077), "Output directory must be owner-only (chmod 700).")
    return path

def source_file(root, name):
    require(isinstance(name, str) and 0 < len(name) <= 300 and not re.search(r"[\x00-\x1f\\:]", name), "Invalid source path.")
    p = PurePosixPath(name)
    require(not p.is_absolute() and ".." not in p.parts and p.suffix.lower() in VIDEO_EXT, "Source must be an allowed video file relative to the private input root.")
    file = root.joinpath(*p.parts)
    require(file.resolve() == file and file.is_file() and not file.is_symlink(), "Source missing or contains a symlink.")
    require(file.is_relative_to(root), "Source escapes input root.")
    return file

def execute(args, capture=False, cwd=None):
    # Fixed argv only; no shell, no user-supplied filters or FFmpeg options.
    result = subprocess.run(args, cwd=cwd, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE if capture else subprocess.DEVNULL, stderr=subprocess.PIPE, text=True)
    if result.returncode:
        raise ValueError(f"{Path(args[0]).name} failed (exit {result.returncode}): {result.stderr[-1800:]}")
    return result.stdout

def probe(path):
    raw = execute(["ffprobe","-v","error","-protocol_whitelist","file,pipe","-show_streams","-show_format","-of","json",str(path)],capture=True)
    return json.loads(raw)

def stream(info, kind):
    return next((s for s in info.get("streams",[]) if s.get("codec_type")==kind and not s.get("disposition",{}).get("attached_pic")),None)

def rational_duration(value):
    try:
        n = Fraction(str(value))
        return n if n > 0 else None
    except (ValueError, ZeroDivisionError, OverflowError):
        return None

def inspect_source(file,fps):
    require(file.stat().st_size > 0, "Empty source video.")
    info=probe(file)
    v=stream(info,"video")
    require(v and v.get("width",0)>0 and v.get("height",0)>0, "Source has no usable video track.")
    require(v.get("color_transfer") not in {"smpte2084","arib-std-b67"}, "HDR input requires a separately reviewed SDR conversion.")
    d=rational_duration(v.get("duration")) or rational_duration(info.get("format",{}).get("duration"))
    require(d is not None and d<=MAX_SOURCE_SECONDS, "Video duration missing or longer than 30 minutes; split into smaller source clips.")
    frames=int(d*fps)
    require(frames>=1, "Source has fewer than one output frame.")
    return {"frames":frames,"video_index":v["index"],"audio_index":(stream(info,"audio") or {}).get("index"),
            "source_width":v["width"],"source_height":v["height"]}

def verify_media(path,profile,frames,final=False):
    info=probe(path);v=stream(info,"video");a=stream(info,"audio")
    require(len(info.get("streams",[]))==2 and v and a, "Expected exactly one video and one audio track.")
    fps=profile["fps"];seconds=Fraction(frames,fps)
    require(v["codec_name"]=="h264" and v.get("pix_fmt")=="yuv420p" and v["width"]==profile["width"] and v["height"]==profile["height"], "Unexpected video codec or dimensions.")
    require(Fraction(v.get("avg_frame_rate","0"))==fps, f"Unexpected video cadence: {v.get('avg_frame_rate')}")
    require(int(v.get("nb_frames") or 0)==frames, f"Video frame count differs: expected {frames}, got {v.get('nb_frames')}.")
    require(a["codec_name"]==("aac" if final else "pcm_s16le") and a.get("sample_rate")=="48000" and a.get("channels")==2, "Unexpected audio encoding.")
    for s in (v,a):
        d=rational_duration(s.get("duration"))
        require(d is not None and abs(d-seconds)<=Fraction(1,20)+Fraction(1,fps), "Audio or video duration mismatch.")
    d=rational_duration(info.get("format",{}).get("duration"))
    require(d is not None and abs(d-seconds)<=Fraction(1,20)+Fraction(1,fps), "Container duration mismatch.")
    return {"frames":frames,"seconds":float(seconds),"codec":"h264/aac" if final else "h264/pcm_s16le","width":v["width"],"height":v["height"],"fps":fps}

def verify_decode(path):
    execute(["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-threads","2","-protocol_whitelist","file,pipe","-i",str(path),"-map","0:v:0","-map","0:a:0","-f","null","-"])

def commit_read_only(temp,dest):
    # hard link is atomic and fails if the destination already exists.
    require(not dest.exists() and not dest.is_symlink(), f"Refusing to overwrite {dest.name}.")
    os.link(temp,dest)
    os.unlink(temp)
    dest.chmod(0o600)

def temp_media(parent,ext):
    fd,name=tempfile.mkstemp(prefix=".render-",suffix=ext,dir=parent)
    os.close(fd); os.unlink(name)
    return Path(name)

def verified_reuse(media,receipt,expected,profile,frames,final=False):
    if not media.exists() and not receipt.exists():
        return False
    require(media.is_file() and receipt.is_file() and not media.is_symlink() and not receipt.is_symlink(), "Incomplete or unsafe prior media receipt; preserve it and choose a new private output directory.")
    saved=json_file(receipt)
    require(saved.get("identity")==expected and saved.get("sha256")==sha(media), f"Prior media or receipt changed: {media.name}; refusing overwrite.")
    verify_media(media,profile,frames,final)
    return True

def normalize(file, cached, metadata, profile, key, threads):
    frames=metadata["frames"];fps=profile["fps"];w=profile["width"];h=profile["height"];samples=frames*(48000//fps)
    dest=cached/(key+".mov"); receipt=cached/(key+".json")
    if verified_reuse(dest,receipt,key,profile,frames):
        print("REUSE clip "+key[:12],flush=True);return dest
    temp=temp_media(cached,".mov")
    args=["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-n","-filter_threads","1","-filter_complex_threads","1","-protocol_whitelist","file,pipe","-i",str(file)]
    if metadata["audio_index"] is None:
        args += ["-f","lavfi","-i","anullsrc=r=48000:cl=stereo"]
    amap="1:a:0" if metadata["audio_index"] is None else "0:"+str(metadata["audio_index"])
    args += ["-map","0:"+str(metadata["video_index"]),"-map",amap,
        "-vf",f"fps={fps}:start_time=0,scale={w}:{h}:force_original_aspect_ratio=decrease:force_divisible_by=2:out_color_matrix=bt709:out_range=tv,pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1,tpad=stop_mode=clone:stop=1,trim=end_frame={frames},setpts=PTS-STARTPTS,format=yuv420p",
        "-af",f"aresample=48000:first_pts=0,aformat=channel_layouts=stereo,apad,atrim=end_sample={samples},asetpts=N/SR/TB",
        "-c:v","libx264","-threads:v",str(threads),"-preset","veryfast","-crf","21","-g",str(fps*2),"-keyint_min",str(fps*2),"-sc_threshold","0","-bf","0",
        "-r",str(fps),"-fps_mode","cfr","-pix_fmt","yuv420p","-profile:v","high","-video_track_timescale","90000","-color_range","tv","-colorspace","bt709","-color_primaries","bt709","-color_trc","bt709","-c:a","pcm_s16le","-ar","48000","-ac","2","-map_metadata","-1","-map_chapters","-1",str(temp)]
    try:
        execute(args)
        result=verify_media(temp,profile,frames);verify_decode(temp)
        info={"identity":key,"sha256":sha(temp),**result,"decoded":True}
        commit_read_only(temp,dest);atom_json(receipt,info)
        print("NORMALIZED clip "+key[:12],flush=True);return dest
    finally:
        temp.unlink(missing_ok=True)

def concat_master(cached, clips, dest, receipt, identity, profile, frames, threads):
    if verified_reuse(dest,receipt,identity,profile,frames,True):
        print("REUSE "+dest.name,flush=True);return
    fd,listname=tempfile.mkstemp(prefix=".cuts-",suffix=".ffconcat",dir=cached);listing=Path(listname)
    temp=temp_media(dest.parent,".mp4")
    try:
        with os.fdopen(fd,"w",encoding="ascii") as f:
            f.write("ffconcat version 1.0\n")
            for c in clips:
                # File names are internal SHA256 strings, not user-provided paths.
                f.write(f"file {c['key']}.mov\nduration {c['frames']/profile['fps']:.9f}\n")
        seconds=frames/profile["fps"]
        # Video is copied once; exact per-clip PCM is stitched and encoded to AAC
        # once to avoid accumulating encoder priming at each cut.
        execute(["ffmpeg","-hide_banner","-nostdin","-v","error","-xerror","-n","-protocol_whitelist","file,pipe","-f","concat","-safe","1","-i",str(listing),"-map","0:v:0","-map","0:a:0","-c:v","copy","-c:a","aac","-b:a","128k","-ar","48000","-ac","2","-af","aresample=48000:async=1:first_pts=0","-t",f"{seconds:.9f}","-map_metadata","-1","-map_chapters","-1","-movflags","+faststart",str(temp)])
        result=verify_media(temp,profile,frames,True);verify_decode(temp)
        info={"identity":identity,"sha256":sha(temp),**result,"decoded":True,"review_only":True}
        commit_read_only(temp,dest);atom_json(receipt,info)
        print(f"VERIFIED {dest.name} {seconds:.3f}s / {frames} frames",flush=True)
    finally:
        temp.unlink(missing_ok=True);listing.unlink(missing_ok=True)

def expected_frames(value,fps,label):
    require(type(value) in (int,float) and math.isfinite(value) and value>0, f"{label} must be a positive finite JSON number.")
    units=Fraction(str(value))*fps
    require(units.denominator==1,f"{label} must align to a complete frame at {fps} fps; use a whole-frame duration.")
    return int(units)

def frame_count(value,label):
    require(type(value) is int and value>0 and value<=MAX_SECONDS*30, f"{label} must be a positive integer frame count.")
    return value

def planned_frames(obj,frame_key,seconds_key,fps,label):
    exact=frame_count(obj[frame_key],label+" frames") if frame_key in obj else None
    sec=expected_frames(obj[seconds_key],fps,label+" seconds") if seconds_key in obj else None
    require(exact is None or sec is None or exact==sec, f"{label}: planned frame and second counts disagree.")
    return exact if exact is not None else sec

def plan_manifest(manifest,root,tool_id):
    require(isinstance(manifest,dict) and manifest.get("schema")==SCHEMA,"Unsupported longform manifest schema.")
    width=manifest.get("width");height=manifest.get("height");fps=manifest.get("fps")
    require(type(width) is int and type(height) is int and 64<=width<=1920 and 64<=height<=1920 and width*height<=1920*1080 and width%2==height%2==0,"Profile needs even width/height (64–1920, <=1080p pixel count).")
    require(type(fps) is int and fps in (24,25,30),"Choose 24, 25 or 30 CFR.")
    profile={"width":width,"height":height,"fps":fps,"tool":tool_id}
    acts=manifest.get("acts");require(isinstance(acts,list) and 1<=len(acts)<=MAX_ACTS,"Specify 1–100 ordered acts.")
    identifiers=set();source_cache={};plan=[];total=0;count=0
    for act in acts:
        require(isinstance(act,dict),"Act must be an object.")
        aid=act.get("id");require(isinstance(aid,str) and re.fullmatch(r"[a-z0-9][a-z0-9-]{0,39}",aid) and aid not in identifiers,"Act IDs must be unique lowercase safe slugs.")
        identifiers.add(aid);clips=act.get("clips");require(isinstance(clips,list) and clips,"Acts must have at least one clip.")
        expanded=[]
        for row in clips:
            require(isinstance(row,dict) and "file" in row and set(row)<= {"file","expected_seconds","expected_frames"},"Each clip needs a relative 'file' and optional 'expected_frames' and/or 'expected_seconds'. List repeated clips explicitly.")
            name=row["file"];file=source_file(root,name)
            if file not in source_cache:
                metadata=inspect_source(file,fps);source_hash=sha(file)
                key=digest({"source_sha256":source_hash,"profile":profile})
                source_cache[file]={"key":key,"source_sha256":source_hash,"file":name,**metadata}
            item=source_cache[file];entry={**item,"file":name}
            planned=planned_frames(row,"expected_frames","expected_seconds",fps,"Clip duration")
            if planned is not None:
                require(planned==item["frames"],f"Act {aid} clip {count+1}: planned {planned} frames but probed {item['frames']} normalized frames.")
                entry["expected_frames"]=planned
            expanded.append(entry);total+=item["frames"];count+=1
            require(count<=MAX_CLIPS and total<=MAX_SECONDS*fps,"Assembly exceeds 6000 clips or four hours.")
        plan.append({"id":aid,"clips":expanded,"frames":sum(c["frames"] for c in expanded)})
    planned_total=planned_frames(manifest,"expected_total_frames","expected_total_seconds",fps,"Total duration")
    if planned_total is not None:
        require(planned_total==total,f"Planned total {planned_total} frames but probed {total} normalized frames.")
    return profile,plan,total,planned_total

def main(argv=None):
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("manifest",type=Path);parser.add_argument("--input-root",required=True,type=Path);parser.add_argument("--output",type=Path);parser.add_argument("--preflight",action="store_true",help="Probe and hash every planned input; report exact readiness without creating output or rendering.")
    parser.add_argument("--threads",type=int,default=2);parser.add_argument("--act-masters",action="store_true",help="Also create independently verified review MP4 per act.")
    args=parser.parse_args(argv);require(1<=args.threads<=4,"Choose 1–4 encoder threads.")
    os.umask(0o077)
    for command in ("ffmpeg","ffprobe"):
        require(shutil.which(command),f"{command} required.")
    root=args.input_root.absolute();require(root.resolve()==root and root.is_dir(),"Choose a real private input root without symlinks.")
    require(args.preflight or args.output is not None,"--output is required unless --preflight is selected.")
    out=args.output.absolute() if args.output else None
    if out is not None:
        require(not root.is_relative_to(out) and not out.is_relative_to(root),"Input and output must be separate non-overlapping directories.")
    # Manifest is owner-local; never allow its content to name arbitrary absolute outputs.
    manifest=json_file(args.manifest.absolute());tool_id=digest({"script":sha(Path(__file__)),"ffmpeg":execute(["ffmpeg","-version"],capture=True).splitlines()[0]})
    profile,acts,total,planned_total=plan_manifest(manifest,root,tool_id)
    identity=digest({"profile":profile,"acts":acts,"act_masters":args.act_masters,"expected_total_frames":planned_total})
    print(f"PLAN {len(acts)} acts, {sum(len(a['clips']) for a in acts)} clips, {total/profile['fps']:.3f}s. Private review only; no upload.",flush=True)
    if args.preflight:
        # Cache deduplicates clips by content. This is a PCM-only lower bound, not a
        # disk estimate for the encoded video or final deliverables.
        unique={c["key"]:c for act in acts for c in act["clips"]}
        pcm_bytes=sum(c["frames"]*(48000//profile["fps"])*4 for c in unique.values())
        no_audio=sum(1 for a in acts for c in a["clips"] if c["audio_index"] is None)
        print(f"PREFLIGHT: {len(unique)} unique inputs, {no_audio} shot references without source audio, minimum normalized PCM bytes {pcm_bytes}. Encoded video and final masters require extra disk; source decode and artistic quality are not verified by this probe.")
        for act in acts:
            print(f"READY INPUTS {act['id']}: {len(act['clips'])} clips / {act['frames']} frames")
        print("No output created. Run without --preflight to normalize, decode and assemble.")
        return 0
    out=private_directory(out);lock=out/".assembly.lock"
    fd=os.open(lock,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    try:
        with os.fdopen(fd,"w") as lockfile:lockfile.write(str(os.getpid())+"\n")
        statefile=out/"manifest-verified.json"
        if statefile.exists():
            state=json_file(statefile);require(state.get("identity")==identity,"Plan/source/profile changed; choose a new output directory. Previous masters preserved.")
        else:
            state={"identity":identity,"profile":profile,"acts":acts,"completed_acts":[],"expected_total_frames":planned_total,"review_only":True}
            atom_json(statefile,state)
        cached=out/"normalized";cached.mkdir(mode=0o700,exist_ok=True)
        require(cached.is_dir() and not cached.is_symlink(),"Unsafe cache path.")
        ready=set()
        for act in acts:
            for clip in act["clips"]:
                if clip["key"] in ready:continue
                file=source_file(root,clip["file"]);require(sha(file)==clip["source_sha256"],"Source changed during assembly.")
                normalize(file,cached,clip,profile,clip["key"],args.threads);ready.add(clip["key"])
                require(sha(file)==clip["source_sha256"],"Source changed during normalization; preserve outputs for review and use a new private directory.")
            if args.act_masters:
                act_id=digest({"assembly":identity,"act":act["id"]})
                concat_master(cached,act["clips"],out/("act-"+act["id"]+"-review.mp4"),out/("act-"+act["id"]+"-receipt.json"),act_id,profile,act["frames"],args.threads)
            if act["id"] not in state["completed_acts"]:
                state["completed_acts"].append(act["id"]);atom_json(statefile,state)
            print(f"ACT {act['id']} ready: {act['frames']/profile['fps']:.3f}s",flush=True)
        ordered=[c for act in acts for c in act["clips"]]
        concat_master(cached,ordered,out/"feature-review.mp4",out/"feature-receipt.json",identity,profile,total,args.threads)
        print("COMPLETE private review master: "+str(out/"feature-review.mp4"),flush=True)
    finally:
        lock.unlink(missing_ok=True)
    return 0

if __name__=="__main__":
    try:
        raise SystemExit(main())
    except (ValueError,OSError,KeyError,TypeError,subprocess.SubprocessError) as e:
        print("Assembly stopped safely: "+str(e),file=sys.stderr);raise SystemExit(2)


#!/usr/bin/env python3
"""Private, offline shot intake and audit queue. No provider calls or generation."""
import argparse, hashlib, json, os, re, sqlite3, stat, subprocess, tempfile, shutil
from pathlib import Path
from fractions import Fraction

MAX_SHOTS=6000
MAX_FRAMES=120*60*24
MAX_CLIP_BYTES=256*1024*1024
ID=re.compile(r'[A-Za-z0-9_-]{1,96}')
def need(ok,msg):
    if not ok: raise ValueError(msg)
def private(path):
    path=path.absolute()
    need(path.resolve()==path and not set(x.lower() for x in path.parts)&{'public','static','.git','node_modules'},'private non-symlink path required')
    need(not any((p/'.git'/'HEAD').exists() or (p/'.git').is_file() for p in [path,*path.parents]),'keep project outside Git worktrees')
    return path
def digest(p):
    with p.open('rb') as f: return hashlib.file_digest(f,'sha256').hexdigest()
def canonical(v): return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=False)
def plan_read(p):
    p=private(p)
    need(p.is_file() and p.stat().st_size<=10*1024*1024,'invalid plan')
    d=json.loads(p.read_text())
    need(d.get('schema')=='lityfied-storyboard-v1' and d.get('fps')==24,'use existing production-pack plan.json, 24fps')
    shots=d.get('shots')
    need(isinstance(shots,list) and 1<=len(shots)<=MAX_SHOTS,'invalid shot count')
    last=0;ids=set()
    for s in shots:
        a,b,sid=s['start_frame'],s['end_frame'],s['id']
        need(isinstance(sid,str) and ID.fullmatch(sid) and sid not in ids,'invalid/duplicate shot ID')
        need(type(a)==type(b)==int and a==last and a<b<=MAX_FRAMES and (b-a)<=24*60,'non-contiguous/oversized shot: maximum 60 seconds')
        ids.add(sid);last=b
    need(d.get('duration_frames')==last,'plan duration mismatch')
    acts=d.get('acts') or [{'id':'act-001','shotIds':[s['id'] for s in shots]}]
    need(isinstance(acts,list) and 1<=len(acts)<=100,'invalid act count')
    need(all(isinstance(a.get('id'),str) and ID.fullmatch(a['id']) and a.get('shotIds') for a in acts),'invalid act')
    need(len(set(a['id'] for a in acts))==len(acts),'duplicate act')
    need([sid for a in acts for sid in a['shotIds']]==[s['id'] for s in shots],'act sequence mismatch')
    return d,acts
def queue_open(path):
    path=private(path)
    need(path.is_dir() and not stat.S_IMODE(path.stat().st_mode)&0o077,'queue directory must be owner-only chmod 700')
    clips=path/'clips';need(clips.is_dir() and clips.resolve()==clips and not stat.S_IMODE(clips.stat().st_mode)&0o077,'unsafe clips directory')
    db=path/'queue.sqlite3';need(db.is_file() and not db.is_symlink() and not stat.S_IMODE(db.stat().st_mode)&0o077,'private queue missing or unsafe')
    c=sqlite3.connect(db,timeout=10);c.row_factory=sqlite3.Row
    return path,c
def init(plan,path,width,height):
    p,acts=plan_read(plan);path=private(path)
    need(width>=160 and height>=90 and width<=3840 and height<=2160 and width%2==height%2==0,'invalid dimensions')
    path.mkdir(mode=0o700,parents=False,exist_ok=False);(path/'clips').mkdir(mode=0o700)
    db=path/'queue.sqlite3';c=sqlite3.connect(db);db.chmod(0o600)
    with c:
        c.execute('CREATE TABLE meta (plan_hash TEXT NOT NULL, width INT NOT NULL,height INT NOT NULL,total_frames INT NOT NULL)')
        c.execute('CREATE TABLE shots (id TEXT PRIMARY KEY, sequence INT UNIQUE, act TEXT NOT NULL, frames INT NOT NULL, status TEXT NOT NULL DEFAULT "PENDING", clip TEXT, sha256 TEXT UNIQUE, source TEXT, rights TEXT, reviewed INT NOT NULL DEFAULT 0)')
        c.execute('INSERT INTO meta VALUES (?,?,?,?)',(hashlib.sha256(canonical(p).encode()).hexdigest(),width,height,p['duration_frames']))
        amap={sid:a['id'] for a in acts for sid in a['shotIds']}
        c.executemany('INSERT INTO shots(id,sequence,act,frames) VALUES(?,?,?,?)',[(s['id'],i,amap[s['id']],s['end_frame']-s['start_frame']) for i,s in enumerate(p['shots'])])
    c.close()
def run(args, timeout=180):
    r=subprocess.run(args,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False)
    need(r.returncode==0,'media validation failed: '+r.stderr.decode('utf8','replace')[-500:])
    return r.stdout
def validate_clip(p,frames,width,height):
    need(p.suffix.lower() in {'.mp4','.mov','.webm','.mkv'} and 0<p.stat().st_size<=MAX_CLIP_BYTES,'unsupported/oversized clip')
    info=json.loads(run(['ffprobe','-v','error','-protocol_whitelist','file,pipe','-count_frames','-show_streams','-of','json',str(p)]))
    videos=[s for s in info.get('streams',[]) if s.get('codec_type')=='video' and not s.get('disposition',{}).get('attached_pic')]
    need(len(videos)==1,'exactly one video stream required')
    v=videos[0];need(v.get('width')==width and v.get('height')==height,'match native project dimensions; no upscale')
    need(Fraction(v.get('avg_frame_rate','0'))==24 and int(v.get('nb_read_frames') or 0)==frames,'clip must match exact planned frames at 24 fps')
    need(v.get('color_transfer') not in {'smpte2084','arib-std-b67'},'HDR must be converted in separately approved workflow')
    run(['ffmpeg','-nostdin','-v','error','-xerror','-threads','2','-protocol_whitelist','file,pipe','-i',str(p),'-map','0:v:0','-map','0:a:0?','-f','null','-'])
def import_clip(path,sid,source,provenance,rights,reviewed):
    need(reviewed,'actual human inspection of rights, visible watermark, audio, visual continuity required')
    need(isinstance(provenance,str) and 4<=len(provenance)<=500 and isinstance(rights,str) and 4<=len(rights)<=500,'state provenance and rights evidence (local reference, not secrets)')
    p=private(source);need(p.is_file(),'source missing')
    root,c=queue_open(path)
    temp=None
    try:
        c.execute('BEGIN IMMEDIATE')
        shot=c.execute('SELECT * FROM shots WHERE id=?',(sid,)).fetchone();meta=c.execute('SELECT * FROM meta').fetchone()
        need(shot is not None,'unknown shot')
        if shot['status']=='VERIFIED':
            need(shot['sha256']==digest(p) and shot['source']==provenance and shot['rights']==rights,'already verified; no overwrite')
            need(digest(root/shot['clip'])==shot['sha256'],'verified clip changed')
            c.rollback();return 'REUSED'
        # Copy once, validate exact private bytes, atomically hard-link to final.
        fd,tempname=tempfile.mkstemp(prefix='.intake-',suffix=p.suffix.lower(),dir=root/'clips');os.close(fd);temp=Path(tempname)
        need(0<p.stat().st_size<=MAX_CLIP_BYTES,'source size limit')
        shutil.copyfile(p,temp)
        validate_clip(temp,shot['frames'],meta['width'],meta['height']);h=digest(temp)
        need(c.execute('SELECT id FROM shots WHERE sha256=?',(h,)).fetchone() is None,'identical clip already used; unique shot material required')
        name='clips/'+sid+p.suffix.lower();dest=root/name
        # Recovery after exact file completed but DB transaction interrupted; never overwrite.
        if dest.exists():
            need(not dest.is_symlink() and digest(dest)==h,'prior file differs; preserve/inspect it')
        else: os.link(temp,dest)
        c.execute('UPDATE shots SET status="VERIFIED",clip=?,sha256=?,source=?,rights=?,reviewed=1 WHERE id=?',(name,h,provenance,rights,sid));c.commit();return 'VERIFIED'
    finally:
        if temp: temp.unlink(missing_ok=True)
        c.close()
def report(path):
    root,c=queue_open(path)
    try:
        meta=c.execute('SELECT * FROM meta').fetchone()
        total=c.execute('SELECT COUNT(*) FROM shots').fetchone()[0]
        count,frames=c.execute('SELECT COUNT(*),COALESCE(SUM(frames),0) FROM shots WHERE status="VERIFIED"').fetchone()
        return {'total_shots':total,'verified_shots':count,'pending_shots':total-count,'planned_seconds':meta['total_frames']/24,'verified_seconds':frames/24,'provider_jobs_submitted':0,'hosted_generation_enabled':False,'queue_usd_additional_spend':0}
    finally:c.close()
def next_shots(path,limit):
    root,c=queue_open(path)
    try:return [dict(r) for r in c.execute('SELECT id,act,frames FROM shots WHERE status="PENDING" ORDER BY sequence LIMIT ?',(max(1,min(100,limit)),))]
    finally:c.close()
def assembly(path):
    root,c=queue_open(path)
    try:
        c.execute('BEGIN IMMEDIATE');m=c.execute('SELECT * FROM meta').fetchone();rows=c.execute('SELECT * FROM shots ORDER BY sequence').fetchall()
        need(all(r['status']=='VERIFIED' and r['reviewed'] for r in rows),'assembly blocked: not all shots verified')
        acts=[]
        for row in rows:
            clip=private(root/row['clip']);need(clip.is_file() and digest(clip)==row['sha256'],'clip changed since review; assembly blocked')
            if not acts or acts[-1]['id']!=row['act']:acts.append({'id':row['act'],'clips':[]})
            item={'file':row['clip']}
            if row['frames']%24==0:item['expected_seconds']=row['frames']//24
            acts[-1]['clips'].append(item)
        d={'schema':'lityfied-longform/v1','fps':24,'width':m['width'],'height':m['height'],'acts':acts}
        if m['total_frames']%24==0:d['expected_total_seconds']=m['total_frames']//24
        dest=root/'assembly.json';data=canonical(d)+'\n'
        if dest.exists():need(not dest.is_symlink() and dest.read_text()==data,'existing assembly differs; no overwrite')
        else:
            fd,temp=tempfile.mkstemp(prefix='.assembly-',dir=root)
            try:
                with os.fdopen(fd,'w') as f:f.write(data);f.flush();os.fsync(f.fileno())
                os.link(temp,dest)
            finally:Path(temp).unlink(missing_ok=True)
        return dest
    finally:c.close()
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__);sub=parser.add_subparsers(dest='command',required=True)
    p=sub.add_parser('init');p.add_argument('plan',type=Path);p.add_argument('queue',type=Path);p.add_argument('--width',type=int,default=1280);p.add_argument('--height',type=int,default=720)
    p=sub.add_parser('import');p.add_argument('queue',type=Path);p.add_argument('shot');p.add_argument('clip',type=Path);p.add_argument('--provenance',required=True);p.add_argument('--rights-evidence',required=True);p.add_argument('--human-reviewed',action='store_true')
    for name in ('status','next','assembly'):
        p=sub.add_parser(name);p.add_argument('queue',type=Path)
        if name=='next':p.add_argument('--limit',type=int,default=10)
    args=parser.parse_args();os.umask(0o077)
    try:
        if args.command=='init':init(args.plan,args.queue,args.width,args.height);print('INITIALIZED: no footage generated')
        elif args.command=='import':print(import_clip(args.queue,args.shot,args.clip,args.provenance,args.rights_evidence,args.human_reviewed))
        elif args.command=='status':print(json.dumps(report(args.queue),indent=2))
        elif args.command=='next':print(json.dumps(next_shots(args.queue,args.limit),indent=2))
        else:print(assembly(args.queue))
    except (ValueError,OSError,KeyError,TypeError,ArithmeticError,sqlite3.Error,subprocess.TimeoutExpired) as e:parser.exit(2,'BLOCKED: '+str(e)+'\n')

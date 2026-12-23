import json, tempfile, subprocess, pathlib, os, sys
root=pathlib.Path(__file__).resolve().parents[1]
tool=root/'public/creator-lab/longform-tools/shot-queue.py'
stitch=os.environ.get('STITCHER',str(root/'public/creator-lab/longform-tools/stitch-feature.py'))
def run(argv,success=True):
 r=subprocess.run([str(x) for x in argv],text=True,capture_output=True)
 assert (r.returncode==0)==success,(argv,r.stdout,r.stderr)
 return r.stdout
def cmd(*args,success=True):return run([sys.executable,tool,*args],success)
def plan(path,n,frames):
 d={'schema':'lityfied-storyboard-v1','fps':24,'duration_frames':n*frames,'shots':[{'id':f'shot-{i+1:04d}','start_frame':i*frames,'end_frame':(i+1)*frames} for i in range(n)]}
 d['acts']=[{'id':f'act-{i//120+1:03d}','shotIds':[s['id'] for s in d['shots'][i:i+120]]} for i in range(0,n,120)]
 path.write_text(json.dumps(d))
with tempfile.TemporaryDirectory(prefix='film-queue-') as tmp:
 t=pathlib.Path(tmp);small=t/'fixture.json';plan(small,2,48);q=t/'queue'
 cmd('init',small,q,'--width','160','--height','90')
 cmd('assembly',q,success=False)
 for i,color in enumerate(['blue','red']):
  clip=t/f'clip-{i}.mp4'
  run(['ffmpeg','-hide_banner','-loglevel','error','-f','lavfi','-i',f'color={color}:s=160x90:r=24:d=2','-c:v','libx264','-threads','1','-pix_fmt','yuv420p',clip])
  args=['import',q,f'shot-{i+1:04d}',clip,'--provenance','Synthetic test pattern','--rights-evidence','Synthetic QA only']
  cmd(*args,success=False)
  assert 'VERIFIED' in cmd(*args,'--human-reviewed')
  assert 'REUSED' in cmd(*args,'--human-reviewed')
  if i==0:
   cmd('import',q,'shot-0002',clip,'--provenance','Synthetic test pattern','--rights-evidence','Synthetic QA only','--human-reviewed',success=False)
   cmd('assembly',q,success=False)
 assert json.loads(cmd('status',q))['verified_seconds']==4
 assert json.loads(cmd('next',q))==[]
 assembly=pathlib.Path(cmd('assembly',q).strip());assert json.loads(assembly.read_text())['expected_total_seconds']==4
 out=t/'out'
 print(run([sys.executable,stitch,assembly,'--input-root',q,'--output',out,'--threads','1']))
 assert (out/'feature-review.mp4').exists()
 assert json.loads((out/'feature-receipt.json').read_text())['decoded']
 # Tampered content fails assembly.
 with (q/'clips/shot-0001.mp4').open('ab') as f:f.write(b'modified')
 cmd('assembly',q,success=False)
 # Seven thousand two hundred seconds of scheduling, no generated footage.
 long=t/'feature.json';plan(long,1440,120);lq=t/'longqueue';cmd('init',long,lq)
 status=json.loads(cmd('status',lq));assert status['planned_seconds']==7200 and status['pending_shots']==1440 and status['verified_shots']==0
 assert len(json.loads(cmd('next',lq,'--limit','1000')))==100
 cmd('assembly',lq,success=False)
 print('PASS: 2 synthetic clips actual decode and verified assembly, receipt reuse, duplicate/no-review/tamper rejection; 120-minute 1440-shot durable planning queue, bounded next batch, 0 generated footage/provider jobs.')

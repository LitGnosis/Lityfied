#!/usr/bin/env python3
"""Validate a Lityfied motion manifest or explicitly launch an installed local Wan2.2.
No API, model download, installation, credentials, shell execution or publication.
Read the official license and run the third-party engine offline, in an environment
you already control. This launcher does not prove output rights, absence of a
watermark, output dimensions, quality, or hardware suitability.
"""
import argparse, hashlib, json, os, re, subprocess, sys
from pathlib import Path
MODEL='Wan-AI/Wan2.2-TI2V-5B'
MAX_IMAGE=8*1024*1024
ID=re.compile(r'shot-0[1-6]')
TYPES={'image/png':'png','image/jpeg':'jpg','image/webp':'webp'}
SIZES={'16:9':'1280*704','9:16':'704*1280'}
def need(ok,msg):
    if not ok:raise ValueError(msg)
def exact(row,keys):
    return isinstance(row,dict) and set(row)==set(keys)
def safe(text,max_len):
    return isinstance(text,str) and bool(text.strip()) and len(text)<=max_len and not re.search(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]',text)
def private(p):
    p=p.absolute()
    need(p.resolve()==p and not set(x.lower() for x in p.parts)&{'public','static','.git','node_modules'},'private non-symlink path required')
    need(not any((a/'.git'/'HEAD').exists() or (a/'.git').is_file() for a in (p,*p.parents)),'keep manifest, model setup and outputs outside website/Git worktrees (official Wan source may be a separate checkout)')
    return p
def local_dir(p):
    p=p.absolute();need(p.resolve()==p and p.is_dir(),'explicit local directory required');return p
def manifest_read(path):
    path=private(path)
    need(path.is_file() and 0<path.stat().st_size<=65536,'invalid/oversized manifest')
    m=json.loads(path.read_text(encoding='utf-8'))
    need(exact(m,['schema','title','model','task','size','aspect','fps','frames','plannedSeconds','reference','rightsConfirmed','hostedGeneration','shots']),'unknown/missing manifest field')
    need(m['schema']=='lityfied-wan-motion/v1' and m['model']==MODEL and m['task']=='ti2v-5B' and safe(m['title'],120),'invalid project or model')
    need(m['aspect'] in SIZES and m['size']==SIZES[m['aspect']] and m['fps']==24 and m['frames']==121 and isinstance(m['plannedSeconds'],(float,int)) and abs(m['plannedSeconds']-121/24)<1e-9,'invalid rendering dimensions or duration')
    need(m['rightsConfirmed'] is True and m['hostedGeneration'] is False,'local authorization required')
    ref=m['reference']
    if ref is not None:
        need(exact(ref,['name','mime','bytes','width','height','sha256']),'invalid reference fields')
        need(ref['mime'] in TYPES and ref['name']=='wan-reference.'+TYPES[ref['mime']],'invalid reference name/type')
        need(type(ref['bytes']) is int and 8<=ref['bytes']<=MAX_IMAGE and type(ref['width']) is int and type(ref['height']) is int and 0<ref['width']<=8192 and 0<ref['height']<=8192 and ref['width']*ref['height']<=8*1024*1024,'invalid reference metadata')
        need((ref['width']>ref['height'] if m['aspect']=='16:9' else ref['height']>ref['width']),'reference orientation mismatch')
        need(isinstance(ref['sha256'],str) and re.fullmatch('[0-9a-f]{64}',ref['sha256']),'invalid reference hash')
        p=private(path.parent/ref['name']);need(p.is_file() and p.stat().st_size==ref['bytes'],'download the matching reference alongside manifest')
        with p.open('rb') as f:need(hashlib.file_digest(f,'sha256').hexdigest()==ref['sha256'],'reference bytes changed; prepare again')
    else:p=None
    shots=m['shots'];need(isinstance(shots,list) and 1<=len(shots)<=6,'invalid shot count')
    for n,s in enumerate(shots,1):
        sid=f'shot-{n:02d}'
        need(exact(s,['id','prompt','seed','output']) and s['id']==sid and ID.fullmatch(sid) and s['output']==sid+'.mp4' and safe(s['prompt'],1600) and type(s['seed']) is int and 0<=s['seed']<=2147483647,'invalid shot data')
    return m,p
def argv_for(m,shot,wan,model,out,ref):
    args=[sys.executable,str(wan/'generate.py'),'--task','ti2v-5B','--size',m['size'],'--ckpt_dir',str(model),'--offload_model','True','--convert_model_dtype','--t5_cpu','--frame_num','121','--base_seed',str(shot['seed']),'--save_file',str(out/shot['output'])]
    if ref:args.extend(['--image',str(ref)])
    # Prompt remains one argv value; never concatenate a shell command.
    args.extend(['--prompt',shot['prompt']]);return args
def gpu_check(index):
    r=subprocess.run(['nvidia-smi','--query-gpu=index,memory.total,memory.free','--format=csv,noheader,nounits'],check=True,capture_output=True,text=True,timeout=10)
    for line in r.stdout.splitlines():
        values=[int(x.strip()) for x in line.split(',')]
        if len(values)==3 and values[0]==index:
            need(values[1]>=23000 and values[2]>=23000,'official 24 GB-class GPU and at least 23,000 MiB free required; no paid fallback')
            return
    raise ValueError('Selected local CUDA GPU unavailable')
def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('manifest',type=Path);parser.add_argument('--wan-dir',type=Path,required=True);parser.add_argument('--model-dir',type=Path,required=True);parser.add_argument('--output',type=Path,required=True);parser.add_argument('--gpu-index',type=int,default=0);parser.add_argument('--execute',action='store_true')
    a=parser.parse_args()
    try:
        m,ref=manifest_read(a.manifest);wan=local_dir(a.wan_dir);model=local_dir(a.model_dir);out=private(a.output)
        need((wan/'generate.py').is_file() and (wan/'generate.py').resolve()==wan/'generate.py','install and verify official Wan2.2 generate.py locally')
        need(any(p.is_file() for p in model.iterdir()),'download official model separately; no automatic installation')
        need(0<=a.gpu_index<=31,'invalid GPU index')
        need(not out.exists(),'choose a new private output folder; existing render sets are never overwritten')
        commands=[argv_for(m,s,wan,model,out,ref) for s in m['shots']]
        if not a.execute:
            print(json.dumps({'status':'VALIDATED_ONLY','hostedGeneration':False,'commands':commands,'planned_shots':len(commands),'generated_clips':0},ensure_ascii=False,indent=2));return
        gpu_check(a.gpu_index)
        out.mkdir(mode=0o700,parents=False,exist_ok=False)
        env=os.environ.copy();env['CUDA_VISIBLE_DEVICES']=str(a.gpu_index);env['HF_HUB_OFFLINE']='1';env['TRANSFORMERS_OFFLINE']='1';env['HF_HUB_DISABLE_TELEMETRY']='1'
        for command,shot in zip(commands,m['shots']):
            gpu_check(a.gpu_index);dest=out/shot['output'];need(not dest.exists(),'no overwrite')
            subprocess.run(command,cwd=wan,env=env,stdin=subprocess.DEVNULL,check=True,timeout=1800)
            need(dest.is_file() and dest.resolve()==dest and 0<dest.stat().st_size<=256*1024*1024,'expected local clip missing/unsafe; inspect output')
            print('RENDER FILE PRESENT — OWNER REVIEW REQUIRED:',dest.name,flush=True)
        print('Render files present. Review actual visuals, audio, rights and native technical quality before importing into Cut.')
    except (ValueError,OSError,KeyError,TypeError,subprocess.SubprocessError) as e:parser.exit(2,'BLOCKED: '+str(e)+'\n')
if __name__=='__main__':
    os.umask(0o077);main()

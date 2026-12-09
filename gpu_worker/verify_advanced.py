"""Paid smoke tests. Run from a trusted machine with RunPod and R2 credentials."""
import argparse
import sys
from pathlib import Path
from uuid import uuid4
from tempfile import TemporaryDirectory
import subprocess
import json
import os
sys.path.insert(0,str(Path(__file__).parent/'render_patch'))
import runpod_client as rp
sys.path.insert(0,str(Path(__file__).parent/'gpu_worker'))
from object_store import client


def run_job(kind,folder,**kwargs):
    task,rid=rp.submit(kind,**kwargs)
    print(f'{kind}: task={task} request={rid}',flush=True)
    result=rp.wait(task,kind,rid,timeout=1800)
    path=folder/Path(result['key']).name
    rp.download_verified(client(),os.environ['S3_BUCKET'],result['key'],path,result['sha256'],result['bytes'])
    info=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)],timeout=30))
    streams={s['codec_type'] for s in info['streams']}
    assert ('audio' in streams) and (kind!='lip_sync' or 'video' in streams)
    print(f'{kind}: {result["key"]} integrity and streams verified',flush=True)
    return result,path


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--allow-gpu-cost',action='store_true');parser.add_argument('--feature',choices=['music','lip_sync'],required=True);parser.add_argument('--portrait-key');parser.add_argument('--audio-key');parser.add_argument('--rights-confirmed',action='store_true');parser.add_argument('--output',type=Path,default=Path('advanced-test-output'));args=parser.parse_args()
    if not args.allow_gpu_cost:parser.error('Explicit --allow-gpu-cost required')
    args.output.mkdir(parents=True,exist_ok=True)
    if args.feature=='lip_sync' and not (args.portrait_key and args.audio_key and args.rights_confirmed):parser.error('Provide owned portrait/audio keys and --rights-confirmed')
    with TemporaryDirectory() as tmp:
        if args.feature=='music':
            result,path=run_job('music',Path(tmp),prompt='Warm cinematic soul, acoustic piano, steady drums, original sung melody',lyrics='[Verse]\nA new day rises over the town\nWe find our feet on solid ground\n[Chorus]\nKeep moving on, keep moving on',seconds=30,instrumental=False,seed=42)
        else:
            result,path=run_job('lip_sync',Path(tmp),input_key=args.portrait_key,audio_key=args.audio_key,rights_confirmed=True)
        target=args.output/(result['request_id']+'-'+path.name);target.write_bytes(path.read_bytes());print('Review generated media:',target)
        print('Manual quality gate: listen for actual singing / inspect lip movements and alignment. Stream checks do not prove semantic quality.')

if __name__=='__main__':main()

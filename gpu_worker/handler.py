"""RunPod queue worker. A single endpoint for SDXL, Wan and Kokoro.
Only authenticated server-side callers should have the RunPod API key.
"""
import gc
import json
import os
import re
import subprocess
import tempfile
from pathlib import Path
from uuid import UUID
import torch
from PIL import Image, ImageOps
from object_store import download, upload, valid_key
from advanced_media import validate_advanced, music_job, lip_sync_job

Image.MAX_IMAGE_PIXELS = 20_000_000
SDXL = 'stabilityai/stable-diffusion-xl-base-1.0'
WAN = 'Wan-AI/Wan2.1-I2V-14B-480P-Diffusers'
VOICES = {'af_sarah','af_heart','am_adam','am_michael','bf_emma','bm_george'}

def revision(name):
    value = os.environ[name]
    if not re.fullmatch(r'[0-9a-f]{40}', value): raise ValueError('Pin the model to a 40-character commit SHA')
    return value

def command(args, timeout=120):
    return subprocess.run(args, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=timeout).stdout

def probe(path):
    return json.loads(command(['ffprobe','-v','error','-show_streams','-show_format','-of','json',str(path)]))

def load_image(key, folder, size):
    path = folder/'input.jpg'; download(valid_key(key), path)
    with Image.open(path) as im:
        if im.width * im.height > Image.MAX_IMAGE_PIXELS: raise ValueError('Image pixel limit')
        im.load(); return ImageOps.fit(ImageOps.exif_transpose(im).convert('RGB'), size)

def image_job(p, folder):
    from diffusers import StableDiffusionXLPipeline, StableDiffusionXLImg2ImgPipeline
    mode = p['kind']; cls = StableDiffusionXLImg2ImgPipeline if mode=='image_edit' else StableDiffusionXLPipeline
    pipe = cls.from_pretrained(SDXL, revision=revision('SDXL_REVISION'), torch_dtype=torch.float16,
                              variant='fp16', use_safetensors=True, add_watermarker=False)
    pipe.to('cuda')
    args = dict(prompt=p['prompt'], num_inference_steps=25, guidance_scale=6.0,
                generator=torch.Generator(device='cuda').manual_seed(p['seed']))
    if mode=='image_edit': args.update(image=load_image(p['input_key'],folder,(1216,832)),strength=0.45)
    else: args.update(width=1216,height=832)
    result = pipe(**args).images[0]; out = folder/'image.jpg'; result.convert('RGB').save(out,quality=93)
    return out,'image/jpeg',{'width':result.width,'height':result.height,'model':SDXL}

def video_job(p, folder):
    from diffusers import AutoencoderKLWan, WanImageToVideoPipeline
    from diffusers.utils import export_to_video
    from transformers import CLIPVisionModel
    rev=revision('WAN_REVISION')
    image_encoder=CLIPVisionModel.from_pretrained(WAN,subfolder='image_encoder',revision=rev,torch_dtype=torch.float32)
    vae=AutoencoderKLWan.from_pretrained(WAN,subfolder='vae',revision=rev,torch_dtype=torch.float32)
    pipe=WanImageToVideoPipeline.from_pretrained(WAN,revision=rev,vae=vae,image_encoder=image_encoder,torch_dtype=torch.bfloat16)
    pipe.enable_model_cpu_offload()
    pipe.vae.enable_tiling()
    # 81 frames at 16 fps: exactly five seconds after trimming the final frame.
    image=load_image(p['input_key'],folder,(832,480))
    frames=pipe(image=image,prompt=p['prompt'],negative_prompt='static, blurred, distorted, low quality, subtitles',
        width=832,height=480,num_frames=81,num_inference_steps=30,guidance_scale=5.0,
        generator=torch.Generator(device='cuda').manual_seed(p['seed'])).frames[0]
    raw=folder/'raw.mp4'; out=folder/'video.mp4'; export_to_video(frames,str(raw),fps=16)
    command(['ffmpeg','-nostdin','-v','error','-y','-i',str(raw),'-t','5','-an','-c:v','libx264',
             '-pix_fmt','yuv420p','-movflags','+faststart',str(out)])
    data=probe(out)
    if not any(s['codec_type']=='video' for s in data['streams']) or abs(float(data['format']['duration'])-5)>0.1:
        raise ValueError('Video stream/duration verification failed')
    return out,'video/mp4',{'width':832,'height':480,'seconds':5,'native_audio':False,'model':WAN}

def speech_job(p, folder):
    from kokoro_onnx import Kokoro
    import soundfile as sf
    import numpy as np
    k=Kokoro('/opt/kokoro/kokoro-v1.0.onnx','/opt/kokoro/voices-v1.0.bin')
    voice=p.get('voice','af_sarah'); lang='en-gb' if voice.startswith('b') else 'en-us'
    samples,sr=k.create(p['text'],voice=voice,speed=1.0,lang=lang)
    if not 0 < len(samples) <= sr*360 or not np.isfinite(samples).all(): raise ValueError('Invalid speech output')
    wav=folder/'voice.wav'; out=folder/'voice.mp3'; sf.write(wav,samples,sr,subtype='PCM_16')
    command(['ffmpeg','-nostdin','-v','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','128k',str(out)])
    data=probe(out)
    if not any(s['codec_type']=='audio' for s in data['streams']): raise ValueError('Audio missing')
    return out,'audio/mpeg',{'seconds':float(data['format']['duration']),'model':'Kokoro-82M','voice':voice}

def validate(p):
    if not isinstance(p,dict): raise ValueError('Input object required')
    kind=p.get('kind'); request_id=str(UUID(p['request_id']))
    if kind in ('music','lip_sync'):
        return dict(validate_advanced(p),request_id=request_id,seed=p.get('seed',0),instrumental=p.get('instrumental',False),lyrics=p.get('lyrics','')) if kind=='music' else dict(validate_advanced(p),request_id=request_id,seed=p.get('seed',0))
    if kind not in ('image','image_edit','video','speech'): raise ValueError('Unsupported kind')
    allowed={'kind','request_id','prompt','seed','input_key','seconds','text','voice'}
    if set(p)-allowed: raise ValueError('Unexpected parameters')
    if kind=='speech':
        if not isinstance(p.get('text'),str) or not 1<=len(p['text'].strip())<=4000 or p.get('voice','af_sarah') not in VOICES: raise ValueError('Speech text or voice invalid')
    else:
        if not isinstance(p.get('prompt'),str) or not 1<=len(p['prompt'].strip())<=3000: raise ValueError('Prompt length invalid')
        if type(p.get('seed',0)) is not int or not 0<=p.get('seed',0)<2**32: raise ValueError('Seed invalid')
        if kind in ('image_edit','video'):valid_key(p['input_key'])
        if kind=='video' and p.get('seconds')!=5: raise ValueError('Only five-second shots are supported')
    return dict(p,request_id=request_id,seed=p.get('seed',0))

def handler(job):
    try:
        p=validate(job['input']); kind=p['kind']
        with tempfile.TemporaryDirectory() as directory, torch.inference_mode():
            folder=Path(directory)
            fn={'music':music_job,'lip_sync':lip_sync_job,'speech':speech_job,'video':video_job,'image':image_job,'image_edit':image_job}[kind]
            path,mime,meta=fn(p,folder)
            output=upload(f"gpu-staging/{p['request_id']}/{path.name}",path,mime)
            return {'ok':True,'kind':kind,'request_id':p['request_id'],**output,**meta}
    finally:
        # Keep at most one large model resident; never retry paid work automatically.
        gc.collect()
        if torch.cuda.is_available():torch.cuda.empty_cache()

if __name__=='__main__':
    import runpod
    runpod.serverless.start({'handler':handler})

"""Drop-in providers for Lityfied's existing image/audio/video contracts."""
import secrets
import tempfile
from pathlib import Path
from uuid import uuid4
from app import film_storage as storage, native_audio
from app.providers import runpod_client as rp


def available():
    from app.runpod_budget import ready
    return rp.configured() and storage.configured() and ready()

def _asset(kind, limit, **kwargs):
    task,rid=rp.submit(kind,**kwargs)
    o=rp.wait(task,kind,rid)
    with tempfile.TemporaryDirectory() as tmp:
        dest=Path(tmp)/'asset'
        rp.download_verified(storage.client(),storage.bucket(),o['key'],dest,o['sha256'],o['bytes'],limit)
        return dest.read_bytes()

class RunPodImageProvider:
    def generate(self,prompt):
        return _asset('image',20_000_000,prompt=prompt[:3000],seed=secrets.randbits(32))
    def edit(self,raw,prompt):
        from app.providers.image import jpeg
        key=f'gpu-staging/{uuid4()}/input.jpg'
        storage.put_bytes(key,jpeg(raw),'image/jpeg')
        # Lifecycle removes temporary input; do not delete on ambiguous failure.
        return _asset('image_edit',20_000_000,prompt=prompt[:3000],input_key=key,seed=secrets.randbits(32))

class RunPodAudioProvider:
    def speech(self,text,voice=None):
        return _asset('speech',30_000_000,text=text,voice=voice or 'af_sarah')
    def music(self,prompt,seconds,instrumental=True):
        # Existing local procedural generator; not a neural music/song model.
        if not instrumental or not native_audio.available(): raise rp.ProviderError('Only local instrumental music available')
        return native_audio.music(prompt,seconds)

class RunPodVideoProvider:
    def submit(self,image_url,prompt,seconds,references):
        if seconds!=5: raise rp.ProviderError('Five-second clips only')
        # Current Wan model uses one starting frame. No multi-reference lock.
        # Existing callers supply additional reference URLs; reject nonempty lists
        # rather than silently advertise unsupported identity conditioning.
        if references: raise rp.ProviderError('Multi-reference video conditioning unsupported')
        task,rid=rp.submit('video',input_key=rp.signed_input_key(image_url),prompt=prompt[:1800],seconds=5,seed=secrets.randbits(32))
        return task
    def status(self,task):
        d=rp.poll(task); s=d.get('status')
        if s in rp.ACTIVE:return {'status':'RUNNING'}
        if s in rp.FAILED:return {'status':'FAILED'}
        o=rp.output(d,'video')
        return {'status':'SUCCEEDED','output':[o['key']]}
    def download(self,key,path):
        if not key.endswith('/video.mp4'):raise rp.ProviderError('Unexpected video key')
        rp.download_verified(storage.client(),storage.bucket(),key,path)

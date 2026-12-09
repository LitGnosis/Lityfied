"""ImageProvider contract: JPEG bytes, optional editing."""
from typing import Protocol
import base64
from app.core import env
from .common import binary_call,configured,ProviderUnavailable,CUSTOM_MODES,selected,compatible_ready,compatible_request

class ImageProvider(Protocol):
    def generate(self,prompt:str)->bytes: ...
    def edit(self,raw:bytes,prompt:str)->bytes: ...

def jpeg(raw):
    if not raw or len(raw)>20_000_000:raise ProviderUnavailable('Invalid image size')
    from PIL import Image
    import io
    with Image.open(io.BytesIO(raw)) as im:
        if im.width*im.height>20_000_000:raise ProviderUnavailable('Image dimensions too large')
        im.load()
        out=io.BytesIO();im.convert('RGB').save(out,format='JPEG',quality=92)
        return out.getvalue()

class HTTPImageProvider:
    def generate(self,prompt):
        return jpeg(binary_call('IMAGE_PROVIDER','/generate',{'prompt':prompt[:3000],'width':1536,'height':1024,'format':'jpeg'},20_000_000,'image/jpeg'))
    def edit(self,raw,prompt):
        return jpeg(binary_call('IMAGE_PROVIDER','/edit',{'prompt':prompt[:3000],'image_base64':base64.b64encode(jpeg(raw)).decode(),'format':'jpeg'},20_000_000,'image/jpeg'))

class OpenAIImageProvider:
    def generate(self,prompt):
        p=compatible_request('POST','/images/generations',json={'model':env('OPENAI_IMAGE_MODEL'),'prompt':prompt[:3000],'size':'1536x1024','quality':env('FILM_IMAGE_QUALITY','low'),'n':1,'output_format':'jpeg'}).json()
        return jpeg(base64.b64decode(p['data'][0]['b64_json'],validate=True))
    def edit(self,raw,prompt):
        p=compatible_request('POST','/images/edits',data={'model':env('OPENAI_IMAGE_MODEL'),'prompt':prompt[:3000],'size':'1536x1024','quality':env('FILM_IMAGE_QUALITY','low'),'n':'1','output_format':'jpeg'},files=[('image[]',('source.jpg',jpeg(raw),'image/jpeg'))]).json()
        return jpeg(base64.b64decode(p['data'][0]['b64_json'],validate=True))

def available():
    mode=selected('IMAGE_PROVIDER','openai')
    if mode=='runpod':
        from .runpod_adapter import available
        return available()
    return (mode in CUSTOM_MODES and configured('IMAGE_PROVIDER')) or (mode in ('openai','openai_compatible') and compatible_ready('OPENAI_IMAGE_MODEL'))

def get()->ImageProvider:
    if not available():raise ProviderUnavailable('Image provider unavailable')
    if selected('IMAGE_PROVIDER','openai')=='runpod':
        from .runpod_adapter import RunPodImageProvider
        return RunPodImageProvider()
    return HTTPImageProvider() if selected('IMAGE_PROVIDER','openai') in CUSTOM_MODES else OpenAIImageProvider()

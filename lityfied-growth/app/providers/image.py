"""ImageProvider contract: JPEG bytes, optional editing."""
from typing import Protocol
import base64
from app.core import env
from .common import binary_call,configured,ProviderUnavailable

class ImageProvider(Protocol):
    def generate(self,prompt:str)->bytes: ...
    def edit(self,raw:bytes,prompt:str)->bytes: ...

def jpeg(raw):
    if not raw.startswith(b'\xff\xd8') or len(raw)>20_000_000:raise ProviderUnavailable('Invalid JPEG')
    return raw

class HTTPImageProvider:
    def generate(self,prompt):
        return jpeg(binary_call('IMAGE_PROVIDER','/generate',{'prompt':prompt[:3000],'width':1536,'height':1024,'format':'jpeg'},20_000_000,'image/jpeg'))
    def edit(self,raw,prompt):
        return jpeg(binary_call('IMAGE_PROVIDER','/edit',{'prompt':prompt[:3000],'image_base64':base64.b64encode(jpeg(raw)).decode(),'format':'jpeg'},20_000_000,'image/jpeg'))

class OpenAIImageProvider:
    def generate(self,prompt):
        from app.film_providers import openai
        p=openai('images/generations',{'model':env('OPENAI_IMAGE_MODEL'),'prompt':prompt[:3000],'size':'1536x1024','quality':env('FILM_IMAGE_QUALITY','low'),'n':1,'output_format':'jpeg'})
        return jpeg(base64.b64decode(p['data'][0]['b64_json'],validate=True))
    def edit(self,raw,prompt):
        from app.film_providers import request
        p=request('POST','https://api.openai.com/v1/images/edits',{'Authorization':'Bearer '+env('OPENAI_API_KEY')},data={'model':env('OPENAI_IMAGE_MODEL'),'prompt':prompt[:3000],'size':'1536x1024','quality':env('FILM_IMAGE_QUALITY','low'),'n':'1','output_format':'jpeg'},files=[('image[]',('source.jpg',jpeg(raw),'image/jpeg'))]).json()
        return jpeg(base64.b64decode(p['data'][0]['b64_json'],validate=True))

def available():
    mode=env('IMAGE_PROVIDER','openai')
    return (mode=='http' and configured('IMAGE_PROVIDER')) or (mode=='openai' and bool(env('OPENAI_API_KEY') and env('OPENAI_IMAGE_MODEL')))

def get()->ImageProvider:
    if not available():raise ProviderUnavailable('Image provider unavailable')
    return HTTPImageProvider() if env('IMAGE_PROVIDER','openai')=='http' else OpenAIImageProvider()

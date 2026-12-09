"""VideoProvider contract: durable task ID and polling, native audiovisual MP4."""
from typing import Protocol
from app.core import env
from .common import configured,json_call,task_id,fetch_output,checked_url,ProviderUnavailable,CUSTOM_MODES,selected,compatible_ready,compatible_request,compatible_base,compatible_token

class VideoProvider(Protocol):
    def submit(self,image_url:str,prompt:str,seconds:int,references:list[str])->str: ...
    def status(self,task:str)->dict: ...
    def download(self,url:str,path)->None: ...

class HTTPVideoProvider:
    def submit(self,image_url,prompt,seconds,references):
        if seconds not in (5,10,15):raise ProviderUnavailable('Invalid shot duration')
        data=json_call('VIDEO_PROVIDER','POST','/jobs',{'image_url':image_url,'prompt':prompt[:1800],'seconds':seconds,'reference_image_urls':references[:3],'audio':True,'format':'mp4'})
        return task_id(data['job_id'])
    def status(self,task):
        data=json_call('VIDEO_PROVIDER','GET','/jobs/'+task_id(task))
        state=data.get('status')
        if state in ('queued','running'):return {'status':'RUNNING'}
        if state in ('failed','cancelled'):return {'status':'FAILED'}
        if state=='succeeded':
            hosts={x.strip().lower() for x in env('VIDEO_PROVIDER_OUTPUT_HOSTS').split(',') if x.strip()}
            return {'status':'SUCCEEDED','output':[checked_url(data['output_url'],hosts)]}
        raise ProviderUnavailable('Unknown video state')
    def download(self,url,path):fetch_output(url,path)

class CompatibleVideoProvider:
    def submit(self,image_url,prompt,seconds,references):
        import io,httpx
        from PIL import Image,ImageOps
        checked_url(image_url)
        raw=bytearray()
        with httpx.Client(timeout=60,follow_redirects=False,trust_env=False) as c:
            with c.stream('GET',image_url) as r:
                if r.status_code!=200:raise ProviderUnavailable('Input image unavailable')
                for block in r.iter_bytes():
                    raw.extend(block)
                    if len(raw)>20_000_000:raise ProviderUnavailable('Input image too large')
        with Image.open(io.BytesIO(raw)) as im:
            if im.width*im.height>20_000_000:raise ProviderUnavailable('Input dimensions too large')
            buf=io.BytesIO();ImageOps.fit(im.convert('RGB'),(1280,720)).save(buf,format='JPEG')
        requested=int(env('OPENAI_VIDEO_SECONDS','8'))
        if requested<seconds or requested>20:raise ProviderUnavailable('Compatible clip duration insufficient')
        r=compatible_request('POST','/videos',data={'model':env('OPENAI_VIDEO_MODEL'),'prompt':prompt[:1800],'seconds':str(requested),'size':'1280x720'},files={'input_reference':('frame.jpg',buf.getvalue(),'image/jpeg')}).json()
        return task_id(r['id'])
    def status(self,task):
        task=task_id(task);d=compatible_request('GET','/videos/'+task).json()
        if d.get('status') in ('queued','in_progress','running'):return {'status':'RUNNING'}
        if d.get('status') in ('failed','cancelled','canceled'):return {'status':'FAILED'}
        if d.get('status') in ('completed','succeeded'):return {'status':'SUCCEEDED','output':[compatible_base()+'/videos/'+task+'/content']}
        raise ProviderUnavailable('Unknown compatible video state')
    def download(self,url,path):
        import httpx
        prefix=compatible_base()+'/videos/'
        if not url.startswith(prefix) or not url.endswith('/content'):raise ProviderUnavailable('Unapproved content endpoint')
        task_id(url[len(prefix):-len('/content')])
        with httpx.Client(timeout=120,follow_redirects=False,trust_env=False) as c:
            with c.stream('GET',url,headers={'Authorization':'Bearer '+compatible_token()}) as r:
                if r.status_code!=200:raise ProviderUnavailable('Video content unavailable')
                n=0
                with open(path,'wb') as out:
                    for block in r.iter_bytes():
                        n+=len(block)
                        if n>100_000_000:raise ProviderUnavailable('Video too large')
                        out.write(block)
                if not n:raise ProviderUnavailable('Empty video')
def mode():return selected('VIDEO_PROVIDER','custom')
def available():
    m=mode()
    if m=='runpod':
        from .runpod_adapter import available
        return available()
    return (m in CUSTOM_MODES and configured('VIDEO_PROVIDER') and bool(env('VIDEO_PROVIDER_OUTPUT_HOSTS').strip())) or (m in ('openai','openai_compatible') and compatible_ready('OPENAI_VIDEO_MODEL'))
def get()->VideoProvider:
    if not available():raise ProviderUnavailable('Video provider unavailable')
    if mode()=='runpod':
        from .runpod_adapter import RunPodVideoProvider
        return RunPodVideoProvider()
    return CompatibleVideoProvider() if mode() in ('openai','openai_compatible') else HTTPVideoProvider()

"""VideoProvider contract: durable task ID and polling, native audiovisual MP4."""
from typing import Protocol
from app.core import env
from .common import configured,json_call,task_id,fetch_output,checked_url,ProviderUnavailable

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

def available():
    return env('VIDEO_PROVIDER','http')=='http' and configured('VIDEO_PROVIDER') and bool(env('VIDEO_PROVIDER_OUTPUT_HOSTS').strip())

def get()->VideoProvider:
    if not available():raise ProviderUnavailable('Video provider unavailable')
    return HTTPVideoProvider()

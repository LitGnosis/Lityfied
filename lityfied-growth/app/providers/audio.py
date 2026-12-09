"""AudioProvider contract: MP3 speech and music; no mandatory vendor."""
from typing import Protocol
from app.core import env
from app import native_audio
from .common import binary_call,configured,ProviderUnavailable

class AudioProvider(Protocol):
    def speech(self,text:str,voice:str|None=None)->bytes: ...
    def music(self,prompt:str,seconds:int,instrumental:bool)->bytes: ...

class LocalAudioProvider:
    def speech(self,text,voice=None):
        if voice:raise ProviderUnavailable('Local stock voice only')
        return native_audio.speech(text)[0]
    def music(self,prompt,seconds,instrumental=True):
        if not instrumental:raise ProviderUnavailable('Local instrumental only')
        return native_audio.music(prompt,seconds)

class HTTPAudioProvider:
    def speech(self,text,voice=None):
        return binary_call('AUDIO_PROVIDER','/speech',{'text':text,'voice':voice or env('AUDIO_PROVIDER_VOICE','default'),'format':'mp3'},30_000_000,'audio/mpeg')
    def music(self,prompt,seconds,instrumental=True):
        return binary_call('AUDIO_PROVIDER','/music',{'prompt':prompt,'seconds':seconds,'instrumental':instrumental,'format':'mp3'},30_000_000,'audio/mpeg')

def available():
    mode=env('AUDIO_PROVIDER','local')
    return (mode=='local' and native_audio.available()) or (mode=='http' and configured('AUDIO_PROVIDER'))

def get()->AudioProvider:
    if not available():raise ProviderUnavailable('Audio provider unavailable')
    return HTTPAudioProvider() if env('AUDIO_PROVIDER','local')=='http' else LocalAudioProvider()

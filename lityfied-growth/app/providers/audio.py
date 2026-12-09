"""AudioProvider contract: MP3 speech and music; no mandatory vendor."""
from typing import Protocol
from app.core import env
from app import native_audio
from .common import binary_call,configured,ProviderUnavailable,CUSTOM_MODES,selected,compatible_ready,compatible_request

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

class CompatibleAudioProvider:
    def speech(self,text,voice=None):
        if not 1<=len(text)<=4000:raise ProviderUnavailable('Speech length exceeded')
        r=compatible_request('POST','/audio/speech',json={'model':env('OPENAI_AUDIO_MODEL'),'input':text,'voice':voice or env('OPENAI_AUDIO_VOICE','alloy'),'response_format':'mp3'})
        if not 0<len(r.content)<=30_000_000:raise ProviderUnavailable('Invalid speech size')
        return r.content
    def music(self,prompt,seconds,instrumental=True):
        if not native_audio.available() or not instrumental:raise ProviderUnavailable('Compatible speech has no music capability')
        return native_audio.music(prompt,seconds)
def mode():return selected('AUDIO_PROVIDER','local')
def available():
    m=mode()
    if m=='runpod':
        from .runpod_adapter import available
        return available()
    return (m=='local' and native_audio.available()) or (m in CUSTOM_MODES and configured('AUDIO_PROVIDER')) or (m in ('openai','openai_compatible') and compatible_ready('OPENAI_AUDIO_MODEL'))
def music_available():return available() and (mode() not in ('openai','openai_compatible','runpod') or native_audio.available())
def music_is_local():return mode() in ('local','openai','openai_compatible','runpod')
def get()->AudioProvider:
    if not available():raise ProviderUnavailable('Audio provider unavailable')
    if mode()=='runpod':
        from .runpod_adapter import RunPodAudioProvider
        return RunPodAudioProvider()
    if mode() in CUSTOM_MODES:return HTTPAudioProvider()
    if mode() in ('openai','openai_compatible'):return CompatibleAudioProvider()
    return LocalAudioProvider()

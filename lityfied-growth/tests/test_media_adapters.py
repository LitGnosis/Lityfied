import os
from unittest.mock import patch
import pytest
from app.providers import image,audio,video
from app.providers.common import checked_url,ProviderUnavailable
from app.social_publish import enabled_for
from app.cinema_economics import split_seconds

def test_disabled_by_default():
    with patch.dict(os.environ,{},clear=True):
        assert not video.available()
        assert not enabled_for('00000000-0000-0000-0000-000000000000')

def test_http_contract():
    with patch.dict(os.environ,{'VIDEO_PROVIDER':'http','VIDEO_PROVIDER_ENDPOINT':'https://worker.example.com','VIDEO_PROVIDER_API_KEY':'test-token','VIDEO_PROVIDER_OUTPUT_HOSTS':'assets.example.com'},clear=True):
        with patch('app.providers.video.json_call',return_value={'job_id':'abc'}) as call:
            assert video.get().submit('https://storage.example.com/input.jpg','test',5,[])=='abc'
            assert call.call_args.args[3]['audio'] is True
        with patch('app.providers.video.json_call',return_value={'status':'succeeded','output_url':'https://wrong.example.com/a.mp4'}):
            with pytest.raises(ProviderUnavailable):video.get().status('abc')

def test_full_feature_planning():
    assert sum(split_seconds(7200,'custom'))==7200
    assert len(split_seconds(7200,'custom'))==1440

def test_image_no_fallback():
    with patch.dict(os.environ,{'IMAGE_PROVIDER':'http','OPENAI_API_KEY':'test'},clear=True):
        assert not image.available()

def test_social_needs_opt_in():
    with patch.dict(os.environ,{'SOCIAL_PUBLISH_ENABLED':'true','SOCIAL_WEBHOOK_URL':'https://hook.example.com','SOCIAL_WEBHOOK_SECRET':'x'*32,'SOCIAL_WEBHOOK_HOSTS':'hook.example.com','SOCIAL_PUBLISH_WORKSPACE_ID':'00000000-0000-0000-0000-000000000001'},clear=True):
        assert not enabled_for('00000000-0000-0000-0000-000000000002')
        assert enabled_for('00000000-0000-0000-0000-000000000001')

def test_custom_alias_and_preflight_fallback():
    from app.providers import common
    with patch.dict(os.environ,{'IMAGE_PROVIDER':'custom','CUSTOM_IMAGE_API_URL':'https://images.example.com','CUSTOM_API_KEY':'token'},clear=True):
        assert image.available()
        assert common.endpoint('IMAGE_PROVIDER')=='https://images.example.com'
        assert common.headers('IMAGE_PROVIDER')['Authorization']=='Bearer token'
        assert isinstance(image.get(),image.HTTPImageProvider)
    with patch.dict(os.environ,{'IMAGE_PROVIDER':'custom','IMAGE_PROVIDER_FALLBACK':'openai_compatible','OPENAI_COMPATIBLE_BASE_URL':'https://compatible.example.com/v1','OPENAI_API_KEY':'do-not-forward','OPENAI_IMAGE_MODEL':'model'},clear=True):
        assert not image.available()
        assert common.compatible_token()==''
    with patch.dict(os.environ,{'AUDIO_PROVIDER':'self_hosted','CUSTOM_AUDIO_API_URL':'https://audio.example.com','CUSTOM_API_KEY':'token'},clear=True):
        assert audio.available()

def test_public_delivery_opt_in():
    from app import film_storage
    with patch.dict(os.environ,{'S3_PUBLIC_BASE_URL':'https://media.example.com'},clear=True),patch('app.film_storage.signed',return_value='private'):
        assert film_storage.delivery_url('a/b.mp4')=='private'
        os.environ['S3_PUBLIC_MEDIA_ENABLED']='true'
        assert film_storage.delivery_url('a/b.mp4')=='https://media.example.com/a/b.mp4'

def test_social_new_alias():
    with patch.dict(os.environ,{'SOCIAL_PUBLISH_ENABLED':'true','SOCIAL_PUBLISH_WEBHOOK_URL':'https://hook.example.com','SOCIAL_WEBHOOK_SECRET':'x'*32,'SOCIAL_WEBHOOK_HOSTS':'hook.example.com','SOCIAL_PUBLISH_WORKSPACE_ID':'00000000-0000-0000-0000-000000000001'},clear=True):
        assert enabled_for('00000000-0000-0000-0000-000000000001')

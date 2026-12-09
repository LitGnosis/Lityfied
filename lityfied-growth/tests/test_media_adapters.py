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

from uuid import uuid4
import pytest
from pydantic import ValidationError
from app.unified_contract import Brief,units

def brief(**kw):
    return Brief(**({'request_id':uuid4(),'title':'Test','prompt':'Original story with sound','kind':'video','seconds':15,'rights':True,'max_credits':10}|kw))
def test_video_quote():
    assert units(brief(music=True).model_dump())==7
    assert units(brief(seconds=30,music=True).model_dump())==10
def test_full_song_quote():
    assert units(brief(kind='music',seconds=180).model_dump())==7
def test_reject_invalid_runtime():
    with pytest.raises(ValidationError):brief(seconds=31)
    with pytest.raises(ValidationError):brief(kind='music',seconds=5)
def test_consent_required():
    with pytest.raises(ValidationError):brief(rights=False)

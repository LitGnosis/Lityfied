import base64,io
import pytest
from PIL import Image
from uuid import uuid4
from app.project_contract import normalize_image,context_snapshot,citation_urls,valid_path
from app.unified_contract import Brief,units

def test_normalize_image():
    f=io.BytesIO();Image.new('RGB',(24,24),'red').save(f,'PNG')
    assert normalize_image(base64.b64encode(f.getvalue()).decode()).startswith(b'\xff\xd8')
    with pytest.raises(Exception):normalize_image('not an image')
def test_snapshot_bounded():
    s=context_snapshot({'title':'Film','context':'a'*24000,'revision':2},[{'kind':'script','result':{'text':'b'*5000}}])
    assert s['revision']==2 and len(s['context'])==16000 and len(s['previous'][0]['text'])==1800
def test_image_edit_requires_project_source():
    a={'request_id':uuid4(),'kind':'photo_edit','title':'Edit','prompt':'Make it blue','rights':True,'max_credits':3}
    with pytest.raises(ValueError):Brief(**a)
    p=Brief(**a,project_id=uuid4(),project_revision=1,source_image_id=uuid4())
    assert units(p.model_dump())==3
def test_safe_sources():
    d={'output':[{'content':[{'annotations':[{'type':'url_citation','url':'https://example.com/a','title':'Source'},{'type':'url_citation','url':'javascript:alert(1)'}]}]}]}
    assert citation_urls(d)==[{'url':'https://example.com/a','title':'Source'}]
    assert valid_path('src/main.py') and not valid_path('../secret') and not valid_path('/etc/passwd')

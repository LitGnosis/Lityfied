import io,zipfile
import pytest
from app.code_bundle import validate_bundle,zip_bundle
def test_package_and_syntax():
    fs=[{'path':'src/main.py','content':'print("hello")'},{'path':'README.md','content':'Run the script.'}]
    assert validate_bundle(fs)[0]['validation']=='Python syntax parsed'
    with zipfile.ZipFile(io.BytesIO(zip_bundle(fs))) as z:assert z.namelist()==['src/main.py','README.md']
def test_no_traversal_or_duplicates():
    for fs in ([{'path':'../secret','content':'x'}],[{'path':'A.py','content':'x'},{'path':'a.py','content':'y'}]):
        with pytest.raises(ValueError):validate_bundle(fs)

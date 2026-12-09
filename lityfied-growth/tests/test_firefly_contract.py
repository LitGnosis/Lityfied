import unittest
from app.adobe import payload
from app.firefly import Brief
from uuid import uuid4
from pydantic import ValidationError
class FireflyContract(unittest.TestCase):
    def test_reference_shape(self):
        p=dict(prompt='A landscape',content_class='photo',width=2048,height=2048,strength=50)
        b=payload('generate',p,{'style':'a','structure':'b'})
        self.assertEqual(b['style']['imageReference']['source']['uploadId'],'a')
        self.assertEqual(b['structure']['imageReference']['source']['uploadId'],'b')
        self.assertEqual(b['numVariations'],1)
    def test_fill_shape(self):
        b=payload('fill',{'prompt':'Replace background'},{'source':'a','mask':'b'})
        self.assertEqual(b['image']['mask']['uploadId'],'b')
    def test_expand_shape(self):
        b=payload('expand',dict(prompt='',width=2048,height=2048),{'source':'a'})
        self.assertEqual(b['size']['width'],2048)
    def test_missing_mask(self):
        with self.assertRaises(ValidationError):
            Brief(request_id=uuid4(),operation='fill',prompt='Sky',source='a',rights=True,max_credits=3)

import unittest,hmac,hashlib,json
from unittest.mock import patch
from fastapi import HTTPException
from app.github_sync import record,REPO,BRANCH

class GitHubSyncContract(unittest.TestCase):
    def test_bad_signature(self):
        with patch('app.github_sync.env',return_value='x'*32):
            with self.assertRaises(HTTPException) as e:record(b'{}','sha256=invalid','delivery','push')
        self.assertEqual(e.exception.status_code,401)
    def test_other_branch_not_persisted(self):
        raw=json.dumps({'repository':{'full_name':REPO},'ref':'refs/heads/main','after':'1'*40}).encode()
        sig='sha256='+hmac.new(b'x'*32,raw,hashlib.sha256).hexdigest()
        with patch('app.github_sync.env',return_value='x'*32),patch('app.github_sync.db') as db:
            self.assertEqual(record(raw,sig,'delivery','push'),{'accepted':False})
            db.assert_not_called()

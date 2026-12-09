import unittest
from unittest.mock import patch
from uuid import uuid4
from fastapi import HTTPException
from app.live_verify import admin,VerifyRequest,require

class LiveVerifyContract(unittest.TestCase):
    def test_admin_requires_token(self):
        with patch('app.live_verify.env',return_value=''):
            with self.assertRaises(HTTPException) as e:admin('Bearer wrong')
        self.assertEqual(e.exception.status_code,503)
    def test_admin_rejects_invalid_token(self):
        with patch('app.live_verify.env',return_value='x'*32):
            with self.assertRaises(HTTPException) as e:admin('Bearer wrong')
            self.assertEqual(e.exception.status_code,401)
            admin('Bearer '+'x'*32)
    def test_paid_generation_is_explicit(self):
        self.assertFalse(VerifyRequest(request_id=uuid4()).generate)
    def test_missing_configuration_fails(self):
        with patch('app.live_verify.env',return_value=''):
            with self.assertRaises(ValueError):require('STRIPE_SECRET_KEY')

if __name__=='__main__':unittest.main()

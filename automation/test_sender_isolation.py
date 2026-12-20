import datetime as dt
import unittest
from unittest.mock import patch
from zoneinfo import ZoneInfo
import global_lead_engine as engine
import global_lead_dispatch as dispatch
class SenderTests(unittest.TestCase):
    def test_default_sender(self):
        with patch.object(engine,'SENDER_EMAIL','joey@outreach.litgnosis.com'):
            self.assertEqual(engine.validated_sender(),'joey@outreach.litgnosis.com')
        for sender in ['joey@litgnosis.com','joey@lityfied.com','joey@outreach.litgnosis.com.evil.test','bad\n@example.org']:
            with patch.object(engine,'SENDER_EMAIL',sender):
                with self.assertRaises(ValueError): engine.validated_sender()
        self.assertEqual(engine.REPLY_TO,dispatch.REPLY_TO)
    def test_slot(self):
        time=dt.datetime(2026,12,20,11,0,tzinfo=ZoneInfo('America/Chicago'))
        self.assertEqual(dispatch.due_slot(time),'2026-12-20@11:00')
        self.assertEqual(dispatch.due_slot(time.replace(hour=23)),'2026-12-20@23:00')
if __name__=='__main__': unittest.main()

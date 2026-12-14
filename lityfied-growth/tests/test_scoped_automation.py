import contextlib
from unittest.mock import Mock,patch
from app import worker
import unittest

class ScopedAutomationTests(unittest.TestCase):
    def test_claim_only_first_attempt_unfrozen_authorized_jobs(self):
        conn=Mock()
        with patch.object(worker,'db',lambda:contextlib.nullcontext(conn)):
            worker.claim(('owner_email','webhook'))
        conn.execute.assert_called_once()
        query,params=conn.execute.call_args.args
        self.assertEqual(params,(['owner_email','webhook'],))
        for required in ('attempts=0','NOT EXISTS','notification_deliveries','SKIP LOCKED'):
            self.assertIn(required,query)
        self.assertNotIn('campaigns',query)
    def test_scope_and_dispatch_reject_nonapproved_before_access_to_db(self):
        with patch.object(worker,'db') as db,patch.object(worker,'mail') as mail:
            for kind in ('ai','social_publish','owner_sms','marketing_email','render_webhook'):
                with self.subTest(kind=kind):
                    with self.assertRaises(ValueError):
                        worker.execute({'kind':kind},('owner_email',))
            for kinds in ((),('ai',),('owner_email','owner_email')):
                with self.assertRaises(ValueError): worker.claim(kinds)
            db.assert_not_called()
            mail.assert_not_called()
    def test_ambiguous_scoped_delivery_never_retries(self):
        job={'id':'test-only','kind':'owner_email','attempts':1}
        with patch.object(worker,'claim',return_value=job),patch.object(worker,'execute',side_effect=TimeoutError),patch.object(worker,'safe_retry') as retry,patch.object(worker,'finish') as finish:
            walk=iter((False,True))
            events=[]
            worker.run(('owner_email',),stopping=lambda:next(walk),progress=events.append)
            retry.assert_not_called()
            finish.assert_called_once_with(job,'uncertain','TimeoutError')
            self.assertEqual(events,['claim'])

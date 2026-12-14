import unittest
from unittest.mock import Mock, patch
from tools import colocated_workers as m

ENV = {'LITYFIED_COLOCATED_WORKERS': m.AUTH,
       'LITYFIED_MEDIA_PROVIDER_FENCE':'true',
       'LITYFIED_COLOCATED_MEDIA_MODE':'synthetic-local-only',
       'LITYFIED_AUTOMATION_PROCESSING': m.AUTH,
       'LITYFIED_PREFLIGHT_DATABASE_URL': 'postgresql://reader:x@db:5432/growth',
       'DATABASE_URL': 'postgresql://writer:y@db:5432/growth',
       'LITYFIED_AUTOMATION_JOB_KINDS': 'webhook,render_email'}

class Tests(unittest.TestCase):
    def test_allowed_plan(self):
        self.assertEqual(m.plan(ENV)[1], ('render_email', 'webhook'))
    def test_reject_unapproved(self):
        for key, value in [('LITYFIED_COLOCATED_WORKERS', ''), ('LITYFIED_AUTOMATION_PROCESSING', ''), ('LITYFIED_AUTOMATION_JOB_KINDS', ''), ('LITYFIED_AUTOMATION_JOB_KINDS', 'ai'), ('LITYFIED_AUTOMATION_JOB_KINDS','marketing_email'), ('LITYFIED_AUTOMATION_JOB_KINDS','owner_sms'), ('DATABASE_URL','postgresql://writer:y@wrong/growth'), ('DATABASE_URL','postgresql://writer:y@db/other'), ('DATABASE_URL','postgresql://reader:y@db/growth'), ('DATABASE_URL','postgresql://writer:y@db/growth?host=other'), ('LITYFIED_PREFLIGHT_DATABASE_URL','postgresql://reader:x@db/growth?options=-csearch_path=other'), ('LITYFIED_PREFLIGHT_DATABASE_URL','')]:
            with self.subTest(key=key,value=value):
                with self.assertRaises(ValueError): m.plan(dict(ENV, **{key:value}))
    @patch.object(m, 'stop_children')
    def test_preflight_failure_spawns_nothing(self, stop):
        pre, spawn = Mock(side_effect=RuntimeError('secret')), Mock()
        self.assertEqual(m.supervise(ENV, preflight=pre, spawn=spawn), 1)
        spawn.assert_not_called()
        stop.assert_called_once_with([])
    @patch.object(m, 'stop_children')
    def test_child_exit_stops_both(self, stop):
        first, second = Mock(), Mock()
        first.poll.return_value = 1
        second.poll.return_value = None
        spawn = Mock(side_effect=[first, second])
        pre = Mock()
        self.assertEqual(m.supervise(ENV, preflight=pre, spawn=spawn), 1)
        pre.assert_called_once_with(ENV['LITYFIED_PREFLIGHT_DATABASE_URL'])
        self.assertEqual(spawn.call_count, 2)
        for call in spawn.call_args_list:
            self.assertNotIn('LITYFIED_PREFLIGHT_DATABASE_URL', call.kwargs['env'])
        self.assertNotIn('DATABASE_URL', spawn.call_args_list[0].kwargs['env'])
        self.assertEqual(spawn.call_args_list[0].args[0][-1], 'tools.colocated_media')
        self.assertIn('--automation-child', spawn.call_args_list[1].args[0])
        stop.assert_called_once_with([first, second])
    @patch.object(m, 'stop_children')
    def test_partial_spawn_failure_cleanup(self, stop):
        first = Mock()
        spawn = Mock(side_effect=[first, OSError()])
        self.assertEqual(m.supervise(ENV, preflight=Mock(), spawn=spawn), 1)
        stop.assert_called_once_with([first])

if __name__ == '__main__': unittest.main()

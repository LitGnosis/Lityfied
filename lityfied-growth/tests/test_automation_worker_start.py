import unittest
from tools.automation_worker_start import launch

class AutomationWorkerStartTests(unittest.TestCase):
    def setUp(self):
        self.events=[]
        self.env={"DATABASE_URL":"postgresql://test.invalid/fixture"}
    def preflight(self, dsn):
        self.assertEqual(dsn, self.env["DATABASE_URL"])
        self.events.append("preflight")
    def factory(self):
        self.events.append("import")
        return lambda: self.events.append("run")
    def call(self, args, env=None, preflight=None, factory=None):
        return launch(args, self.env if env is None else env,
                      preflight=preflight or self.preflight, worker_factory=factory or self.factory, out=self.events.append)
    def test_default_and_explicit_validation_never_import_worker(self):
        for args in ([], ["--validate-only"]):
            self.events.clear()
            self.assertEqual(self.call(args, {**self.env,"LITYFIED_AUTOMATION_PROCESSING":"reviewed-and-authorized"}),0)
            self.assertEqual(self.events,["preflight","PASS: automation schema verified; no migrations or processing"])
    def test_processing_requires_both_switch_and_exact_authorization(self):
        for args in (["--run"], ["--run","--validate-only"], ["--migrate-only"]):
            self.assertEqual(self.call(args),2)
        self.assertNotIn("preflight",self.events)
        self.assertNotIn("import",self.events)
        self.assertNotIn("run",self.events)
    def test_correct_order_and_failure_do_not_import_or_log_exception(self):
        env={**self.env,"LITYFIED_AUTOMATION_PROCESSING":"reviewed-and-authorized"}
        self.assertEqual(self.call(["--run"],env),0)
        self.assertEqual([x for x in self.events if x in ("preflight","import","run")],["preflight","import","run"])
        self.events.clear()
        def bad(dsn):
            self.events.append("preflight")
            raise RuntimeError(dsn)
        self.assertEqual(self.call(["--run"],env,bad),1)
        self.assertEqual(self.events,["preflight","FAIL CLOSED: automation schema not verified"])
        self.assertNotIn(self.env["DATABASE_URL"],str(self.events))

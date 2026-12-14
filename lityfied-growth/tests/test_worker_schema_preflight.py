import unittest
from tools.worker_schema_preflight import matches_active_predicate, verify_metadata
GOOD="state = ANY (ARRAY['queued'::text, 'submitting'::text, 'submitted'::text, 'uncertain'::text])"
INDEX=(True,True,True,True,1,1,"workspace_id",GOOD)
FK=("public","workspaces",True,True,True)
class WorkerPreflightTests(unittest.TestCase):
    def test_exact_predicate_and_schema(self):
        self.assertTrue(matches_active_predicate(GOOD))
        verify_metadata([INDEX],[FK])
    def test_wrong_predicate_false_positives(self):
        for value in (None, "state = 'complete'", GOOD+" OR true", GOOD.replace("'uncertain'","'complete'"), GOOD.replace("'uncertain'","'queued'")):
            with self.subTest(value=value):
                self.assertFalse(matches_active_predicate(value))
                with self.assertRaises(RuntimeError):
                    verify_metadata([(*INDEX[:-1], value)], [FK])
    def test_invalid_index_and_wrong_fk_are_denied(self):
        for index in [[],[INDEX,INDEX],[(True,False,*INDEX[2:])],[(True,True,True,True,1,2,*INDEX[6:])]]:
            with self.assertRaises(RuntimeError):verify_metadata(index,[FK])
        for foreign in [("other",*FK[1:]), ("public","workspaces",False,True,True), ("public","workspaces",True,False,True)]:
            with self.assertRaises(RuntimeError):verify_metadata([INDEX],[foreign])

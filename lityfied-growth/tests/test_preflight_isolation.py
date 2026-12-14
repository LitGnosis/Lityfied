import sys, types, unittest
from unittest.mock import MagicMock, patch
from tools import worker_schema_preflight as pre
from test_worker_schema_preflight import INDEX, FK

class ReadOnlyIsolationTests(unittest.TestCase):
    def test_preflight_success_and_failure_paths(self):
        names=['999_20261209_'+x+'.sql' for x in ('advanced_media','gpu_budget','launch_admin')]
        for ro, version, ledger, idx, fk, ok in [
            ('on','head',names,[INDEX],[FK],True),
            ('off','head',names,[INDEX],[FK],False),
            ('on','old',names,[INDEX],[FK],False),
            ('on','head',names[:-1],[INDEX],[FK],False),
            ('on','head',names,[],[FK],False),
            ('on','head',names,[INDEX],[],False),
        ]:
            with self.subTest(ro=ro, version=version, ledger_count=len(ledger), index_count=len(idx), fk_count=len(fk)):
                guard=types.ModuleType('migrations.guard'); guard.HEAD='head'; guard.check_legacy=MagicMock(return_value=version)
                migrations=types.ModuleType('migrations'); migrations.__path__=[]
                engine=MagicMock(); conn=engine.begin.return_value.__enter__.return_value
                def sql(s):
                    out=MagicMock()
                    if s=='SHOW transaction_read_only': out.scalar_one.return_value=ro
                    elif s.startswith('SELECT name FROM public.schema_migrations'): out.scalars.return_value.all.return_value=ledger
                    elif s==pre.INDEX_SQL: out.fetchall.return_value=idx
                    elif s==pre.FK_SQL: out.fetchall.return_value=fk
                    elif not s.startswith('SET '): self.fail('Unexpected query '+s)
                    return out
                conn.exec_driver_sql.side_effect=sql
                with patch.dict(sys.modules,{'migrations':migrations,'migrations.guard':guard}), patch('sqlalchemy.create_engine',return_value=engine) as make:
                    if ok: pre.verify_database('postgresql://test:dummy@localhost/fixture')
                    else:
                        with self.assertRaises(RuntimeError): pre.verify_database('postgresql://test:dummy@localhost/fixture')
                    self.assertEqual(make.call_args.kwargs['connect_args']['options'],'-c default_transaction_read_only=on')
                    self.assertTrue(make.call_args.kwargs['hide_parameters'])
                    self.assertEqual(conn.exec_driver_sql.call_args_list[0].args[0],'SET TRANSACTION READ ONLY')
                    engine.dispose.assert_called_once()
                    if ro=='off': guard.check_legacy.assert_not_called()

    def test_main_sanitizes_failure(self):
        import io
        from contextlib import redirect_stderr, redirect_stdout
        err=io.StringIO(); out=io.StringIO()
        with patch.dict('os.environ',{'DATABASE_URL':'dummy'}),patch.object(pre,'verify_database',side_effect=RuntimeError('DO_NOT_PRINT_TEST_SECRET')),redirect_stderr(err),redirect_stdout(out):
            self.assertEqual(pre.main(),1)
        self.assertEqual(err.getvalue(),'FAIL CLOSED: worker schema not verified\n')
        self.assertEqual(out.getvalue(),'')

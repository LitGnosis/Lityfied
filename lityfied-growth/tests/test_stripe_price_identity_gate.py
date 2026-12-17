"""Dependency-free fixture test: execute the exact billing.py gate, with no real provider."""
import ast
import copy
import unittest
from pathlib import Path

SOURCE = Path(__file__).resolve().parents[1] / 'app' / 'billing.py'


class FixtureHTTPException(Exception):
    def __init__(self, code, _message):
        self.code = code


class PriceGateTest(unittest.TestCase):
    def setUp(self):
        tree = ast.parse(SOURCE.read_text(encoding='utf-8'))
        fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'price_for')
        cat = next(n for n in tree.body if isinstance(n, ast.Assign)
                   and any(isinstance(t, ast.Name) and t.id == 'CATALOG' for t in n.targets))
        self.env = {'STRIPE_MONTHLY_PRICE_ID': 'price_Fixture', 'STRIPE_CREDITS_100_PRICE_ID': 'price_Pack'}
        self.data = {'id': 'price_Fixture', 'object': 'price', 'livemode': False, 'active': True, 'currency': 'usd',
                     'unit_amount': 2000, 'type': 'recurring',
                     'recurring': {'interval': 'month', 'interval_count': 1, 'usage_type': 'licensed'}}
        self.reads = []

        def read(method, path):
            self.reads.append((method, path))
            return copy.deepcopy(self.data)

        scope = {'HTTPException': FixtureHTTPException, 'env': self.env.get, 'stripe_call': read}
        exec(compile(ast.Module(body=[cat, fn], type_ignores=[]), str(SOURCE), 'exec'), scope)
        self.price_for = scope['price_for']

    def test_test_key_modes_and_exact_subscription(self):
        for prefix in ('sk_test_', 'rk_test_', 'rkcs_test_'):
            self.env['STRIPE_SECRET_KEY'] = prefix + 'synthetic'
            self.assertEqual(self.price_for('monthly'), ('subscription', 2000, 0, 'price_Fixture'))
        self.assertEqual(self.reads, [('GET', 'prices/price_Fixture')] * 3)

    def test_live_scope_rejects_wrong_id_mode_or_shape(self):
        self.env['STRIPE_SECRET_KEY'] = 'rk_live_synthetic'
        self.data['livemode'] = True
        self.assertEqual(self.price_for('monthly'), ('subscription', 2000, 0, 'price_Fixture'))
        for k, v in [('id', 'price_Other'), ('object', 'product'), ('livemode', False), ('livemode', 1),
                     ('active', 1), ('unit_amount', 2000.0), ('currency', 'eur'),
                     ('recurring', None), ('recurring', {'interval': 'month', 'interval_count': True, 'usage_type': 'licensed'})]:
            with self.subTest(field=k, value=v):
                old, self.data[k] = self.data[k], v
                with self.assertRaises(FixtureHTTPException) as ctx:
                    self.price_for('monthly')
                self.assertEqual(ctx.exception.code, 503)
                self.data[k] = old

    def test_invalid_key_fails_before_any_read_and_exact_one_time_is_supported(self):
        for key in (None, '', 'pk_test_synthetic', 'unknown'):
            self.env['STRIPE_SECRET_KEY'] = key
            with self.assertRaises(FixtureHTTPException) as ctx:
                self.price_for('monthly')
            self.assertEqual(ctx.exception.code, 503)
        self.assertEqual(self.reads, [])
        self.env['STRIPE_SECRET_KEY'] = 'rk_test_synthetic'
        self.data.update(id='price_Pack', unit_amount=1000, type='one_time', recurring=None)
        self.assertEqual(self.price_for('credits_100'), ('payment', 1000, 100, 'price_Pack'))


if __name__ == '__main__':
    unittest.main()

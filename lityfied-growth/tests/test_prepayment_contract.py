from unittest.mock import patch,Mock
from app import prepayment

def test_no_invite_no_grant():
    w={'id':'w','owner_email':'person@example.com','billing_hold':False}
    with patch('app.prepayment.invites',return_value=set()),patch('app.prepayment.mode',return_value=True):
        c=Mock();prepayment.grant(c,w);c.execute.assert_not_called()

def test_invite_grant_is_capped():
    w={'id':'w','owner_email':'person@example.com','billing_hold':False}
    with patch('app.prepayment.invites',return_value={'person@example.com'}),patch('app.prepayment.mode',return_value=True),patch('app.prepayment.env',return_value='999'):
        c=Mock();prepayment.grant(c,w);assert c.execute.call_args.args[1]==('w',10)

def test_billing_hold_denies_invite():
    with patch('app.prepayment.mode',return_value=True),patch('app.prepayment.invites',return_value={'person@example.com'}):
        assert not prepayment.invited({'owner_email':'person@example.com','billing_hold':True})

"""Operator only: set verified notification number and sender postal address."""
import argparse,re
from uuid import UUID
from app.core import db

def main():
    p=argparse.ArgumentParser();p.add_argument('workspace',type=UUID);p.add_argument('--postal-address',required=True);p.add_argument('--verified-phone');p.add_argument('--confirm-owner-consent',action='store_true');a=p.parse_args()
    if a.verified_phone and (not re.fullmatch(r'\+[1-9][0-9]{7,14}',a.verified_phone) or not a.confirm_owner_consent):p.error('E.164 phone and explicit verified owner consent required')
    if not a.postal_address.strip():p.error('Valid postal address required')
    with db() as c:
        row=c.execute('UPDATE workspaces SET postal_address=%s,owner_phone=%s,owner_sms_verified=%s WHERE id=%s RETURNING id',(a.postal_address,a.verified_phone,bool(a.verified_phone),a.workspace)).fetchone()
        if not row:p.error('Workspace not found')
    print('Verified owner settings saved')
if __name__=='__main__':main()

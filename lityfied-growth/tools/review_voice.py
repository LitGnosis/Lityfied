"""Operator-only register/revoke. Does not create a clone or store recordings.
Only register after verifying identity, provider voice consent, rights and scope.
The consent reference identifies evidence held in a private controlled location.
"""
import argparse,re
from uuid import UUID,uuid4
from app.core import db,env
from app.film_providers import request

def main():
    p=argparse.ArgumentParser()
    p.add_argument('workspace_id',type=UUID);p.add_argument('provider_voice_id')
    p.add_argument('display_name');p.add_argument('consent_reference')
    p.add_argument('--verified-consent',action='store_true',required=True)
    a=p.parse_args()
    if not a.verified_consent or not re.fullmatch(r'[A-Za-z0-9_-]{1,100}',a.provider_voice_id) or not 1<=len(a.display_name)<=120 or not 1<=len(a.consent_reference)<=240:p.error('Verified consent and bounded identifiers required')
    if not env('ELEVENLABS_API_KEY'):p.error('Provider credentials required')
    v=request('GET','https://api.elevenlabs.io/v1/voices/'+a.provider_voice_id,{'xi-api-key':env('ELEVENLABS_API_KEY')}).json()
    if v.get('voice_id')!=a.provider_voice_id:raise RuntimeError('Provider voice verification failed')
    with db() as c:
        c.execute('SELECT id FROM workspaces WHERE id=%s FOR UPDATE',(a.workspace_id,))
        if c.execute('SELECT count(*) AS n FROM unified_voice_profiles WHERE workspace_id=%s AND revoked_at IS NULL',(a.workspace_id,)).fetchone()['n']>=20:raise RuntimeError('Voice limit reached')
        c.execute('INSERT INTO unified_voice_profiles(id,workspace_id,display_name,provider_voice_id,consent_reference) VALUES(%s,%s,%s,%s,%s)',(uuid4(),a.workspace_id,a.display_name,a.provider_voice_id,a.consent_reference))
    print('Approved voice registered. No generation performed.')
if __name__=='__main__':main()

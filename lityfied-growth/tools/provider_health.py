"""Read-only authenticated metadata probes, run privately on Render. No paid generation.
Never prints credentials, response bodies, account identifiers or balances.
"""
import json,re
from urllib.parse import quote
import httpx
from app.core import env,flag
from app import billing,film_storage,film_providers
def probe(required,fn):
    if any(not env(k).strip() for k in required):return 'missing_configuration'
    try:fn();return 'metadata_authenticated'
    except Exception:return 'not_verified'
def get(url,headers,params=None,auth=None):
    with httpx.Client(timeout=10,trust_env=False,follow_redirects=False) as c:
        r=c.get(url,headers=headers,params=params,auth=auth);r.raise_for_status()
def inspect():
    def openai_model(k):
        get('https://api.openai.com/v1/models/'+quote(env(k),safe=''),{'Authorization':'Bearer '+env('OPENAI_API_KEY')})
    def stripe_prices():
        billing.price_for('monthly');billing.price_for('cinema_clip')
    def r2():
        film_storage.client().head_bucket(Bucket=film_storage.bucket())
    def twilio():
        sid=env('TWILIO_ACCOUNT_SID')
        if not re.fullmatch(r'AC[a-fA-F0-9]{32}',sid):raise ValueError('Invalid account SID')
        get('https://api.twilio.com/2010-04-01/Accounts/'+sid+'.json',{},auth=(sid,env('TWILIO_AUTH_TOKEN')))
    return {
        'stripe_prices':probe(('STRIPE_SECRET_KEY','STRIPE_MONTHLY_PRICE_ID','STRIPE_CINEMA_CLIP_PRICE_ID'),stripe_prices),
        'openai_text':probe(('OPENAI_API_KEY','OPENAI_MODEL'),lambda:openai_model('OPENAI_MODEL')),
        'openai_image':probe(('OPENAI_API_KEY','OPENAI_IMAGE_MODEL'),lambda:openai_model('OPENAI_IMAGE_MODEL')),
        'storage_bucket':probe(('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),r2),
        'elevenlabs':probe(('ELEVENLABS_API_KEY',),lambda:get('https://api.elevenlabs.io/v1/models',{'xi-api-key':env('ELEVENLABS_API_KEY')})),
        'fal_usage':probe(('FAL_KEY',),lambda:get('https://api.fal.ai/v1/models/usage',film_providers.fal_headers())),
        'runway':probe(('RUNWAY_API_KEY',),lambda:get('https://api.dev.runwayml.com/v1/organization',film_providers.runway_headers())),
        'resend':probe(('RESEND_API_KEY',),lambda:get('https://api.resend.com/domains',{'Authorization':'Bearer '+env('RESEND_API_KEY')})),
        'sendgrid':probe(('SENDGRID_API_KEY',),lambda:get('https://api.sendgrid.com/v3/scopes',{'Authorization':'Bearer '+env('SENDGRID_API_KEY')})),
        'twilio':probe(('TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN'),twilio),
        'note':'Metadata access is not a generation, write, delivery, or payment test. Restricted keys may lack metadata permission.'
    }
if __name__=='__main__':print(json.dumps(inspect(),indent=2))

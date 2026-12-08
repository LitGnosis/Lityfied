"""Owner-only, zero paid-provider calls. Reports configuration presence, never values."""
import json,shutil
from urllib.parse import urlsplit
from app.core import env,flag,db
from app.queue_signal import connection

REQUIREMENTS={
 'account_email':('TOKEN_PEPPER','RESEND_API_KEY','MAIL_FROM'),
 'openai_assistant':('OPENAI_API_KEY','OPENAI_MODEL'),
 'ai_images':('OPENAI_API_KEY','OPENAI_IMAGE_MODEL'),
 'fal_video':('FAL_KEY',),
 'stock_narration':('ELEVENLABS_API_KEY','CREATIVE_STOCK_VOICE_ID'),
 'media_storage':('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
 'stripe_checkout':('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_CINEMA_CLIP_PRICE_ID','STRIPE_MONTHLY_PRICE_ID'),
 'feature_film_checkout':('STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_CINEMA_120_PRICE_ID'),
 'trends':('YOUTUBE_DATA_API_KEY',),
 'licensed_music':('CREATIVE_LICENSED_MUSIC_KEY',)
}
def inspect():
    checks={k:{'configured':all(env(x).strip() for x in v),'missing':[x for x in v if not env(x).strip()]} for k,v in REQUIREMENTS.items()}
    result={'configuration':checks,'release_flags':{k:flag(k) for k in ('FILM_ENABLED','CLIP_SALES_ENABLED','CREATIVE_ENABLED','FILM_SALES_ENABLED','GALLERY_ENABLED')},'ffmpeg_available':bool(shutil.which('ffmpeg') and shutil.which('ffprobe'))}
    u=urlsplit(env('PUBLIC_BASE_URL'));result['https_origin_configured']=u.scheme=='https' and bool(u.hostname) and u.path in ('','/') and not bool(u.username or u.password or u.query or u.fragment)
    try:
        with db() as c:
            for table in ('workspaces','clip_accounts','clip_sessions','creative_jobs','creative_gallery','films','film_shots','billing_inbox','cinema_credit_ledger'):
                c.execute('SELECT 1 FROM '+table+' LIMIT 1')
        result['database_schema']='pass'
    except Exception:result['database_schema']='fail'
    r=None
    try:
        r=connection();result['redis']='pass' if r and r.ping() else 'fail'
    except Exception:result['redis']='fail'
    finally:
        if r:r.close()
    result['note']='Configuration presence is not authentication. No provider requests, purchases, renders or secrets are emitted.'
    return result
if __name__=='__main__':print(json.dumps(inspect(),indent=2))

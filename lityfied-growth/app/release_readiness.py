"""Public capability-level configuration status; never emits credentials or values.
No external network calls. Configuration presence is not provider authentication.
"""
from app.core import env

GROUPS={
    'accounts':('RESEND_API_KEY','MAIL_FROM','TOKEN_PEPPER'),
    'membership':('STRIPE_SECRET_KEY','STRIPE_MONTHLY_PRICE_ID','STRIPE_WEBHOOK_SECRET'),
    'credits':('STRIPE_SECRET_KEY','STRIPE_CINEMA_CLIP_PRICE_ID','STRIPE_WEBHOOK_SECRET'),
    'text':('OPENAI_API_KEY','OPENAI_MODEL'),
    'images':('OPENAI_API_KEY','OPENAI_IMAGE_MODEL'),
    'media_storage':('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
    'video_music':('FAL_KEY',),
    'narration':('ELEVENLABS_API_KEY','CREATIVE_STOCK_VOICE_ID'),
    'firefly':('ADOBE_CLIENT_ID','ADOBE_CLIENT_SECRET','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'),
    'trends':('YOUTUBE_DATA_API_KEY',),
}
def configured():
    return {name:all(env(k).strip() for k in keys) for name,keys in GROUPS.items()}

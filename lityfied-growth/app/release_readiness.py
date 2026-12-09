"""Configuration presence only, never returns credentials."""
from app.core import env,flag
from app.providers import image,audio,video
from app.film_storage import configured as storage_ready
def configured():
    from app.native_audio import available as native
    return {'accounts':all(env(k) for k in ('RESEND_API_KEY','MAIL_FROM','TOKEN_PEPPER')),
      'text':all(env(k) for k in ('OPENAI_API_KEY','OPENAI_MODEL')),
      'images':image.available(),'media_storage':storage_ready(),'video':video.available(),
      'music':audio.music_available(),'narration':audio.available(),'native_audio':native(),
      'social_publishing':flag('SOCIAL_PUBLISH_ENABLED') and bool((env('SOCIAL_PUBLISH_WEBHOOK_URL') or env('SOCIAL_WEBHOOK_URL')) and env('SOCIAL_WEBHOOK_SECRET') and env('SOCIAL_PUBLISH_WORKSPACE_ID') and env('SOCIAL_WEBHOOK_HOSTS')),
      'trends':bool(env('YOUTUBE_DATA_API_KEY'))}

GROUPS={k:() for k in ('accounts','text','images','media_storage','video','music','narration','native_audio','social_publishing','trends')}

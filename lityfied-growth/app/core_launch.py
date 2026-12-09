"""Operator-verified GPU core release. Preserve existing independent free tools."""
from fastapi import HTTPException
from app.core import env,flag
from app import prepayment
TOOLS=('photo','video','voice','lip_sync','music')
def selections(name):
    return set(env(name).lower().replace(' ','').split(','))&set(TOOLS)
def approved(kind):
    return kind in selections('CORE_VERIFIED_TOOLS')
def permitted(kind,w=None):
    return kind in TOOLS and (approved(kind) or (kind in selections('CORE_PILOT_TOOLS') and prepayment.mode() and (w is None or prepayment.invited(w))))
def configured(kind):
    from app import film_storage,advanced_media
    from app.providers import image,audio,video
    from app.runpod_budget import ready
    if not film_storage.configured() or not env('S3_ENDPOINT') or flag('S3_PUBLIC_MEDIA_ENABLED') or not ready():return False
    if kind in ('music','lip_sync'):return advanced_media.enabled(kind)
    if kind=='photo':return env('IMAGE_PROVIDER').lower()=='runpod' and image.available()
    if kind=='voice':return audio.mode()=='runpod' and audio.available()
    if kind=='video':return flag('FILM_ENABLED') and video.mode()=='runpod' and audio.mode()=='runpod' and env('IMAGE_PROVIDER').lower()=='runpod' and image.available() and audio.available() and video.available()
    return False
def catalog(w=None):
    return {k:{'released':approved(k) and configured(k),'can_generate':bool(w and prepayment.can_generate(w) and permitted(k,w) and configured(k))} for k in TOOLS}
def require(kind,w=None):
    if not permitted(kind,w) or not configured(kind):raise HTTPException(503,'This generation service has not passed release verification')
def advanced_units(kind,seconds=30):
    if kind=='lip_sync':return 2
    if kind=='music':return max(2,(seconds+29)//30+1)
    raise ValueError('Unknown advanced tool')
def checkout_ready():
    return flag('CORE_CHECKOUT_READY') and all(approved(k) and configured(k) for k in TOOLS)

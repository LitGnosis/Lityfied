"""Fixed retail SKU and estimated cost ceiling. Not a provider invoice guarantee."""
from decimal import Decimal, ROUND_CEILING
from fastapi import HTTPException
from app.core import env,flag

SKU='cinema_120'
RETAIL_CENTS=69900
UNITS=1440 # one unit = five seconds of film, not a marketing credit
HEYGEN='heygen/heygen-video/image-to-video'
LONGCAT='fal-ai/longcat-video/distilled/image-to-video/720p'
FAL_ENDPOINTS={'heygen':HEYGEN,'longcat':LONGCAT}

def engine():
    name=env('FILM_ENGINE','custom')
    if name not in ('custom','heygen','longcat','runway') or (name!='custom' and not flag('LEGACY_MEDIA_PROVIDERS_ENABLED')):
        raise HTTPException(503,'Unsupported cinema engine')
    return name

def split_seconds(seconds,mode):
    if not isinstance(seconds,int) or seconds<5 or seconds>7200 or seconds%5:
        raise HTTPException(422,'Duration must be 5–7200 seconds, divisible by 5')
    size=15 if mode=='heygen' else 5
    return [min(size,seconds-i) for i in range(0,seconds,size)]

def estimate(seconds,mode):
    clips=split_seconds(seconds,mode)
    # These allowances are estimates, not a verified OpenAI/ElevenLabs rate.
    # LongCat uses 162 generated frames at 30 fps: 5.4 billed seconds.
    raw={'heygen':Decimal('0.02')*seconds,
         'longcat':Decimal('0.01')*Decimal('5.4')*len(clips),
         'runway':Decimal('0.05')*seconds,'custom':Decimal(env('VIDEO_ESTIMATED_USD_PER_SECOND','0.05'))*seconds}[mode]
    allowance=Decimal(env('FILM_ECONOMY_PLAN_IMAGE_ALLOWANCE_USD','0.03') if mode=='longcat' else env('FILM_PLAN_IMAGE_ALLOWANCE_USD','0.05'))
    voice=Decimal(env('FILM_VOICE_ALLOWANCE_USD','0.02')) if mode!='heygen' and (mode!='custom' or env('VIDEO_PROVIDER_NATIVE_AUDIO','true').lower()!='true') else Decimal(0)
    other=Decimal(env('FILM_OTHER_ALLOWANCE_USD','32'))*Decimal(seconds)/Decimal(7200)
    if min(raw,allowance,voice,other)<0: raise HTTPException(503,'Invalid cost configuration')
    total=raw+(allowance+voice)*len(clips)+other
    return {'seconds':seconds,'engine':mode,'clips':len(clips),'credits':seconds//5,
            'estimated_video_cents':int((raw*100).to_integral_value(rounding=ROUND_CEILING)),
            'estimated_cost_cents':int((total*100).to_integral_value(rounding=ROUND_CEILING)),
            'retail_feature_cents':RETAIL_CENTS,'audio':'native' if mode=='heygen' or (mode=='custom' and env('VIDEO_PROVIDER_NATIVE_AUDIO','true').lower()=='true') else 'narration',
            'resolution':'1280x720'}

def quote(seconds,mode=None):
    mode=mode or engine()
    result=estimate(seconds,mode)
    cap=int(env('FILM_MAX_SECONDS','30'))
    budget=int(env('FILM_ESTIMATED_BUDGET_CENTS','20000'))
    if not flag('FILM_ENABLED') or not 5<=cap<=7200 or budget<1:
        raise HTTPException(503,'Film generation disabled or not configured')
    if seconds>cap: raise HTTPException(422,'Duration exceeds verified release limit')
    # Scale the feature budget to the requested duration (round up).
    budget_seconds=min(7200,((seconds+14)//15)*15) if mode=='heygen' else seconds
    if result['estimated_cost_cents']>(budget*budget_seconds+7199)//7200:
        raise HTTPException(409,'Estimated provider cost exceeds production budget')
    return result

def sale_ready():
    if not flag('FILM_SALES_ENABLED') or not flag('FILM_ENABLED') or int(env('FILM_MAX_SECONDS','30'))!=7200:
        raise HTTPException(503,'Feature film sales are not enabled')
    q=quote(7200)
    if q['engine']=='custom':
        from app.providers import image,video
        from app.film_storage import configured
        if not (image.available() and video.available() and configured()):raise HTTPException(503,'Configured media providers unavailable')
        return
    if q['engine'] not in FAL_ENDPOINTS:
        raise HTTPException(503,'Premium Runway is not available at the standard feature price')
    required=['FAL_KEY','OPENAI_API_KEY','OPENAI_MODEL','OPENAI_IMAGE_MODEL','S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY']
    if q['engine']=='longcat': required+=['ELEVENLABS_API_KEY','ELEVENLABS_VOICE_ID']
    if any(not env(k) for k in required): raise HTTPException(503,'Cinema provider configuration incomplete')
    from app.film_providers import check_fal_price,HEYGEN_REFERENCE
    try:
        check_fal_price(q['engine'])
        if q['engine']=='heygen' and flag('FILM_REFERENCE_VIDEO_ENABLED'):
            check_fal_price('heygen',HEYGEN_REFERENCE)
    except Exception: raise HTTPException(503,'Current provider price cannot be verified') from None

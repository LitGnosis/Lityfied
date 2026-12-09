"""Email-verified, cookie-authenticated, deliberately bounded single-shot pilot."""
import hmac, secrets
from pathlib import Path
from uuid import UUID
from urllib.parse import urlsplit
import httpx
from pydantic import BaseModel,EmailStr,Field
from fastapi import APIRouter,HTTPException,Request,Response,Depends
from fastapi.responses import HTMLResponse
from app.core import db,env,flag,digest,rate
from app import billing,films,cinema_economics
from app.director_styles import VisualStyle

router=APIRouter()
COOKIE='__Host-lityfied_clip'
class EmailInput(BaseModel):
    email:EmailStr
class CodeInput(EmailInput):
    code:str=Field(pattern=r'^[0-9]{8}$')
class Purchase(BaseModel):
    request_id:UUID
class ShotInput(BaseModel):
    request_id:UUID
    title:str=Field(min_length=1,max_length=120)
    shot:str=Field(min_length=8,max_length=1800)
    visual_style:VisualStyle='live_action'
    rights:bool=False

def origin():
    base=env('PUBLIC_BASE_URL').rstrip('/')
    u=urlsplit(base)
    if u.scheme!='https' or not u.hostname or u.path or u.username or u.password:
        raise HTTPException(503,'HTTPS public origin is not configured')
    return base

def require_origin(request:Request):
    if request.headers.get('origin')!=origin():
        raise HTTPException(403,'Invalid request origin')
    if request.headers.get('content-type','').split(';')[0]!='application/json':
        raise HTTPException(415,'JSON required')

def clip_ready():
    from app.providers import image,video
    from app.film_storage import configured
    if not flag('CLIP_SALES_ENABLED') or not flag('PAID_CHECKOUT_ENABLED') or not flag('FILM_ENABLED') or flag('FILM_SALES_ENABLED') or cinema_economics.engine()!='custom' or int(env('FILM_MAX_SECONDS','30'))!=5:
        raise HTTPException(503,'Single-clip sales disabled')
    if not (image.available() and video.available() and configured()):raise HTTPException(503,'Media configuration incomplete')
    needed=['OPENAI_API_KEY','OPENAI_MODEL','RESEND_API_KEY','MAIL_FROM','STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_CINEMA_CLIP_PRICE_ID']
    if any(not env(k) for k in needed):raise HTTPException(503,'Sales configuration incomplete')
    if not 1<=int(env('CLIP_DAILY_ACCOUNT_LIMIT','3'))<=10 or not 1<=int(env('CLIP_DAILY_GLOBAL_LIMIT','20'))<=100:raise HTTPException(503,'Invalid pilot limits')
    cinema_economics.quote(5)

def session(request:Request):
    token=request.cookies.get(COOKIE,'')
    if len(token)<32 or len(token)>128: raise HTTPException(401,'Sign in first')
    with db() as c:
        w=c.execute('SELECT w.* FROM clip_sessions s JOIN workspaces w ON w.id=s.workspace_id WHERE s.digest=%s AND s.expires_at>now()',(digest('clip-session:'+token),)).fetchone()
    if not w: raise HTTPException(401,'Sign in again')
    return w

def login_available():
    from app.prepayment import mode
    return (flag('ACCOUNT_LOGIN_ENABLED') or mode()) and bool(env('RESEND_API_KEY') and env('MAIL_FROM')) and len(env('TOKEN_PEPPER'))>=32

def login_enabled():
    if not login_available():
        raise HTTPException(503,'Clip accounts are not open yet')

@router.get('/clip',response_class=HTMLResponse)
def clip_page():
    return Path('web/clip.html').read_text()

@router.get('/v1/clip/availability')
def availability():
    try: clip_ready()
    except HTTPException: return {'available':False,'membership_open':flag('MEMBERSHIP_SALES_ENABLED') and flag('PAID_CHECKOUT_ENABLED'),'login_open':login_available()}
    return {'available':True,'membership_open':flag('MEMBERSHIP_SALES_ENABLED') and flag('PAID_CHECKOUT_ENABLED'),'login_open':login_available(),'seconds':5,'price_cents':100,'daily_limit':int(env('CLIP_DAILY_ACCOUNT_LIMIT','3'))}

@router.post('/v1/clip/code')
def code(body:EmailInput,request:Request):
    require_origin(request);login_enabled()
    email=str(body.email).casefold()
    value=f'{secrets.randbelow(100000000):08d}'
    with db() as c:
        allowed=rate(c,'clip-code-global',30,3600) and rate(c,'clip-code:'+digest(email),3,900)
        if allowed:
            c.execute("INSERT INTO clip_login_codes(email,challenge,expires_at) VALUES(%s,%s,now()+interval '10 minutes') ON CONFLICT(email) DO UPDATE SET challenge=excluded.challenge,expires_at=excluded.expires_at",(email,digest('clip-code:'+email+':'+value)))
    if not allowed:raise HTTPException(429,'Too many sign-in requests; try again later')
    try:
        with httpx.Client(timeout=15,follow_redirects=False,trust_env=False) as client:
            r=client.post('https://api.resend.com/emails',headers={'Authorization':'Bearer '+env('RESEND_API_KEY')},json={'from':env('MAIL_FROM'),'to':[email],'subject':'Your Lityfied sign-in code','text':f'Your Lityfied code is {value}. It expires in 10 minutes. If you did not request it, ignore this email.'})
            r.raise_for_status()
    except httpx.HTTPError:raise HTTPException(503,'Email could not be sent') from None
    return {'sent':True}

@router.post('/v1/clip/signin')
def signin(body:CodeInput,request:Request,response:Response):
    require_origin(request);login_enabled()
    email=str(body.email).casefold();token=secrets.token_urlsafe(40);valid=False;allowed=False
    with db() as c:
        allowed=rate(c,'clip-verify-global',300,900) and rate(c,'clip-verify:'+digest(email),8,900)
        if allowed:
            code=c.execute('SELECT challenge FROM clip_login_codes WHERE email=%s AND expires_at>now() FOR UPDATE',(email,)).fetchone()
            valid=bool(code and hmac.compare_digest(code['challenge'],digest('clip-code:'+email+':'+body.code)))
            if valid:
                c.execute('DELETE FROM clip_login_codes WHERE email=%s',(email,))
                c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s,0))',('clip-account:'+email,))
                a=c.execute('SELECT workspace_id FROM clip_accounts WHERE email=%s',(email,)).fetchone()
                if not a:
                    a=c.execute("INSERT INTO workspaces(name,owner_email) VALUES('Cinema clip account',%s) RETURNING id AS workspace_id",(email,)).fetchone()
                    c.execute('INSERT INTO clip_accounts(email,workspace_id) VALUES(%s,%s)',(email,a['workspace_id']))
                from app.prepayment import grant
                w=c.execute('SELECT * FROM workspaces WHERE id=%s FOR UPDATE',(a['workspace_id'],)).fetchone()
                grant(c,w)
                c.execute('DELETE FROM clip_sessions WHERE expires_at<=now()')
                c.execute("INSERT INTO clip_sessions(digest,workspace_id,expires_at) VALUES(%s,%s,now()+interval '7 days')",(digest('clip-session:'+token),a['workspace_id']))
    if not allowed:raise HTTPException(429,'Too many attempts; try again later')
    if not valid:raise HTTPException(401,'Invalid or expired code')
    response.set_cookie(COOKIE,token,max_age=604800,secure=True,httponly=True,samesite='lax',path='/')
    return {'signed_in':True}

@router.post('/v1/clip/signout')
def signout(request:Request,response:Response,w=Depends(session)):
    require_origin(request)
    with db() as c:c.execute('DELETE FROM clip_sessions WHERE digest=%s',(digest('clip-session:'+request.cookies[COOKIE]),))
    response.delete_cookie(COOKIE,secure=True,httponly=True,samesite='lax',path='/')
    return {'signed_out':True}

@router.get('/v1/clip/account')
def account(w=Depends(session)):
    with db() as c:
        n=billing.balance(c,w['id'],True)
        recent=c.execute('SELECT id,title,state,created_at FROM films WHERE workspace_id=%s ORDER BY created_at DESC LIMIT 30',(w['id'],)).fetchall()
        pending=c.execute("SELECT id FROM billing_orders WHERE workspace_id=%s AND sku='cinema_clip' AND state='open' ORDER BY created_at DESC LIMIT 1",(w['id'],)).fetchone()
    return {'email':w['owner_email'],'credits':n,'billing_hold':w['billing_hold'],'clips':recent,'pending_order':pending['id'] if pending else None}

@router.post('/v1/clip/checkout')
def checkout(body:Purchase,request:Request,w=Depends(session)):
    require_origin(request);clip_ready()
    return billing.checkout(w,body.request_id,'cinema_clip')

@router.post('/v1/clip/generate',status_code=202)
def generate(body:ShotInput,request:Request,w=Depends(session)):
    require_origin(request);clip_ready()
    if not body.rights:raise HTTPException(422,'Confirm rights and consent; no unauthorized real-person likeness or cloned voice')
    with db() as c:allowed=rate(c,'clip-moderation:'+str(w['id']),8,900) and rate(c,'clip-moderation-global',50,3600)
    if not allowed:raise HTTPException(429,'Moderation limit reached')
    from app.creative import moderate
    moderate(body.title+'\n'+body.shot)
    return films.create(w,films.FilmRequest(request_id=body.request_id,title=body.title,script=body.shot,style='Cinematic',visual_style=body.visual_style,seconds=5,max_credits=1))

@router.get('/v1/clip/{fid}/download')
def download(fid:UUID,w=Depends(session)):
    from app.film_storage import signed
    with db() as c:
        f=c.execute("SELECT output_key FROM films WHERE workspace_id=%s AND id=%s AND state='complete'",(w['id'],fid)).fetchone()
    if not f:raise HTTPException(404,'Completed clip not found')
    from app.film_storage import delivery_url
    return {'url':delivery_url(f['output_key'])}

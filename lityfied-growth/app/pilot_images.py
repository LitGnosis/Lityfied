"""Bounded private image outputs for the owner pilot when S3 is not configured."""
from app.core import db,env,flag
from app.prepayment import mode
MAX_ASSET=8_000_000
MAX_TOTAL=32_000_000
S3_KEYS=('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY')
def available():
    return mode() and flag('PREPAYMENT_DB_IMAGES_ENABLED') and not all(env(k) for k in S3_KEYS)

def put(j,raw):
    if not available() or not raw.startswith(b'\xff\xd8') or not 0<len(raw)<=MAX_ASSET:
        raise ValueError('Image pilot storage unavailable or output too large')
    from app.prepayment import invited
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(761725355)')
        w=c.execute('SELECT * FROM workspaces WHERE id=%s',(j['workspace_id'],)).fetchone()
        if not w or not invited(w):raise ValueError('Image storage pilot requires an invitation')
        n=c.execute('SELECT coalesce(sum(octet_length(data)),0) AS n FROM pilot_images WHERE job_id<>%s',(j['id'],)).fetchone()['n']
        if n+len(raw)>MAX_TOTAL:raise ValueError('Pilot image storage quota reached')
        c.execute('INSERT INTO pilot_images(job_id,workspace_id,data) VALUES(%s,%s,%s) ON CONFLICT(job_id) DO NOTHING',(j['id'],j['workspace_id'],raw))

def get(jid,wid):
    with db() as c:
        r=c.execute('SELECT data FROM pilot_images WHERE job_id=%s AND workspace_id=%s',(jid,wid)).fetchone()
    return bytes(r['data']) if r else None

"""Private, size-capped owner audio pilot; no public storage URLs."""
from app.core import db
from app.prepayment import invited
ALLOWED={'voice.mp3':'audio/mpeg','track.mp3':'audio/mpeg','captions.srt':'application/x-subrip'}
def put(j,outputs):
    if not outputs or any(k not in ALLOWED or not 0<len(v)<=8_000_000 for k,v in outputs.items()):raise ValueError('Invalid native asset')
    with db() as c:
        c.execute('SELECT pg_advisory_xact_lock(761725356)')
        w=c.execute('SELECT * FROM workspaces WHERE id=%s',(j['workspace_id'],)).fetchone()
        if not w or not invited(w):raise ValueError('Owner invitation required')
        n=c.execute('SELECT coalesce(sum(octet_length(data)),0) AS n FROM native_assets WHERE job_id<>%s',(j['id'],)).fetchone()['n']
        if n+sum(map(len,outputs.values()))>64_000_000:raise ValueError('Native asset quota reached')
        for k,v in outputs.items():
            c.execute('INSERT INTO native_assets(job_id,workspace_id,name,data) VALUES(%s,%s,%s,%s) ON CONFLICT(job_id,name) DO NOTHING',(j['id'],j['workspace_id'],k,v))
def get(jid,wid,name):
    if name not in ALLOWED:return None
    with db() as c:
        r=c.execute('SELECT data FROM native_assets WHERE job_id=%s AND workspace_id=%s AND name=%s',(jid,wid,name)).fetchone()
    return bytes(r['data']) if r else None

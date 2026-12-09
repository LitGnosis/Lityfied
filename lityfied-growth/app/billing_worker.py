import logging,time
from app.queue_signal import wait
from app.core import db
from app.billing import process_event
logging.basicConfig(level=logging.INFO)

def run():
    while True:
        try:
            with db() as c:
                e=c.execute("SELECT * FROM billing_inbox WHERE state='queued' AND next_at<=now() ORDER BY next_at FOR UPDATE SKIP LOCKED LIMIT 1").fetchone()
                if e:
                    try:
                        with c.transaction(): process_event(c,e)
                    except Exception as exc:
                        c.execute("UPDATE billing_inbox SET attempts=attempts+1,next_at=now()+%s*interval '1 second',last_error=%s WHERE id=%s",(min(3600,2**min(e['attempts']+1,12)*5),type(exc).__name__,e['id']))
                        logging.warning('Billing event retry: %s',e['id'])
                    else:
                        c.execute("UPDATE billing_inbox SET state='done',last_error=NULL WHERE id=%s",(e['id'],))
            if not e: wait('billing')
        except Exception: logging.error('Billing worker unavailable'); time.sleep(5)

if __name__=='__main__':
    from app.startup import migrate
    migrate()
    run()

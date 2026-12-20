#!/usr/bin/env python3
"""Optional local-only dispatch of individually approved exact MIME drafts."""
import argparse
import csv
import datetime as dt
from email import policy
from email.parser import BytesParser
import hashlib
import json
import os
from pathlib import Path
import re
import smtplib
import ssl
import sys
import time
from zoneinfo import ZoneInfo

ADDRESS = re.compile(r"[A-Za-z0-9.!#$%&'*+/=?^_\x60{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+\Z")
LOCK = ".dispatch-lock"
SENDER_EMAIL = os.getenv("SMTP_FROM", "joey@outreach.litgnosis.com")
REPLY_TO = "LitGnosisLLC@gmail.com"

def write_private(path, text):
    tmp=path.with_suffix(path.suffix+".tmp")
    tmp.write_text(text,encoding="utf-8")
    tmp.replace(path)

def private_file(path):
    if path.is_symlink() or not path.is_file() or path.stat().st_mode & 0o077:
        raise ValueError("input must be a private regular file with mode 0600")
    return path.read_bytes()

def due_slot(now):
    day=now.date()
    if now.hour<11:
        day-=dt.timedelta(days=1)
        hour=23
    else:
        hour=23 if now.hour>=23 else 11
    return f"{day.isoformat()}@{hour:02d}:00"

def qualify(path, approval, sender, now, suppressed):
    raw=private_file(path)
    checksum=hashlib.sha256(raw).hexdigest()
    if checksum != approval.get("sha256"):
        raise ValueError("draft changed after approval")
    m=BytesParser(policy=policy.SMTP).parsebytes(raw)
    if m.defects or m.is_multipart() or m.get_content_type()!='text/plain':
        raise ValueError("only exact, plain-text MIME drafts are eligible")
    if any(m.get(h) is not None for h in ('Cc','Bcc','Resent-To','Resent-Cc','Resent-Bcc','Sender')):
        raise ValueError("extra recipient or sender headers are not allowed")
    if any(len(m.get_all(key,[]))!=1 for key in ('To','From','Subject','Message-ID','Date','Reply-To')):
        raise ValueError("exact draft needs From, To, Reply-To, Subject, Date and a unique Message-ID")
    if len(m['Reply-To'].addresses)!=1 or m['Reply-To'].addresses[0].addr_spec.casefold()!=REPLY_TO.casefold():
        raise ValueError("unapproved reply-to")
    recipients=m['To'].addresses
    if len(recipients)!=1 or len(m['From'].addresses)!=1:
        raise ValueError("one exact sender and one recipient required")
    to=recipients[0].addr_spec
    if not ADDRESS.fullmatch(to) or to!=approval.get('to') or to.casefold() in suppressed:
        raise ValueError("recipient mismatch or suppression")
    if to.rsplit('@',1)[1].casefold().endswith(('.gov','.edu','.us')):
        raise ValueError("recipient excluded from this program")
    if m['From'].addresses[0].addr_spec.casefold()!=sender.casefold():
        raise ValueError("unapproved sender")
    expires=dt.datetime.fromisoformat(approval['expires_at'])
    if expires.utcoffset() is None or not 0<(expires-now).total_seconds()<=14*86400:
        raise ValueError("approval expired or not fresh")
    if approval.get('jurisdiction_checked') is not True or approval.get('history_checked') is not True:
        raise ValueError("individually approved records must include route and history checks")
    body=m.get_content()
    if approval.get('verified_postal_address','').strip() not in body or len(approval.get('verified_postal_address','').strip())<12:
        raise ValueError("reviewed postal address must be present in the exact message")
    if approval.get('opt_out_line','').strip() not in body or len(approval.get('opt_out_line','').strip())<15:
        raise ValueError("reviewed opt-out must be present in the exact message")
    return checksum,m,to

def run(args):
    os.umask(0o077)
    if os.environ.get('GITHUB_ACTIONS','').lower()=='true':
        raise ValueError("private send must never run in public GitHub Actions")
    if args.data_dir.is_symlink():
        raise ValueError("private data directory cannot be a symbolic link")
    root=args.data_dir.resolve()
    if not root.is_dir() or root.stat().st_mode&0o077:
        raise ValueError("private data directory with mode 0700 required")
    for p in (root,*root.parents):
        marker=p/'.git'
        if marker.is_file() or marker.is_symlink() or (marker.is_dir() and (marker/'HEAD').is_file()):
            raise ValueError("private data must be outside Git")
    if root.is_symlink():
        raise ValueError("private data directory cannot be a symbolic link")
    outbox=root/'outbox_drafts'
    if outbox.is_symlink() or not outbox.is_dir() or outbox.stat().st_mode&0o077:
        raise ValueError("private outbox directory with mode 0700 required")
    approved=json.loads(private_file(root/'owner_approved.json'))
    if not isinstance(approved,list) or len(approved)>250:
        raise ValueError("invalid approval queue")
    sup=root/'suppressed_emails.txt'
    suppressed={line.split('#',1)[0].strip().casefold() for line in private_file(sup).decode().splitlines()} if sup.exists() else set()
    sender=SENDER_EMAIL.strip()
    if not ADDRESS.fullmatch(sender) or sender.rsplit('@',1)[1].casefold()!='outreach.litgnosis.com':
        raise ValueError("SMTP_FROM must be an authorized dedicated outreach sender")
    now=dt.datetime.now(ZoneInfo('America/Chicago'))
    slot=due_slot(now)
    journal=root/'sent_journal.json'
    lock=root/LOCK
    lock.mkdir(mode=0o700)
    try:
        records=json.loads(private_file(journal)) if journal.exists() else {}
        allowed=set()
        q=[]
        for a in approved:
            name=a.get('file','')
            if not re.fullmatch(r'[A-Za-z0-9_.-]{1,110}\.eml',name) or name in allowed:
                raise ValueError("approval needs a unique safe .eml file")
            allowed.add(name)
            if any(r.get('file')==name or r.get('to','').casefold()==a.get('to','').casefold() for r in records.values()):
                continue
            h,m,to=qualify(outbox/name,a,sender,now,suppressed)
            if h in records or any(item[2].casefold()==to.casefold() for item in q):
                continue
            q.append((h,m,to,name))
        remaining=max(0,15-sum(r.get('slot')==slot for r in records.values()))
        q=q[:remaining]
        if not args.dispatch:
            print(json.dumps({'ready_for_reviewed_dispatch':len(q),'sent':0}))
            return
        if os.environ.get('ENABLE_AUTO_SEND','').lower()!='true':
            raise ValueError("ENABLE_AUTO_SEND=true and explicit --dispatch are required")
        if os.environ.get('SMTP_DOMAIN_AUTH_VERIFIED')!='true':
            raise ValueError("Verify provider domain authentication before sending")
        host,user,password=[os.environ.get(k,'') for k in ('SMTP_HOST','SMTP_USER','SMTP_PASS')]
        if not re.fullmatch(r'[A-Za-z0-9.-]+',host) or not user or not password:
            raise ValueError("SMTP credentials must be set privately")
        if not q:
            print(json.dumps({'ready_for_reviewed_dispatch':0,'sent':0}))
            return
        ctx=ssl.create_default_context()
        count=0
        with smtplib.SMTP(host,587,timeout=20) as smtp:
            smtp.ehlo()
            smtp.starttls(context=ctx)
            smtp.ehlo()
            smtp.login(user,password)
            for i,(h,m,to,name) in enumerate(q):
                records[h]={'slot':slot,'status':'ATTEMPT_UNCONFIRMED','file':name,'to':to,'message_id':str(m['Message-ID']),'timestamp':now.isoformat()}
                write_private(journal,json.dumps(records,ensure_ascii=False,indent=2)+'\n')
                try:
                    refused=smtp.sendmail(sender,[to],m.as_bytes(policy=policy.SMTP))
                    if refused: break
                except (OSError,smtplib.SMTPException):
                    break # Never retry an uncertain attempt without manual reconciliation.
                records[h]['status']='SENT'
                write_private(journal,json.dumps(records,ensure_ascii=False,indent=2)+'\n')
                db=root/'leads_database.csv'
                if db.exists():
                    import io
                    reader=csv.DictReader(io.StringIO(private_file(db).decode()))
                    rows=list(reader)
                    for row in rows:
                        if row.get('contact_email','').casefold()==to.casefold() and row.get('pitch_subject')==str(m['Subject']):
                            row['status']='SENT'
                    out=io.StringIO(newline='')
                    writer=csv.DictWriter(out,fieldnames=reader.fieldnames)
                    writer.writeheader();writer.writerows(rows)
                    write_private(db,out.getvalue())
                count+=1
                if i+1<len(q): time.sleep(5)
        print(json.dumps({'selected':len(q),'smtp_accepted':count,'unconfirmed':int(count<len(q))}))
    finally:
        lock.rmdir()

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--data-dir',type=Path,required=True)
    parser.add_argument('--dispatch',action='store_true')
    try:
        run(parser.parse_args())
    except (ValueError,KeyError,OSError,smtplib.SMTPException):
        sys.exit('Private dispatch stopped: confirm approval records, permissions, sender and connection. No unapproved mail is sent.')

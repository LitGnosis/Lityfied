"""Operator review after watching the actual media and confirming rights."""
import argparse
from uuid import UUID
from app.core import db
p=argparse.ArgumentParser();p.add_argument('id',type=UUID);p.add_argument('decision',choices=['approved','rejected']);p.add_argument('--reviewed-media-and-rights',action='store_true');a=p.parse_args()
if a.decision=='approved' and not a.reviewed_media_and_rights:p.error('Watch the entire video and verify publication rights before approval')
with db() as c:
    r=c.execute("UPDATE creative_gallery SET state=%s WHERE job_id=%s AND state='pending' RETURNING job_id",(a.decision,a.id)).fetchone()
    if not r:p.error('Pending submission not found')
print(a.decision,r['job_id'])

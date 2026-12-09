"""Private S3 objects; no user-provided URLs, buckets or credentials."""
import hashlib
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
import boto3
from botocore.config import Config

MAX_IMAGE = 20_000_000
MAX_MEDIA = 100_000_000
KEY = re.compile(r"(?:films|unified|admin-live-verify|gpu-staging)/[A-Za-z0-9_./-]{1,450}\Z")


def valid_key(key):
    if not isinstance(key, str) or not KEY.fullmatch(key) or any(p in ('', '.', '..') for p in key.split('/')):
        raise ValueError('Invalid storage key')
    return key


def client():
    endpoint = os.environ['S3_ENDPOINT']
    p = urlsplit(endpoint)
    if p.scheme != 'https' or not p.hostname or p.username or p.password or p.query or p.fragment or p.path not in ('', '/'):
        raise ValueError('S3 endpoint must be a private-account HTTPS origin')
    return boto3.client('s3', endpoint_url=endpoint, region_name=os.getenv('S3_REGION', 'auto'),
        aws_access_key_id=os.environ['S3_ACCESS_KEY_ID'], aws_secret_access_key=os.environ['S3_SECRET_ACCESS_KEY'],
        config=Config(signature_version='s3v4', s3={'addressing_style':'path'}, connect_timeout=10, read_timeout=90,
                      retries={'mode':'standard','max_attempts':3}))


def download(key, path, limit=MAX_IMAGE):
    r = client().get_object(Bucket=os.environ['S3_BUCKET'], Key=valid_key(key))
    n = 0
    try:
        if not 0 < r['ContentLength'] <= limit: raise ValueError('Input too large or empty')
        with open(path, 'wb') as f:
            for block in iter(lambda: r['Body'].read(1024*1024), b''):
                n += len(block)
                if n > limit: raise ValueError('Input too large')
                f.write(block)
        if n != r['ContentLength']: raise ValueError('Incomplete input')
    finally:
        r['Body'].close()


def upload(key, path, mime):
    path = Path(path)
    size = path.stat().st_size
    if not 0 < size <= MAX_MEDIA: raise ValueError('Output too large or empty')
    with path.open('rb') as f: sha = hashlib.file_digest(f, 'sha256').hexdigest()
    c = client(); bucket = os.environ['S3_BUCKET']; key = valid_key(key)
    c.upload_file(str(path), bucket, key, ExtraArgs={'ContentType':mime, 'Metadata':{'sha256':sha}})
    head = c.head_object(Bucket=bucket, Key=key)
    if head['ContentLength'] != size or head['Metadata'].get('sha256') != sha: raise ValueError('Storage verification failed')
    return {'key':key,'bytes':size,'sha256':sha,'mime':mime}

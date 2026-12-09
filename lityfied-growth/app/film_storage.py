import hmac,time
from datetime import timedelta
import boto3
from botocore.config import Config
from botocore.exceptions import ClientError
from app.core import env,digest,flag


def client():
    if not configured():raise RuntimeError('S3 credentials incomplete')
    from urllib.parse import urlsplit
    endpoint=env('S3_ENDPOINT') or env('S3_ENDPOINT_URL')
    if endpoint:
        p=urlsplit(endpoint)
        if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment:raise ValueError('Invalid S3 HTTPS endpoint')
    return boto3.client('s3',endpoint_url=env('S3_ENDPOINT') or env('S3_ENDPOINT_URL') or None,region_name=env('S3_REGION','us-east-1'),aws_access_key_id=env('S3_ACCESS_KEY_ID'),aws_secret_access_key=env('S3_SECRET_ACCESS_KEY'),config=Config(signature_version='s3v4',connect_timeout=10,read_timeout=60,retries={'max_attempts':4,'mode':'standard'},s3={'addressing_style':env('S3_ADDRESSING_STYLE','path')}))
def configured():return all(env(k).strip() for k in ('S3_BUCKET','S3_ACCESS_KEY_ID','S3_SECRET_ACCESS_KEY'))
def bucket(): return env('S3_BUCKET')
def key(film,ordinal,name): return f"films/{film['workspace_id']}/{film['id']}/{ordinal:04d}/{name}"
def put_bytes(k,data,content_type): client().put_object(Bucket=bucket(),Key=k,Body=data,ContentType=content_type)
def get_bytes(k):
    r=client().get_object(Bucket=bucket(),Key=k)
    try: return r['Body'].read()
    finally: r['Body'].close()
def exists(k):
    try: client().head_object(Bucket=bucket(),Key=k);return True
    except ClientError as exc:
        if exc.response['Error']['Code'] in ('404','NoSuchKey','NotFound'): return False
        raise

def upload(k,path,content_type='video/mp4'): client().upload_file(str(path),bucket(),k,ExtraArgs={'ContentType':content_type})
def download(k,path): client().download_file(bucket(),k,str(path))
def signed(k): return client().generate_presigned_url('get_object',Params={'Bucket':bucket(),'Key':k,'ResponseContentDisposition':'attachment'},ExpiresIn=900)
def delivery_url(k):
    # Explicit public delivery only. Never modify bucket ACLs.
    base=env('S3_PUBLIC_BASE_URL').rstrip('/')
    if flag('S3_PUBLIC_MEDIA_ENABLED') and base:
        from urllib.parse import quote,urlsplit
        p=urlsplit(base)
        if p.scheme!='https' or not p.hostname or p.username or p.password or p.query or p.fragment:raise ValueError('Invalid public media base')
        return base+'/'+quote(k,safe='/')
    return signed(k)

def completion_link(film):
    expiry=int((film['completed_at']+timedelta(days=7)).timestamp())
    token=digest(f"film-download:{film['id']}:{expiry}")
    return f"{env('PUBLIC_BASE_URL').rstrip('/')}/film-download/{film['id']}?expires={expiry}&token={token}"
def valid_link(fid,expires,token):
    return time.time()<expires<=time.time()+7*86400 and hmac.compare_digest(token,digest(f'film-download:{fid}:{expires}'))

import base64, json, hmac
from pydantic import BaseModel, EmailStr, Field, ValidationError
from fastapi import HTTPException
from app.core import db, env

class Identity(BaseModel):
    sub: str = Field(min_length=1, max_length=255)
    email: EmailStr
    email_verified: bool


def bridge_workspace(authorization: str, encoded: str):
    secret = env('GROWTH_BRIDGE_SECRET')
    if len(secret) < 32 or not hmac.compare_digest(authorization.encode(), ('Bridge '+secret).encode()):
        raise HTTPException(401, 'Invalid bridge credentials')
    if not encoded or len(encoded) > 4096:
        raise HTTPException(400, 'Invalid identity')
    try:
        data = base64.b64decode(encoded + '='*(-len(encoded)%4), altchars=b'-_', validate=True)
        identity = Identity.model_validate_json(data)
    except (ValueError, ValidationError):
        raise HTTPException(400, 'Invalid identity') from None
    if not identity.email_verified:
        raise HTTPException(403, 'Verify your email first')
    issuer = env('GROWTH_IDENTITY_ISSUER')
    if not issuer:
        raise HTTPException(503, 'Identity issuer not configured')
    with db() as c:
        # Serialize first sign-in for a subject, including across API instances.
        c.execute('SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))', (json.dumps([issuer,identity.sub]),))
        w = c.execute('''SELECT w.* FROM growth_identities i JOIN workspaces w ON w.id=i.workspace_id
                         WHERE i.issuer=%s AND i.subject=%s''', (issuer,identity.sub)).fetchone()
        if not w:
            w = c.execute('INSERT INTO workspaces(name,owner_email) VALUES(%s,%s) RETURNING *',
                          ('Personal workspace',str(identity.email))).fetchone()
            c.execute('INSERT INTO growth_identities(issuer,subject,workspace_id) VALUES(%s,%s,%s)',
                      (issuer,identity.sub,w['id']))
        return w

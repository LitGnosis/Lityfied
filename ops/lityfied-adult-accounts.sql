-- Additive invite-only adult account candidate. Apply ONLY to isolated approved QA DB first.
-- Do not apply to prior shared legacy auth, existing intake DB, or commerce DB.
BEGIN;
CREATE SCHEMA lityfied_adult;
REVOKE ALL ON SCHEMA lityfied_adult FROM PUBLIC;
CREATE TABLE lityfied_adult.accounts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email text UNIQUE NOT NULL CHECK(length(email)<=254),
 role text NOT NULL CHECK(role IN ('player','client','owner')),
 salt text NOT NULL CHECK(salt~'^[0-9a-f]{32}$'),
 verifier text NOT NULL CHECK(verifier~'^[0-9a-f]{64}$'),
 mfa_envelope text CHECK(mfa_envelope~'^[A-Za-z0-9_-]{64}$'),
 last_mfa_step bigint NOT NULL DEFAULT -1,
 CHECK(role<>'owner' OR mfa_envelope IS NOT NULL),
 adult_attested_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(),
 disabled_at timestamptz
);
CREATE TABLE lityfied_adult.invites(
 digest text PRIMARY KEY CHECK(digest~'^[0-9a-f]{64}$'),
 email text NOT NULL CHECK(length(email)<=254),
 role text NOT NULL CHECK(role IN ('player','client','owner')),
 purpose text NOT NULL DEFAULT 'activate' CHECK(purpose IN ('activate','recover')),
 mfa_envelope text CHECK(mfa_envelope~'^[A-Za-z0-9_-]{64}$'),
 CHECK(role<>'owner' OR mfa_envelope IS NOT NULL),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz
);
CREATE TABLE lityfied_adult.sessions(
 digest text PRIMARY KEY CHECK(digest~'^[0-9a-f]{64}$'), account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), last_seen timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL DEFAULT now()+interval '8 hours', revoked_at timestamptz
);
CREATE INDEX adult_session_account ON lityfied_adult.sessions(account_id);
CREATE TABLE lityfied_adult.buckets(key text PRIMARY KEY, count integer NOT NULL, expires_at timestamptz NOT NULL);
CREATE TABLE lityfied_adult.challenges(digest text PRIMARY KEY CHECK(digest~'^[0-9a-f]{64}$'), account_id uuid REFERENCES lityfied_adult.accounts ON DELETE CASCADE, expires_at timestamptz NOT NULL DEFAULT now()+interval '2 minutes');
CREATE TABLE lityfied_adult.deals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),client_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 state text NOT NULL DEFAULT 'inquiry_received' CHECK(state IN ('inquiry_received','proposal_ready','proposal_approved','in_production','delivery_ready','delivery_accepted')),
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE lityfied_adult.events(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,deal_id uuid NOT NULL REFERENCES lityfied_adult.deals ON DELETE CASCADE,
 actor uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE, prior_state text, next_state text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Defense in depth: private tables deny all non-owner rows even if privileges drift.
ALTER TABLE lityfied_adult.accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.invites ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_adult.events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_adult FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_adult FROM PUBLIC;
CREATE FUNCTION lityfied_adult.ready() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$ SELECT true $$;
CREATE FUNCTION lityfied_adult.allow_bucket(bucket text, cap integer, secs integer) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE used integer;
BEGIN
 INSERT INTO lityfied_adult.buckets AS b(key,count,expires_at)
 VALUES(bucket,1,now()+make_interval(secs=>secs))
 ON CONFLICT(key) DO UPDATE SET count=CASE WHEN b.expires_at<=now() THEN 1 ELSE LEAST(b.count+1,cap+1) END,
 expires_at=CASE WHEN b.expires_at<=now() THEN now()+make_interval(secs=>secs) ELSE b.expires_at END RETURNING count INTO used;
 RETURN used<=cap;
END $$;
CREATE FUNCTION lityfied_adult.begin_activation(attempt text, invite text, mail text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF attempt!~'^[0-9a-f]{64}$' OR invite!~'^[0-9a-f]{64}$' OR length(mail)>254 THEN RETURN false;END IF;
 IF NOT lityfied_adult.allow_bucket('activation-global',60,60) THEN RETURN false;END IF;
 IF NOT lityfied_adult.allow_bucket('activation:'||attempt,5,900) THEN RETURN false;END IF;
 RETURN EXISTS(SELECT 1 FROM lityfied_adult.invites i WHERE i.digest=invite AND i.email=mail AND i.consumed_at IS NULL AND i.expires_at>now());
END $$;
-- Invite issuance is an operator-only database action, never exposed to web.
CREATE FUNCTION lityfied_adult.claim_invite(invite text,mail text,new_salt text,new_verifier text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE iv lityfied_adult.invites%ROWTYPE; aid uuid;
BEGIN
 SELECT * INTO iv FROM lityfied_adult.invites i WHERE i.digest=invite AND i.email=mail AND i.consumed_at IS NULL AND i.expires_at>now() FOR UPDATE;
 IF NOT FOUND OR new_salt!~'^[0-9a-f]{32}$' OR new_verifier!~'^[0-9a-f]{64}$' THEN RETURN false;END IF;
 IF iv.purpose='activate' THEN
   INSERT INTO lityfied_adult.accounts(email,role,salt,verifier,mfa_envelope) VALUES(mail,iv.role,new_salt,new_verifier,iv.mfa_envelope) ON CONFLICT(email) DO NOTHING RETURNING id INTO aid;
 ELSE
   UPDATE lityfied_adult.accounts SET salt=new_salt,verifier=new_verifier,mfa_envelope=iv.mfa_envelope,last_mfa_step=-1 WHERE email=mail AND role=iv.role AND disabled_at IS NULL RETURNING id INTO aid;
   IF aid IS NOT NULL THEN UPDATE lityfied_adult.sessions SET revoked_at=now() WHERE account_id=aid AND revoked_at IS NULL;DELETE FROM lityfied_adult.challenges WHERE account_id=aid;END IF;
 END IF;
 IF aid IS NULL THEN RETURN false;END IF;
 UPDATE lityfied_adult.invites SET consumed_at=now() WHERE digest=invite;
 RETURN true;
END $$;
CREATE FUNCTION lityfied_adult.begin_login(mail text,attempt text,challenge text) RETURNS TABLE(salt text,allowed boolean,mfa_envelope text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid;stored_salt text;envelope text;
BEGIN
 IF attempt!~'^[0-9a-f]{64}$' OR challenge!~'^[0-9a-f]{64}$' OR length(mail)>254 THEN RETURN QUERY SELECT NULL::text,false,NULL::text;RETURN;END IF;
 IF NOT lityfied_adult.allow_bucket('login-global',90,60) OR NOT lityfied_adult.allow_bucket('login:'||attempt,5,900) THEN RETURN QUERY SELECT NULL::text,false,NULL::text;RETURN;END IF;
 SELECT a.id,a.salt,a.mfa_envelope INTO aid,stored_salt,envelope FROM lityfied_adult.accounts a WHERE a.email=mail AND a.disabled_at IS NULL;
 INSERT INTO lityfied_adult.challenges(digest,account_id) VALUES(challenge,aid);
 RETURN QUERY SELECT stored_salt,true,envelope;
END $$;
CREATE FUNCTION lityfied_adult.finish_login(challenge text,proof text,session_digest text,mfa_step bigint) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE aid uuid; arow lityfied_adult.accounts%ROWTYPE;
BEGIN
 IF proof!~'^[0-9a-f]{64}$' OR session_digest!~'^[0-9a-f]{64}$' THEN RETURN false;END IF;
 DELETE FROM lityfied_adult.challenges c WHERE c.digest=challenge AND c.expires_at>now() RETURNING c.account_id INTO aid;
 IF aid IS NULL THEN RETURN false; END IF;
 SELECT * INTO arow FROM lityfied_adult.accounts a WHERE a.id=aid AND a.disabled_at IS NULL AND a.verifier=proof FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF arow.role='owner' THEN
   IF mfa_step IS NULL OR mfa_step<=arow.last_mfa_step OR abs(mfa_step-floor(extract(epoch FROM now())/30))>1 THEN RETURN false;END IF;
   UPDATE lityfied_adult.accounts SET last_mfa_step=mfa_step WHERE id=aid;
 END IF;
 -- Bound active sessions per account; limit and revoke old sessions safely.
 UPDATE lityfied_adult.sessions SET revoked_at=now() WHERE digest IN (SELECT digest FROM lityfied_adult.sessions WHERE account_id=aid AND revoked_at IS NULL ORDER BY created_at DESC OFFSET 4);
 INSERT INTO lityfied_adult.sessions(digest,account_id) VALUES(session_digest,aid);
 RETURN true;
END $$;
-- Internal identity check, including idle/absolute expiry and administrative revocation.
CREATE FUNCTION lityfied_adult.identity(session_digest text) RETURNS TABLE(account_id uuid,role text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 WITH active AS (UPDATE lityfied_adult.sessions s SET last_seen=now() FROM lityfied_adult.accounts a
 WHERE s.digest=session_digest AND s.account_id=a.id AND s.revoked_at IS NULL AND a.disabled_at IS NULL AND s.expires_at>now() AND s.last_seen>now()-interval '30 minutes'
 RETURNING s.account_id)
 SELECT a.id,a.role FROM active x JOIN lityfied_adult.accounts a ON a.id=x.account_id
$$;
CREATE FUNCTION lityfied_adult.revoke(session_digest text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE lityfied_adult.sessions SET revoked_at=now() WHERE digest=session_digest AND revoked_at IS NULL
$$;
-- New adult workspace only. Intentionally does NOT grant or modify prior lityfied_deals;
-- accounts are not members of those roles, and there is no shared-role bypass.
CREATE FUNCTION lityfied_adult.list_deals(session_digest text) RETURNS TABLE(id uuid,title text,state text,updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role='player' THEN RETURN;END IF;
 RETURN QUERY SELECT d.id,d.title,d.state,d.updated_at FROM lityfied_adult.deals d WHERE actor_role='owner' OR d.client_id=actor ORDER BY d.updated_at DESC LIMIT 100;
END $$;
CREATE FUNCTION lityfied_adult.read_deal(session_digest text,deal uuid) RETURNS TABLE(id uuid,title text,state text,updated_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role='player' THEN RETURN;END IF;
 RETURN QUERY SELECT d.id,d.title,d.state,d.updated_at FROM lityfied_adult.deals d WHERE d.id=deal AND (actor_role='owner' OR d.client_id=actor);
END $$;
CREATE FUNCTION lityfied_adult.list_clients(session_digest text) RETURNS TABLE(id uuid,email text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor_role text;
BEGIN
 SELECT i.role INTO actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor_role IS DISTINCT FROM 'owner' THEN RETURN; END IF;
 RETURN QUERY SELECT a.id,a.email FROM lityfied_adult.accounts a WHERE a.role='client' AND a.disabled_at IS NULL ORDER BY a.created_at DESC LIMIT 100;
END $$;
CREATE FUNCTION lityfied_adult.open_deal(session_digest text,client uuid,deal_title text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;did uuid;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor_role IS DISTINCT FROM 'owner' OR NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=client AND a.role='client' AND a.disabled_at IS NULL) OR length(deal_title) NOT BETWEEN 1 AND 120 THEN RETURN NULL;END IF;
 INSERT INTO lityfied_adult.deals(client_id,title) VALUES(client,deal_title) RETURNING id INTO did;
 INSERT INTO lityfied_adult.events(deal_id,actor,next_state) VALUES(did,actor,'inquiry_received');
 RETURN did;
END $$;
CREATE FUNCTION lityfied_adult.advance(session_digest text,deal uuid,expected text,target text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;current_state text;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role='player' THEN RETURN 'not_found';END IF;
 SELECT d.state INTO current_state FROM lityfied_adult.deals d WHERE d.id=deal AND (actor_role='owner' OR d.client_id=actor) FOR UPDATE;
 IF current_state IS NULL THEN RETURN 'not_found';END IF;
 IF expected IS DISTINCT FROM current_state THEN RETURN 'conflict';END IF;
 IF target IS NULL OR NOT ((actor_role='owner' AND ((current_state='inquiry_received' AND target='proposal_ready') OR (current_state='proposal_approved' AND target='in_production') OR (current_state='in_production' AND target='delivery_ready'))) OR (actor_role='client' AND ((current_state='proposal_ready' AND target='proposal_approved') OR (current_state='delivery_ready' AND target='delivery_accepted')))) THEN RETURN 'transition_denied';END IF;
 UPDATE lityfied_adult.deals SET state=target,updated_at=now() WHERE id=deal;
 INSERT INTO lityfied_adult.events(deal_id,actor,prior_state,next_state) VALUES(deal,actor,current_state,target);
 RETURN 'advanced';
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_adult FROM PUBLIC;
COMMIT;
-- Separate DBA and restricted application login; grant only specific functions:
-- GRANT USAGE ON SCHEMA lityfied_adult TO lityfied_adult_app;
-- GRANT EXECUTE ON FUNCTION lityfied_adult.ready(), lityfied_adult.begin_activation(text,text,text), lityfied_adult.claim_invite(text,text,text,text), lityfied_adult.begin_login(text,text,text), lityfied_adult.finish_login(text,text,text,bigint), lityfied_adult.identity(text), lityfied_adult.revoke(text), lityfied_adult.list_deals(text), lityfied_adult.read_deal(text,uuid), lityfied_adult.list_clients(text), lityfied_adult.open_deal(text,uuid,text), lityfied_adult.advance(text,uuid,text,text) TO lityfied_adult_app;
-- No table, sequences, schema CREATE, invite issuance or allow_bucket permissions.
-- Scheduled DBA cleanup required: sessions expired/revoked >30 days, challenges expired,
-- expired buckets/invites; contractual retention for account/deal records requires review.

-- REVIEW / LOCAL QA ONLY. No grants, live migration, auth provider or routes here.
-- Apply to a separately authorized Lityfied intake database only after the
-- existing intake, retention, consent, owner authentication and role gates pass.
BEGIN;
CREATE SCHEMA lityfied_deals;
REVOKE ALL ON SCHEMA lityfied_deals FROM PUBLIC;
CREATE TABLE lityfied_deals.principals (
 principal name PRIMARY KEY,
 role_kind text NOT NULL CHECK (role_kind IN ('owner','client'))
);
-- DBA maps a distinct authenticated database login to one approved principal.
-- Do not grant a shared app login membership in client/owner login roles.
CREATE TABLE lityfied_deals.deals (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 intake_reference text NOT NULL UNIQUE REFERENCES lityfied_intake.inquiries(fingerprint) ON DELETE CASCADE,
 client_principal name NOT NULL REFERENCES lityfied_deals.principals(principal),
 state text NOT NULL DEFAULT 'inquiry_received' CHECK (state IN ('inquiry_received','proposal_ready','proposal_approved','in_production','delivery_ready','delivery_accepted')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE lityfied_deals.history (
 event_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 deal_id uuid NOT NULL REFERENCES lityfied_deals.deals(id) ON DELETE CASCADE,
 actor name NOT NULL,
 prior_state text,
 next_state text NOT NULL,
 recorded_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_deals FROM PUBLIC;

CREATE FUNCTION lityfied_deals.open_deal(ref text, client name) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE new_id uuid;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM lityfied_deals.principals WHERE principal=session_user AND role_kind='owner')
 OR NOT EXISTS (SELECT 1 FROM lityfied_deals.principals WHERE principal=client AND role_kind='client') THEN
   RAISE EXCEPTION 'deal unavailable' USING ERRCODE='42501';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM lityfied_intake.inquiries WHERE fingerprint=ref AND received_at>=now()-interval '30 days') THEN
   RAISE EXCEPTION 'deal unavailable' USING ERRCODE='42501';
 END IF;
 INSERT INTO lityfied_deals.deals(intake_reference,client_principal) VALUES(ref,client)
 ON CONFLICT (intake_reference) DO NOTHING RETURNING id INTO new_id;
 IF new_id IS NULL THEN
   SELECT id INTO new_id FROM lityfied_deals.deals WHERE intake_reference=ref AND client_principal=client;
   IF new_id IS NULL THEN RAISE EXCEPTION 'deal unavailable' USING ERRCODE='42501'; END IF;
   RETURN new_id;
 END IF;
 INSERT INTO lityfied_deals.history(deal_id,actor,next_state) VALUES(new_id,session_user,'inquiry_received');
 RETURN new_id;
END $$;

CREATE FUNCTION lityfied_deals.read_deal(deal uuid)
RETURNS TABLE (id uuid,state text,updated_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT d.id,d.state,d.updated_at FROM lityfied_deals.deals d
 JOIN lityfied_intake.inquiries i ON i.fingerprint=d.intake_reference
 JOIN lityfied_deals.principals p ON p.principal=session_user
 WHERE d.id=deal AND i.received_at>=now()-interval '30 days'
 AND (p.role_kind='owner' OR (p.role_kind='client' AND d.client_principal=p.principal))
$$;

-- Approval means permission to proceed with an operational state only.
-- It does not accept a legal agreement, order, charge, transfer rights or send files.
CREATE FUNCTION lityfied_deals.advance(deal uuid, expected text, target text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE current_state text; actor_kind text;
BEGIN
 SELECT p.role_kind INTO actor_kind FROM lityfied_deals.principals p WHERE p.principal=session_user;
 SELECT d.state INTO current_state FROM lityfied_deals.deals d
 JOIN lityfied_intake.inquiries i ON i.fingerprint=d.intake_reference
 WHERE d.id=deal AND i.received_at>=now()-interval '30 days'
 AND (actor_kind='owner' OR (actor_kind='client' AND d.client_principal=session_user))
 FOR UPDATE OF d;
 IF current_state IS NULL THEN RETURN 'not_found'; END IF;
 IF current_state IS DISTINCT FROM expected THEN RETURN 'conflict'; END IF;
 IF target IS NULL THEN RETURN 'transition_denied'; END IF;
 IF NOT (
   (actor_kind='owner' AND (
      (current_state='inquiry_received' AND target='proposal_ready') OR
      (current_state='proposal_approved' AND target='in_production') OR
      (current_state='in_production' AND target='delivery_ready'))) OR
   (actor_kind='client' AND (
      (current_state='proposal_ready' AND target='proposal_approved') OR
      (current_state='delivery_ready' AND target='delivery_accepted')))
 ) THEN RETURN 'transition_denied'; END IF;
 UPDATE lityfied_deals.deals SET state=target,updated_at=now() WHERE id=deal;
 INSERT INTO lityfied_deals.history(deal_id,actor,prior_state,next_state) VALUES(deal,session_user,current_state,target);
 RETURN 'advanced';
END $$;

REVOKE ALL ON FUNCTION lityfied_deals.open_deal(text,name), lityfied_deals.read_deal(uuid), lityfied_deals.advance(uuid,text,text) FROM PUBLIC;
COMMIT;
-- Operator only: grant USAGE to verified distinct owner/client logins. Grant
-- EXECUTE on read_deal/advance to those logins, and open_deal to owner only.
-- Never grant base table reads/writes, or any deal access to public intake app.
-- Deal rows and events cascade on physical intake purge; expiration also
-- prevents reads and transitions while the 30-day purge is pending.

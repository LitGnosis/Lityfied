-- REVIEW / ISOLATED QA ONLY. Additive candidate for the invite-only adult
-- account database, not the legacy commerce DB or the separate intake DB.
-- Requires the approved lityfied_adult schema and identity(text) function.
-- No seed data, role creation, public grants, payments, delivery, or live ads.
BEGIN;
CREATE SCHEMA lityfied_watch;
REVOKE ALL ON SCHEMA lityfied_watch FROM PUBLIC;

-- This is an owner-reviewed registry, not a replacement for the static Watch
-- catalog or a rights grant. No runtime function can create/activate a title.
CREATE TABLE lityfied_watch.catalog_items (
 slug text PRIMARY KEY CHECK(slug~'^[a-z0-9][a-z0-9-]{1,79}$' AND slug!~'(^|-)(lil-lit|lillit|glowville|lantern-valley-light-weaver|family|kids)(-|$)'),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 180),
 audience text NOT NULL DEFAULT 'adult' CHECK(audience='adult'),
 runtime_ms integer CHECK(runtime_ms BETWEEN 1 AND 86400000),
 rights_state text NOT NULL DEFAULT 'unreviewed' CHECK(rights_state IN ('unreviewed','verified')),
 rights_reference text CHECK(length(btrim(rights_reference)) BETWEEN 1 AND 600),
 rights_reviewed_at timestamptz,
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','active','retired')),
 ad_eligible boolean NOT NULL DEFAULT false,
 ad_review_reference text CHECK(length(btrim(ad_review_reference)) BETWEEN 1 AND 600),
 ad_reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(rights_state<>'verified' OR (rights_reference IS NOT NULL AND rights_reviewed_at IS NOT NULL)),
 CHECK(state<>'active' OR rights_state='verified'),
 CHECK(NOT ad_eligible OR (state='active' AND rights_state='verified' AND ad_review_reference IS NOT NULL AND ad_reviewed_at IS NOT NULL))
);
CREATE TABLE lityfied_watch.viewing_consent (
 account_id uuid PRIMARY KEY REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),
 opted_in_at timestamptz
);
-- A removed watchlist item retains its revision tombstone until the viewer
-- clears their data. Delayed events cannot silently resurrect it.
CREATE TABLE lityfied_watch.watchlist (
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 item_slug text NOT NULL REFERENCES lityfied_watch.catalog_items ON DELETE CASCADE,
 wanted boolean NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,item_slug)
);
CREATE TABLE lityfied_watch.progress (
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 item_slug text NOT NULL REFERENCES lityfied_watch.catalog_items ON DELETE CASCADE,
 position_ms integer NOT NULL CHECK(position_ms BETWEEN 0 AND 86400000),
 revision bigint NOT NULL CHECK(revision>0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,item_slug)
);
CREATE TABLE lityfied_watch.viewing_events (
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 event_id uuid NOT NULL,
 payload jsonb NOT NULL,
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account_id,event_id)
);
CREATE INDEX watch_events_created ON lityfied_watch.viewing_events(created_at);

-- The existing public intake retains its original scopes; these authenticated
-- adult-only inquiries are for new ad/sponsor/rights discussion, no copied email.
CREATE TABLE lityfied_watch.inquiries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 client_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 request_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('ad_campaign','sponsorship','distribution','content_rights')),
 item_slug text REFERENCES lityfied_watch.catalog_items ON DELETE RESTRICT,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 180),
 details text NOT NULL CHECK(length(btrim(details)) BETWEEN 15 AND 1500),
 state text NOT NULL DEFAULT 'received' CHECK(state IN ('received','reviewed','closed')),
 received_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(client_id,request_id), UNIQUE(id,client_id)
);
CREATE INDEX watch_inquiry_client ON lityfied_watch.inquiries(client_id,received_at);

-- Campaign and sponsorship planning share a table. The delivery switch is a
-- database-level hard deny even for an attempted direct write: no active state.
CREATE TABLE lityfied_watch.campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 inquiry_id uuid NOT NULL UNIQUE,
 client_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 created_by uuid REFERENCES lityfied_adult.accounts ON DELETE SET NULL,
 request_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('ad_campaign','sponsorship')),
 item_slug text NOT NULL REFERENCES lityfied_watch.catalog_items ON DELETE RESTRICT,
 audience text NOT NULL DEFAULT 'adult' CHECK(audience='adult'),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 180),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','review_ready','approved_inactive','retired')),
 delivery_enabled boolean NOT NULL DEFAULT false CHECK(delivery_enabled=false),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(inquiry_id,client_id) REFERENCES lityfied_watch.inquiries(id,client_id) ON DELETE CASCADE,
 UNIQUE(id,client_id),UNIQUE(created_by,request_id)
);
CREATE TABLE lityfied_watch.offers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL,
 client_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 created_by uuid REFERENCES lityfied_adult.accounts ON DELETE SET NULL,
 request_id uuid NOT NULL,
 amount_minor integer NOT NULL CHECK(amount_minor BETWEEN 0 AND 1000000000),
 currency text NOT NULL CHECK(currency~'^[A-Z]{3}$'),
 scope text NOT NULL CHECK(length(btrim(scope)) BETWEEN 15 AND 1000),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','nonbinding_proposed','withdrawn')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(campaign_id,client_id) REFERENCES lityfied_watch.campaigns(id,client_id) ON DELETE CASCADE,
 UNIQUE(created_by,request_id)
);
-- No impression collection, writer function or generated report numbers.
-- Future owner-verified measured imports require a separate review and actual
-- evidence. Reports can never be attributed to another client's campaign.
CREATE TABLE lityfied_watch.campaign_reports (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 campaign_id uuid NOT NULL,
 client_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 period_start date NOT NULL,
 period_end date NOT NULL CHECK(period_end>=period_start),
 impression_count bigint NOT NULL CHECK(impression_count>=0),
 click_count bigint NOT NULL CHECK(click_count>=0),
 evidence_reference text NOT NULL CHECK(length(btrim(evidence_reference)) BETWEEN 1 AND 600),
 evidence_sha256 text NOT NULL CHECK(evidence_sha256~'^[0-9a-f]{64}$'),
 reviewed_by uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE RESTRICT,
 reviewed_at timestamptz NOT NULL,
 FOREIGN KEY(campaign_id,client_id) REFERENCES lityfied_watch.campaigns(id,client_id) ON DELETE CASCADE,
 UNIQUE(campaign_id,period_start,period_end,evidence_sha256)
);

-- Deny direct non-owner table access, even if a role is accidentally granted
-- table rights later. Security-definer operations below perform the adult
-- session / tenant check; their owner must not be the web role.
ALTER TABLE lityfied_watch.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.viewing_consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.viewing_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_watch.campaign_reports ENABLE ROW LEVEL SECURITY;

-- Defense in depth for operator inserts: campaign must target its own
-- commercial inquiry and a currently reviewed, ad-eligible adult item.
-- Retiring or revoking a catalog item is never blocked by campaign history.
CREATE FUNCTION lityfied_watch.check_inquiry_client() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=NEW.client_id AND a.role='client' AND a.disabled_at IS NULL)
 THEN RAISE EXCEPTION 'inquiry unavailable' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER watch_inquiry_guard BEFORE INSERT OR UPDATE OF client_id ON lityfied_watch.inquiries FOR EACH ROW EXECUTE FUNCTION lityfied_watch.check_inquiry_client();
CREATE FUNCTION lityfied_watch.check_campaign() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.audience<>'adult' OR NEW.delivery_enabled OR (TG_OP='INSERT' AND NEW.created_by IS NULL) OR (NEW.created_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=NEW.created_by AND a.role='owner' AND a.disabled_at IS NULL)) OR NOT EXISTS(
  SELECT 1 FROM lityfied_watch.inquiries i WHERE i.id=NEW.inquiry_id AND i.client_id=NEW.client_id AND i.kind=NEW.kind AND i.item_slug=NEW.item_slug
 ) THEN RAISE EXCEPTION 'campaign unavailable' USING ERRCODE='23514';END IF;
 IF NEW.state<>'retired' AND NOT EXISTS(
  SELECT 1 FROM lityfied_watch.catalog_items c WHERE c.slug=NEW.item_slug AND c.audience='adult' AND c.state='active' AND c.rights_state='verified' AND c.ad_eligible
 ) THEN RAISE EXCEPTION 'campaign unavailable' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER watch_campaign_guard BEFORE INSERT OR UPDATE ON lityfied_watch.campaigns FOR EACH ROW EXECUTE FUNCTION lityfied_watch.check_campaign();
CREATE FUNCTION lityfied_watch.check_offer_owner() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF (TG_OP='INSERT' AND NEW.created_by IS NULL) OR (NEW.created_by IS NOT NULL AND NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=NEW.created_by AND a.role='owner' AND a.disabled_at IS NULL)) THEN
  RAISE EXCEPTION 'offer unavailable' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER watch_offer_owner BEFORE INSERT OR UPDATE OF created_by ON lityfied_watch.offers FOR EACH ROW EXECUTE FUNCTION lityfied_watch.check_offer_owner();
CREATE FUNCTION lityfied_watch.check_report_reviewer() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=NEW.reviewed_by AND a.role='owner' AND a.disabled_at IS NULL)
 OR NEW.reviewed_at>now() THEN RAISE EXCEPTION 'report review unavailable' USING ERRCODE='23514';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER watch_report_reviewer BEFORE INSERT OR UPDATE ON lityfied_watch.campaign_reports FOR EACH ROW EXECUTE FUNCTION lityfied_watch.check_report_reviewer();

CREATE FUNCTION lityfied_watch.browse_catalog(session_digest text)
RETURNS TABLE(slug text,title text,runtime_ms integer)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN;END IF;
 RETURN QUERY SELECT c.slug,c.title,c.runtime_ms FROM lityfied_watch.catalog_items c WHERE c.state='active' AND c.rights_state='verified' AND c.audience='adult' ORDER BY c.title LIMIT 250;
END $$;

-- Consent must be the product of an explicit adult user action at the HTTP
-- boundary. No passive playback telemetry is written by this schema.
CREATE FUNCTION lityfied_watch.enable_viewing(session_digest text,expected_generation bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 SELECT generation INTO g FROM lityfied_watch.viewing_consent WHERE account_id=actor;g=coalesce(g,0);
 IF expected_generation IS NULL OR expected_generation IS DISTINCT FROM g THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 INSERT INTO lityfied_watch.viewing_consent AS c(account_id,opted_in_at) VALUES(actor,now())
 ON CONFLICT(account_id) DO UPDATE SET opted_in_at=coalesce(c.opted_in_at,now()) RETURNING generation INTO g;
 RETURN jsonb_build_object('status','enabled','generation',g);
END $$;
CREATE FUNCTION lityfied_watch.clear_viewing(session_digest text,expected_generation bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 SELECT generation INTO g FROM lityfied_watch.viewing_consent WHERE account_id=actor;g=coalesce(g,0);
 IF expected_generation IS NULL OR expected_generation IS DISTINCT FROM g THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 INSERT INTO lityfied_watch.viewing_consent AS c(account_id,generation,opted_in_at) VALUES(actor,1,NULL)
 ON CONFLICT(account_id) DO UPDATE SET generation=c.generation+1,opted_in_at=NULL RETURNING generation INTO g;
 DELETE FROM lityfied_watch.viewing_events WHERE account_id=actor;
 DELETE FROM lityfied_watch.progress WHERE account_id=actor;
 DELETE FROM lityfied_watch.watchlist WHERE account_id=actor;
 RETURN jsonb_build_object('status','cleared','generation',g);
END $$;
CREATE FUNCTION lityfied_watch.list_viewing(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 SELECT generation,opted_in_at IS NOT NULL INTO g,enabled FROM lityfied_watch.viewing_consent WHERE account_id=actor;
 RETURN jsonb_build_object('status','ok','generation',coalesce(g,0),'opted_in',coalesce(enabled,false),
 'watchlist',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (
   SELECT w.item_slug,w.wanted,w.revision FROM lityfied_watch.watchlist w JOIN lityfied_watch.catalog_items c ON c.slug=w.item_slug
   WHERE w.account_id=actor AND c.state='active' AND c.rights_state='verified' AND coalesce(enabled,false) ORDER BY w.updated_at DESC LIMIT 250
 ) v),'[]'::jsonb),
 'progress',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (
   SELECT p.item_slug,p.position_ms,p.revision FROM lityfied_watch.progress p JOIN lityfied_watch.catalog_items c ON c.slug=p.item_slug
   WHERE p.account_id=actor AND c.state='active' AND c.rights_state='verified' AND coalesce(enabled,false) ORDER BY p.updated_at DESC LIMIT 250
 ) v),'[]'::jsonb));
END $$;

-- Explicit per-item writes: generation rejects pre-clear events; expected
-- revision rejects stale/out-of-order writes; event UUID deduplicates exact
-- replay and rejects modified payloads. Actor is derived, never supplied.
CREATE FUNCTION lityfied_watch.mutate_viewing(session_digest text,operation text,item text,new_value integer,expected_generation bigint,expected_revision bigint,event uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;duration integer;prior bigint;payload_in jsonb;old_payload jsonb;old_result jsonb;answer jsonb;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF operation IS NULL OR operation NOT IN ('watchlist','progress') OR item IS NULL OR event IS NULL OR new_value IS NULL OR expected_generation IS NULL OR expected_revision IS NULL OR expected_revision<0 OR expected_generation<0 THEN
  RETURN jsonb_build_object('status','invalid');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 SELECT generation,opted_in_at IS NOT NULL INTO g,enabled FROM lityfied_watch.viewing_consent WHERE account_id=actor;
 IF enabled IS DISTINCT FROM true THEN RETURN jsonb_build_object('status','consent_required');END IF;
 IF g IS DISTINCT FROM expected_generation THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 SELECT c.runtime_ms INTO duration FROM lityfied_watch.catalog_items c WHERE c.slug=item AND c.state='active' AND c.rights_state='verified' AND c.audience='adult';
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF (operation='watchlist' AND new_value NOT IN (0,1)) OR (operation='progress' AND (duration IS NULL OR new_value<0 OR new_value>duration)) THEN
  RETURN jsonb_build_object('status','invalid');END IF;
 payload_in=jsonb_build_object('operation',operation,'item',item,'value',new_value,'generation',expected_generation,'revision',expected_revision);
 SELECT e.payload,e.result INTO old_payload,old_result FROM lityfied_watch.viewing_events e WHERE e.account_id=actor AND e.event_id=event;
 IF FOUND THEN
  IF old_payload IS DISTINCT FROM payload_in THEN RETURN jsonb_build_object('status','conflict');END IF;
  RETURN old_result||jsonb_build_object('status','duplicate');
 END IF;
 IF (SELECT count(*) FROM lityfied_watch.viewing_events e WHERE e.account_id=actor)>=5000 THEN RETURN jsonb_build_object('status','limit');END IF;
 IF operation='watchlist' THEN
  SELECT w.revision INTO prior FROM lityfied_watch.watchlist w WHERE w.account_id=actor AND w.item_slug=item;
 ELSE
  SELECT p.revision INTO prior FROM lityfied_watch.progress p WHERE p.account_id=actor AND p.item_slug=item;
 END IF;
 prior=coalesce(prior,0);
 IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
 IF prior=0 AND ((operation='watchlist' AND (SELECT count(*) FROM lityfied_watch.watchlist w WHERE w.account_id=actor)>=250) OR (operation='progress' AND (SELECT count(*) FROM lityfied_watch.progress p WHERE p.account_id=actor)>=250)) THEN RETURN jsonb_build_object('status','limit');END IF;
 IF operation='watchlist' THEN
  INSERT INTO lityfied_watch.watchlist(account_id,item_slug,wanted,revision) VALUES(actor,item,new_value=1,prior+1)
  ON CONFLICT(account_id,item_slug) DO UPDATE SET wanted=excluded.wanted,revision=excluded.revision,updated_at=now();
 ELSE
  INSERT INTO lityfied_watch.progress(account_id,item_slug,position_ms,revision) VALUES(actor,item,new_value,prior+1)
  ON CONFLICT(account_id,item_slug) DO UPDATE SET position_ms=excluded.position_ms,revision=excluded.revision,updated_at=now();
 END IF;
 answer=jsonb_build_object('status','saved','revision',prior+1,'generation',g);
 INSERT INTO lityfied_watch.viewing_events(account_id,event_id,payload,result) VALUES(actor,event,payload_in,answer);
 RETURN answer;
END $$;

CREATE FUNCTION lityfied_watch.submit_inquiry(session_digest text,inquiry_kind text,item text,inquiry_title text,inquiry_details text,request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;old lityfied_watch.inquiries%ROWTYPE;result_id uuid;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role IS DISTINCT FROM 'client' THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF inquiry_kind IS NULL OR inquiry_kind NOT IN ('ad_campaign','sponsorship','distribution','content_rights') OR inquiry_title IS NULL OR length(btrim(inquiry_title)) NOT BETWEEN 1 AND 180 OR inquiry_details IS NULL OR length(btrim(inquiry_details)) NOT BETWEEN 15 AND 1500 OR request IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 IF item IS NOT NULL AND NOT EXISTS(SELECT 1 FROM lityfied_watch.catalog_items c WHERE c.slug=item AND c.state='active' AND c.rights_state='verified' AND c.audience='adult') THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,43));
 SELECT * INTO old FROM lityfied_watch.inquiries i WHERE i.client_id=actor AND i.request_id=request;
 IF FOUND THEN
  IF old.kind IS DISTINCT FROM inquiry_kind OR old.item_slug IS DISTINCT FROM item OR old.title IS DISTINCT FROM btrim(inquiry_title) OR old.details IS DISTINCT FROM btrim(inquiry_details) THEN RETURN jsonb_build_object('status','conflict');END IF;
  RETURN jsonb_build_object('status','duplicate','id',old.id);
 END IF;
 IF (SELECT count(*) FROM lityfied_watch.inquiries i WHERE i.client_id=actor AND i.received_at>now()-interval '1 day')>=20 THEN RETURN jsonb_build_object('status','limit');END IF;
 INSERT INTO lityfied_watch.inquiries(client_id,request_id,kind,item_slug,title,details) VALUES(actor,request,inquiry_kind,item,btrim(inquiry_title),btrim(inquiry_details)) RETURNING id INTO result_id;
 RETURN jsonb_build_object('status','received','id',result_id);
END $$;

CREATE FUNCTION lityfied_watch.open_campaign(session_digest text,inquiry uuid,campaign_title text,request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;source_row lityfied_watch.inquiries%ROWTYPE;old lityfied_watch.campaigns%ROWTYPE;result_id uuid;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role IS DISTINCT FROM 'owner' THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF inquiry IS NULL OR campaign_title IS NULL OR length(btrim(campaign_title)) NOT BETWEEN 1 AND 180 OR request IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 SELECT * INTO source_row FROM lityfied_watch.inquiries i WHERE i.id=inquiry AND i.kind IN ('ad_campaign','sponsorship') AND i.state<>'closed' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM lityfied_watch.catalog_items c WHERE c.slug=source_row.item_slug AND c.state='active' AND c.rights_state='verified' AND c.ad_eligible AND c.audience='adult') THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,43));
 SELECT * INTO old FROM lityfied_watch.campaigns c WHERE c.created_by=actor AND c.request_id=request;
 IF FOUND THEN
  IF old.inquiry_id IS DISTINCT FROM inquiry OR old.title IS DISTINCT FROM btrim(campaign_title) THEN RETURN jsonb_build_object('status','conflict');END IF;
  RETURN jsonb_build_object('status','duplicate','id',old.id);
 END IF;
 IF EXISTS(SELECT 1 FROM lityfied_watch.campaigns c WHERE c.inquiry_id=inquiry) THEN RETURN jsonb_build_object('status','conflict');END IF;
 INSERT INTO lityfied_watch.campaigns(inquiry_id,client_id,created_by,request_id,kind,item_slug,title) VALUES(inquiry,source_row.client_id,actor,request,source_row.kind,source_row.item_slug,btrim(campaign_title)) RETURNING id INTO result_id;
 RETURN jsonb_build_object('status','draft','id',result_id,'delivery_enabled',false);
END $$;

CREATE FUNCTION lityfied_watch.draft_offer(session_digest text,campaign uuid,amount integer,offer_currency text,offer_scope text,request uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;source_row lityfied_watch.campaigns%ROWTYPE;old lityfied_watch.offers%ROWTYPE;result_id uuid;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role IS DISTINCT FROM 'owner' THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF campaign IS NULL OR amount IS NULL OR amount NOT BETWEEN 0 AND 1000000000 OR offer_currency IS NULL OR offer_currency!~'^[A-Z]{3}$' OR offer_scope IS NULL OR length(btrim(offer_scope)) NOT BETWEEN 15 AND 1000 OR request IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 SELECT * INTO source_row FROM lityfied_watch.campaigns c WHERE c.id=campaign AND c.state<>'retired' FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM lityfied_watch.catalog_items c WHERE c.slug=source_row.item_slug AND c.state='active' AND c.rights_state='verified' AND c.ad_eligible AND c.audience='adult') THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,43));
 SELECT * INTO old FROM lityfied_watch.offers o WHERE o.created_by=actor AND o.request_id=request;
 IF FOUND THEN
  IF old.campaign_id IS DISTINCT FROM campaign OR old.amount_minor IS DISTINCT FROM amount OR old.currency IS DISTINCT FROM offer_currency OR old.scope IS DISTINCT FROM btrim(offer_scope) THEN RETURN jsonb_build_object('status','conflict');END IF;
  RETURN jsonb_build_object('status','duplicate','id',old.id);
 END IF;
 IF (SELECT count(*) FROM lityfied_watch.offers o WHERE o.campaign_id=campaign)>=50 THEN RETURN jsonb_build_object('status','limit');END IF;
 INSERT INTO lityfied_watch.offers(campaign_id,client_id,created_by,request_id,amount_minor,currency,scope) VALUES(campaign,source_row.client_id,actor,request,amount,offer_currency,btrim(offer_scope)) RETURNING id INTO result_id;
 RETURN jsonb_build_object('status','draft','id',result_id);
END $$;

CREATE FUNCTION lityfied_watch.list_inquiries(session_digest text)
RETURNS TABLE(id uuid,kind text,title text,state text,received_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role NOT IN ('client','owner') THEN RETURN;END IF;
 RETURN QUERY SELECT i.id,i.kind,i.title,i.state,i.received_at FROM lityfied_watch.inquiries i WHERE actor_role='owner' OR i.client_id=actor ORDER BY i.received_at DESC LIMIT 100;
END $$;
-- Owner may review operational commercial records. Viewing data remains
-- self-only even for owner; client cannot see another client's inquiry/IDs.
-- Draft offers are owner-only; no client-visible quote until a separate review.
CREATE FUNCTION lityfied_watch.read_inquiry(session_digest text,inquiry uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;source_row lityfied_watch.inquiries%ROWTYPE;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role NOT IN ('client','owner') THEN RETURN jsonb_build_object('status','not_found');END IF;
 SELECT * INTO source_row FROM lityfied_watch.inquiries i WHERE i.id=inquiry AND (actor_role='owner' OR i.client_id=actor);
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found');END IF;
 RETURN jsonb_build_object('status','ok','inquiry',jsonb_build_object('id',source_row.id,'kind',source_row.kind,'item_slug',source_row.item_slug,'title',source_row.title,'details',source_row.details,'state',source_row.state,'received_at',source_row.received_at)||CASE WHEN actor_role='owner' THEN jsonb_build_object('client_account_id',source_row.client_id) ELSE '{}'::jsonb END,
 'campaigns',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (SELECT c.id,c.title,c.kind,c.item_slug,c.state,c.delivery_enabled FROM lityfied_watch.campaigns c WHERE c.inquiry_id=inquiry AND c.client_id=source_row.client_id AND (actor_role='owner' OR c.state IN ('review_ready','approved_inactive','retired')) LIMIT 50) v),'[]'::jsonb),
 'offers',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (SELECT o.id,o.campaign_id,o.amount_minor,o.currency,o.scope,o.state FROM lityfied_watch.offers o JOIN lityfied_watch.campaigns c ON c.id=o.campaign_id AND c.client_id=o.client_id WHERE c.inquiry_id=inquiry AND o.client_id=source_row.client_id AND (actor_role='owner' OR o.state='nonbinding_proposed') LIMIT 50) v),'[]'::jsonb),
 'reports',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (SELECT r.id,r.campaign_id,r.period_start,r.period_end,r.impression_count,r.click_count,CASE WHEN actor_role='owner' THEN r.evidence_reference ELSE NULL END AS evidence_reference,r.reviewed_at FROM lityfied_watch.campaign_reports r JOIN lityfied_watch.campaigns c ON c.id=r.campaign_id AND c.client_id=r.client_id WHERE c.inquiry_id=inquiry AND r.client_id=source_row.client_id AND (actor_role='owner' OR c.state IN ('review_ready','approved_inactive','retired')) ORDER BY r.period_end DESC LIMIT 50) v),'[]'::jsonb));
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_watch FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_watch FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_watch FROM PUBLIC;
COMMIT;
-- No grants or production activation included. See companion review document.

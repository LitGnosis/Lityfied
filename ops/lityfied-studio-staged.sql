-- Isolated disposable QA candidate only. Requires lityfied_adult.identity(text).
-- This migration creates no rows, roles, grants, network endpoints or live features.
BEGIN;
CREATE SCHEMA lityfied_studio;
REVOKE ALL ON SCHEMA lityfied_studio FROM PUBLIC;

CREATE TABLE lityfied_studio.consent (
 account_id uuid PRIMARY KEY REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),
 enabled_at timestamptz
);
-- Operator-curated metadata only: there is no media, source link, upload key,
-- payment, tracking, public submission or publication field in this schema.
CREATE TABLE lityfied_studio.templates (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 slug text UNIQUE NOT NULL CHECK(slug~'^[a-z0-9][a-z0-9-]{1,79}$' AND slug!~'(^|-)(lil-lit|lillit|glowville|family|kids)(-|$)'),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 summary text NOT NULL CHECK(length(btrim(summary)) BETWEEN 1 AND 600),
 format text NOT NULL CHECK(format IN ('film','animation','audio','game','written','other')),
 audience text NOT NULL DEFAULT 'adult' CHECK(audience='adult'),
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved_metadata','retired')),
 remix_permitted boolean NOT NULL DEFAULT false,
 rights_reference text CHECK(length(btrim(rights_reference)) BETWEEN 1 AND 300),
 reviewed_by uuid REFERENCES lityfied_adult.accounts ON DELETE RESTRICT,
 reviewed_at timestamptz,
 CHECK(state<>'approved_metadata' OR (rights_reference IS NOT NULL AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL)),
 CHECK(NOT remix_permitted OR state='approved_metadata')
);
CREATE TABLE lityfied_studio.drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 request_id uuid NOT NULL,
 template_id uuid REFERENCES lityfied_studio.templates ON DELETE RESTRICT,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 format text NOT NULL CHECK(format IN ('film','animation','audio','game','written','other')),
 concept text NOT NULL CHECK(length(btrim(concept)) BETWEEN 1 AND 2000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(account_id,request_id),UNIQUE(id,account_id)
);
-- Only a creator's deliberate consent + rights attestation yields an immutable
-- private snapshot. Subsequent draft edits cannot alter the submitted snapshot.
CREATE TABLE lityfied_studio.submissions (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 draft_id uuid NOT NULL,
 draft_revision integer NOT NULL CHECK(draft_revision>0),
 request_id uuid NOT NULL,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 120),
 format text NOT NULL CHECK(format IN ('film','animation','audio','game','written','other')),
 concept text NOT NULL CHECK(length(btrim(concept)) BETWEEN 1 AND 2000),
 rights_reference text NOT NULL CHECK(length(btrim(rights_reference)) BETWEEN 1 AND 500),
 ai_disclosure text NOT NULL CHECK(ai_disclosure IN ('no','yes','unknown')),
 likeness_disclosure text NOT NULL CHECK(likeness_disclosure IN ('none','consent_documented','unknown')),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved_for_review','rejected')),
 submitted_at timestamptz NOT NULL DEFAULT now(),
 reviewed_by uuid REFERENCES lityfied_adult.accounts ON DELETE RESTRICT,
 reviewed_at timestamptz,
 review_note text CHECK(length(btrim(review_note)) BETWEEN 1 AND 500),
 FOREIGN KEY(draft_id,account_id) REFERENCES lityfied_studio.drafts(id,account_id) ON DELETE CASCADE,
 UNIQUE(account_id,request_id), UNIQUE(draft_id,draft_revision),
 CHECK((state='pending' AND reviewed_at IS NULL AND reviewed_by IS NULL AND review_note IS NULL) OR (state<>'pending' AND reviewed_at IS NOT NULL AND reviewed_by IS NOT NULL AND review_note IS NOT NULL)),
 CHECK(state<>'approved_for_review' OR (ai_disclosure<>'unknown' AND likeness_disclosure<>'unknown'))
);
ALTER TABLE lityfied_studio.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_studio.templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_studio.drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_studio.submissions ENABLE ROW LEVEL SECURITY;

-- Defense in depth: accidental operator-level writes must not identify a
-- client/player as a reviewing owner. Templates are never created by the web.
CREATE FUNCTION lityfied_studio.review_guard() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.reviewed_by IS NOT NULL AND NOT EXISTS(
 SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=NEW.reviewed_by AND a.role='owner' AND a.disabled_at IS NULL)
 THEN RAISE EXCEPTION 'review unavailable' USING ERRCODE='23514'; END IF;
 IF NEW.reviewed_at>now() THEN RAISE EXCEPTION 'review unavailable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER template_reviewer_guard BEFORE INSERT OR UPDATE ON lityfied_studio.templates FOR EACH ROW EXECUTE FUNCTION lityfied_studio.review_guard();
CREATE TRIGGER submission_reviewer_guard BEFORE INSERT OR UPDATE ON lityfied_studio.submissions FOR EACH ROW EXECUTE FUNCTION lityfied_studio.review_guard();

CREATE FUNCTION lityfied_studio.set_consent(session_digest text,expected_generation bigint,enable boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF enable IS NULL OR expected_generation IS NULL OR expected_generation<0 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,77));
 SELECT generation INTO g FROM lityfied_studio.consent WHERE account_id=actor;g=coalesce(g,0);
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g); END IF;
 IF enable THEN
 INSERT INTO lityfied_studio.consent AS c(account_id,generation,enabled_at) VALUES(actor,g,now())
 ON CONFLICT(account_id) DO UPDATE SET enabled_at=coalesce(c.enabled_at,now());
 RETURN jsonb_build_object('status','enabled','generation',g);
 END IF;
 INSERT INTO lityfied_studio.consent AS c(account_id,generation,enabled_at) VALUES(actor,g+1,NULL)
 ON CONFLICT(account_id) DO UPDATE SET generation=c.generation+1,enabled_at=NULL;
 DELETE FROM lityfied_studio.drafts WHERE account_id=actor; -- cascades snapshots
 RETURN jsonb_build_object('status','cleared','generation',g+1);
END $$;
-- Metadata only. No private rights reference, reviewer identity or draft content.
-- No runtime GRANT; publishing actual templates requires separate release.
CREATE FUNCTION lityfied_studio.browse_templates()
RETURNS TABLE(id uuid,slug text,title text,summary text,format text,remix_permitted boolean)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT t.id,t.slug,t.title,t.summary,t.format,t.remix_permitted FROM lityfied_studio.templates t
 WHERE t.state='approved_metadata' AND t.audience='adult' ORDER BY t.slug LIMIT 100
$$;

CREATE FUNCTION lityfied_studio.save_draft(session_digest text,expected_generation bigint,draft uuid,expected_revision integer,request uuid,source_template uuid,new_title text,new_format text,new_concept text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;d lityfied_studio.drafts%ROWTYPE;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF expected_generation IS NULL OR expected_revision IS NULL OR expected_revision<0 OR request IS NULL OR new_title IS NULL OR length(btrim(new_title)) NOT BETWEEN 1 AND 120 OR new_format IS NULL OR new_format NOT IN ('film','animation','audio','game','written','other') OR new_concept IS NULL OR length(btrim(new_concept)) NOT BETWEEN 1 AND 2000 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,77));
 SELECT generation,enabled_at IS NOT NULL INTO g,enabled FROM lityfied_studio.consent WHERE account_id=actor;
 IF NOT coalesce(enabled,false) THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g); END IF;
 IF draft IS NULL THEN
 IF expected_revision<>0 THEN RETURN jsonb_build_object('status','conflict'); END IF;
 SELECT * INTO d FROM lityfied_studio.drafts x WHERE x.account_id=actor AND x.request_id=request;
 IF FOUND THEN
 IF d.revision<>1 OR d.template_id IS DISTINCT FROM source_template OR d.title<>btrim(new_title) OR d.format<>new_format OR d.concept<>btrim(new_concept) THEN RETURN jsonb_build_object('status','conflict'); END IF;
 RETURN jsonb_build_object('status','duplicate','id',d.id,'revision',d.revision);
 END IF;
 IF source_template IS NOT NULL AND NOT EXISTS(SELECT 1 FROM lityfied_studio.templates t WHERE t.id=source_template AND t.state='approved_metadata' AND t.remix_permitted AND t.audience='adult' AND t.format=new_format) THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF (SELECT count(*) FROM lityfied_studio.drafts x WHERE x.account_id=actor)>=30 THEN RETURN jsonb_build_object('status','limit'); END IF;
 INSERT INTO lityfied_studio.drafts(account_id,request_id,template_id,title,format,concept)
 VALUES(actor,request,source_template,btrim(new_title),new_format,btrim(new_concept)) RETURNING * INTO d;
 ELSE
 SELECT * INTO d FROM lityfied_studio.drafts x WHERE x.id=draft AND x.account_id=actor FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF d.revision<>expected_revision OR d.template_id IS DISTINCT FROM source_template OR d.request_id IS DISTINCT FROM request THEN RETURN jsonb_build_object('status','conflict'); END IF;
 IF d.template_id IS NOT NULL AND new_format<>d.format THEN RETURN jsonb_build_object('status','invalid'); END IF;
 UPDATE lityfied_studio.drafts x SET title=btrim(new_title),format=new_format,concept=btrim(new_concept),revision=x.revision+1,updated_at=now() WHERE x.id=draft AND x.account_id=actor RETURNING * INTO d;
 END IF;
 RETURN jsonb_build_object('status','saved','id',d.id,'revision',d.revision);
END $$;

CREATE FUNCTION lityfied_studio.list_drafts(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT generation,enabled_at IS NOT NULL INTO g,enabled FROM lityfied_studio.consent WHERE account_id=actor;
 RETURN jsonb_build_object('status','ok','generation',coalesce(g,0),'enabled',coalesce(enabled,false),'drafts',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (SELECT d.id,d.request_id,d.template_id,d.title,d.format,d.concept,d.revision FROM lityfied_studio.drafts d WHERE d.account_id=actor AND coalesce(enabled,false) ORDER BY d.updated_at DESC LIMIT 30)x),'[]'::jsonb));
END $$;

CREATE FUNCTION lityfied_studio.submit_review(session_digest text,expected_generation bigint,draft uuid,expected_revision integer,request uuid,rights_attested boolean,review_consent boolean,rights_ref text,ai text,likeness text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;d lityfied_studio.drafts%ROWTYPE;s lityfied_studio.submissions%ROWTYPE;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF rights_attested IS DISTINCT FROM true OR review_consent IS DISTINCT FROM true OR expected_generation IS NULL OR draft IS NULL OR expected_revision IS NULL OR expected_revision<1 OR request IS NULL OR rights_ref IS NULL OR length(btrim(rights_ref)) NOT BETWEEN 1 AND 500 OR ai IS NULL OR ai NOT IN ('no','yes','unknown') OR likeness IS NULL OR likeness NOT IN ('none','consent_documented','unknown') THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,77));
 SELECT generation,enabled_at IS NOT NULL INTO g,enabled FROM lityfied_studio.consent WHERE account_id=actor;
 IF NOT coalesce(enabled,false) THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g); END IF;
 SELECT * INTO d FROM lityfied_studio.drafts x WHERE x.id=draft AND x.account_id=actor;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT * INTO s FROM lityfied_studio.submissions x WHERE x.account_id=actor AND x.request_id=request;
 IF FOUND THEN
 IF s.draft_id<>draft OR s.draft_revision<>expected_revision OR s.rights_reference<>btrim(rights_ref) OR s.ai_disclosure<>ai OR s.likeness_disclosure<>likeness THEN RETURN jsonb_build_object('status','conflict'); END IF;
 RETURN jsonb_build_object('status','duplicate','id',s.id);
 END IF;
 IF d.revision<>expected_revision OR EXISTS(SELECT 1 FROM lityfied_studio.submissions x WHERE x.draft_id=draft AND x.draft_revision=expected_revision) THEN RETURN jsonb_build_object('status','conflict'); END IF;
 IF d.template_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM lityfied_studio.templates t WHERE t.id=d.template_id AND t.state='approved_metadata' AND t.remix_permitted AND t.audience='adult' AND t.format=d.format) THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF (SELECT count(*) FROM lityfied_studio.submissions x WHERE x.account_id=actor)>=60 THEN RETURN jsonb_build_object('status','limit'); END IF;
 INSERT INTO lityfied_studio.submissions(account_id,draft_id,draft_revision,request_id,title,format,concept,rights_reference,ai_disclosure,likeness_disclosure)
 VALUES(actor,d.id,d.revision,request,d.title,d.format,d.concept,btrim(rights_ref),ai,likeness) RETURNING * INTO s;
 RETURN jsonb_build_object('status','pending','id',s.id);
END $$;

CREATE FUNCTION lityfied_studio.list_submissions(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 RETURN jsonb_build_object('status','ok','submissions',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
 SELECT s.id,s.draft_revision,s.title,s.format,s.concept,s.rights_reference,s.ai_disclosure,s.likeness_disclosure,s.state,s.review_note,s.submitted_at,s.reviewed_at FROM lityfied_studio.submissions s
 WHERE (s.account_id=actor OR actor_role='owner') ORDER BY s.submitted_at DESC LIMIT 100
 )x),'[]'::jsonb));
END $$;
CREATE FUNCTION lityfied_studio.moderate_submission(session_digest text,submission uuid,decision text,note text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;actor_role text;s lityfied_studio.submissions%ROWTYPE;aid uuid;
BEGIN
 SELECT i.account_id,i.role INTO actor,actor_role FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL OR actor_role IS DISTINCT FROM 'owner' THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF submission IS NULL OR decision IS NULL OR decision NOT IN ('approved_for_review','rejected') OR note IS NULL OR length(btrim(note)) NOT BETWEEN 1 AND 500 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 SELECT account_id INTO aid FROM lityfied_studio.submissions WHERE id=submission;
 IF aid IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(aid::text,77));
 SELECT * INTO s FROM lityfied_studio.submissions WHERE id=submission FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF s.state<>'pending' THEN
 IF s.state=decision AND s.review_note=btrim(note) AND s.reviewed_by=actor THEN RETURN jsonb_build_object('status','duplicate'); END IF;
 RETURN jsonb_build_object('status','conflict');
 END IF;
 IF decision='approved_for_review' AND (s.ai_disclosure='unknown' OR s.likeness_disclosure='unknown' OR EXISTS(
   SELECT 1 FROM lityfied_studio.drafts d JOIN lityfied_studio.templates t ON t.id=d.template_id
   WHERE d.id=s.draft_id AND d.account_id=s.account_id AND (t.state<>'approved_metadata' OR NOT t.remix_permitted OR t.audience<>'adult' OR t.format<>s.format)
 )) THEN RETURN jsonb_build_object('status','rights_review_required'); END IF;
 UPDATE lityfied_studio.submissions SET state=decision,review_note=btrim(note),reviewed_by=actor,reviewed_at=now() WHERE id=submission;
 RETURN jsonb_build_object('status',decision);
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_studio FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_studio FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_studio FROM PUBLIC;
COMMIT;

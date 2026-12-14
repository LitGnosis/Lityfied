-- STAGING ONLY. Do not execute in production until the reviewed migration,
-- recipient suppression, restricted dispatcher, retention and hosted tests pass.
-- Existing lityfied_intake schema is required. No account or billing DB changes.
BEGIN;
CREATE TABLE lityfied_intake.acknowledgments (
 fingerprint text PRIMARY KEY REFERENCES lityfied_intake.inquiries(fingerprint) ON DELETE CASCADE,
 locale text NOT NULL CHECK (locale IN ('en','es','pt','fr','hi','ar')),
 consent_at timestamptz NOT NULL DEFAULT now(),
 status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','claimed','sent','review','suppressed')),
 claimed_at timestamptz,
 sent_at timestamptz,
 provider_message_id text UNIQUE,
 CHECK ((status='sent') = (sent_at IS NOT NULL AND provider_message_id IS NOT NULL))
);
REVOKE ALL ON lityfied_intake.acknowledgments FROM PUBLIC;
-- No stored recipient copy: the dispatcher must resolve the exact linked
-- inquiry's normalized email through a narrowly scoped reviewed interface.
-- No historical inquiries are backfilled. Retries never enqueue old consent.
CREATE FUNCTION lityfied_intake.submit_with_ack(fp text,k text,e text,o text,c text,d text,ack boolean,lang text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE decision text;
BEGIN
 IF ack IS NULL OR (ack AND (lang IS NULL OR lang NOT IN ('en','es','pt','fr','hi','ar')))
 OR (NOT ack AND lang IS NOT NULL) THEN
  RAISE EXCEPTION 'invalid acknowledgment choice' USING ERRCODE='22023';
 END IF;
 decision := lityfied_intake.submit(fp,k,e,o,c,d);
 IF decision='received' AND ack THEN
  INSERT INTO lityfied_intake.acknowledgments(fingerprint,locale) VALUES(fp,lang);
 END IF;
 RETURN decision;
END $$;
REVOKE ALL ON FUNCTION lityfied_intake.submit_with_ack(text,text,text,text,text,text,boolean,text) FROM PUBLIC;
COMMIT;
-- Deliberately no role grants, dispatcher, email sends, public flag changes,
-- or backfill. Add only narrowly scoped EXECUTE grants after integration tests.
-- Existing 30-day purge cascades to acknowledgment rows; verify in disposable DB.

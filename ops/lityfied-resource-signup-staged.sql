-- Review only. Apply in a dedicated sandbox database first. Run as its schema owner.
-- Explicitly grant USAGE and EXECUTE (not table access) to the dedicated application role afterward.
BEGIN;
CREATE SCHEMA IF NOT EXISTS lityfied_resources;
REVOKE ALL ON SCHEMA lityfied_resources FROM PUBLIC;
CREATE TABLE IF NOT EXISTS lityfied_resources.signups (
  email text PRIMARY KEY CHECK (length(email) BETWEEN 3 AND 254 AND email = lower(btrim(email))),
  consent_version text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT statement_timestamp(),
  suppressed_at timestamptz
);
REVOKE ALL ON lityfied_resources.signups FROM PUBLIC;
CREATE INDEX IF NOT EXISTS signups_consent_time_idx ON lityfied_resources.signups (consented_at);
CREATE OR REPLACE FUNCTION lityfied_resources.record_signup(p_email text, p_version text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF p_email IS NULL OR p_email <> lower(btrim(p_email)) OR length(p_email) NOT BETWEEN 3 AND 254
    OR p_email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
    OR p_version IS DISTINCT FROM 'intentional-kit-en-v1' THEN
    RAISE EXCEPTION 'Invalid resource-signup input' USING ERRCODE = '22023';
  END IF;
  -- Serialize the small intake so the rolling cap cannot be exceeded by concurrent writes.
  PERFORM pg_catalog.pg_advisory_xact_lock(67735041108329::bigint);
  IF EXISTS (SELECT 1 FROM lityfied_resources.signups WHERE email = p_email) THEN
    RETURN 'duplicate'; -- never clear an existing opt-out
  END IF;
  IF (SELECT count(*) FROM lityfied_resources.signups WHERE consented_at > statement_timestamp() - interval '1 hour') >= 60 THEN
    RETURN 'full';
  END IF;
  INSERT INTO lityfied_resources.signups(email, consent_version) VALUES (p_email, p_version);
  RETURN 'received';
END;
$$;
REVOKE ALL ON FUNCTION lityfied_resources.record_signup(text, text) FROM PUBLIC;
COMMIT;

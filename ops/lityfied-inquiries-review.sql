-- REVIEW ONLY. Apply only to a separately authorized Lityfied intake database.
BEGIN;
CREATE SCHEMA lityfied_intake;
REVOKE ALL ON SCHEMA lityfied_intake FROM PUBLIC;
CREATE TABLE lityfied_intake.inquiries (
 fingerprint text PRIMARY KEY CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
 kind text NOT NULL CHECK (kind IN ('licensing','wholesale','events','guild')),
 email text NOT NULL CHECK (length(email) BETWEEN 3 AND 254),
 organization text NOT NULL CHECK (length(organization) BETWEEN 1 AND 120),
 country text NOT NULL CHECK (country ~ '^[A-Z]{2}$'),
 details text NOT NULL CHECK (length(details) BETWEEN 15 AND 750),
 received_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX intake_received_at ON lityfied_intake.inquiries(received_at);
REVOKE ALL ON lityfied_intake.inquiries FROM PUBLIC;
CREATE FUNCTION lityfied_intake.submit(fp text,k text,e text,o text,c text,d text)
RETURNS text LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog AS $$
BEGIN
 -- Serialize admission, including global and normalized-email caps.
 PERFORM pg_advisory_xact_lock(702146,1);
 IF EXISTS(SELECT 1 FROM lityfied_intake.inquiries WHERE fingerprint=fp) THEN RETURN 'duplicate'; END IF;
 IF (SELECT count(*) FROM lityfied_intake.inquiries WHERE received_at>now()-interval '1 day')>=50
 OR (SELECT count(*) FROM lityfied_intake.inquiries WHERE email=e AND received_at>now()-interval '1 day')>=3
 THEN RETURN 'full'; END IF;
 INSERT INTO lityfied_intake.inquiries(fingerprint,kind,email,organization,country,details) VALUES(fp,k,e,o,c,d);
 RETURN 'received';
END $$;
REVOKE ALL ON FUNCTION lityfied_intake.submit(text,text,text,text,text,text) FROM PUBLIC;
-- An operator supplies three separate role identities; no grants are assumed.
CREATE VIEW lityfied_intake.owner_queue AS
 SELECT received_at, fingerprint AS reference, kind, email, organization, country, details
 FROM lityfied_intake.inquiries WHERE received_at >= now()-interval '30 days';
REVOKE ALL ON lityfied_intake.owner_queue FROM PUBLIC;
CREATE FUNCTION lityfied_intake.purge_expired() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $retention$
DECLARE deleted integer;
BEGIN
 DELETE FROM lityfied_intake.inquiries WHERE received_at < now()-interval '30 days';
 GET DIAGNOSTICS deleted = ROW_COUNT;
 RETURN deleted;
END $retention$;
REVOKE ALL ON FUNCTION lityfied_intake.purge_expired() FROM PUBLIC;
COMMIT;
-- DBA separately grants schema USAGE and EXECUTE on submit only to the application
-- role. Grant schema USAGE plus SELECT on owner_queue only to the verified owner
-- review role. Grant schema USAGE plus EXECUTE on purge_expired() only to the
-- distinct retention job role. Do not grant base-table permissions.

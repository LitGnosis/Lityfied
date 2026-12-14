-- Staging only. No worker grants, bridging, scheduled job or production application.
BEGIN;
ALTER TABLE lityfied_intake.acknowledgments ADD COLUMN claim_token uuid,
 ADD CONSTRAINT ack_claim_token_unique UNIQUE(claim_token);
CREATE TABLE lityfied_intake.ack_suppression_verdict(
 fingerprint text PRIMARY KEY REFERENCES lityfied_intake.acknowledgments(fingerprint) ON DELETE CASCADE,
 checked_at timestamptz NOT NULL,
 allowed boolean NOT NULL
);
REVOKE ALL ON lityfied_intake.ack_suppression_verdict FROM PUBLIC;
-- A separately authorized suppression verifier, never the sender, writes a
-- per-inquiry decision from the authoritative, current consent/suppression source.
CREATE FUNCTION lityfied_intake.record_ack_verdict(f text, permitted boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $v$
BEGIN
 PERFORM pg_advisory_xact_lock(702146,2);
 INSERT INTO lityfied_intake.ack_suppression_verdict(fingerprint,checked_at,allowed)
 SELECT a.fingerprint,clock_timestamp(),permitted FROM lityfied_intake.acknowledgments a
 WHERE a.fingerprint=f AND a.status='pending' AND permitted IS NOT NULL
 ON CONFLICT(fingerprint) DO UPDATE SET checked_at=EXCLUDED.checked_at,allowed=EXCLUDED.allowed;
 RETURN FOUND;
END $v$;
CREATE FUNCTION lityfied_intake.claim_ack(f text)
RETURNS TABLE(reference text,recipient text,locale text,claim_token uuid)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $c$
DECLARE destination text; token uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(702146,2);
 SELECT i.email INTO destination FROM lityfied_intake.inquiries i
 JOIN lityfied_intake.acknowledgments a USING(fingerprint)
 JOIN lityfied_intake.ack_suppression_verdict v USING(fingerprint)
 WHERE a.fingerprint=f AND a.status='pending' AND a.claim_token IS NULL
 AND a.locale IN ('en','es','pt','fr','hi','ar')
 AND a.consent_at>=i.received_at AND a.consent_at<=clock_timestamp()
 AND a.consent_at>clock_timestamp()-interval '24 hours'
 AND v.allowed AND v.checked_at BETWEEN clock_timestamp()-interval '30 seconds' AND clock_timestamp()
 AND i.email=lower(i.email) AND i.email ~ '^[[:alnum:]!#$%&*+=?^_`{|}~./-]+@[[:alnum:]-]+(\.[[:alnum:]-]+)+$';
 IF destination IS NULL THEN RETURN; END IF;
 IF (SELECT count(*) FROM lityfied_intake.acknowledgments a WHERE a.claimed_at>clock_timestamp()-interval '1 day')>=25
 OR EXISTS(SELECT 1 FROM lityfied_intake.acknowledgments a JOIN lityfied_intake.inquiries i USING(fingerprint)
   WHERE i.email=destination AND a.claimed_at>clock_timestamp()-interval '1 day') THEN RETURN; END IF;
 token:=gen_random_uuid();
 RETURN QUERY UPDATE lityfied_intake.acknowledgments a
 SET status='claimed',claimed_at=clock_timestamp(),claim_token=token WHERE a.fingerprint=f AND a.status='pending'
 RETURNING a.fingerprint,destination,a.locale,token;
END $c$;
CREATE FUNCTION lityfied_intake.settle_ack(f text,t uuid,outcome text,message_id text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=pg_catalog AS $s$
BEGIN
 IF ((outcome='sent' AND message_id ~ '^[A-Za-z0-9_-]{1,180}$') OR (outcome='review' AND message_id IS NULL))
 IS DISTINCT FROM TRUE THEN RETURN false; END IF;
 UPDATE lityfied_intake.acknowledgments a SET status=outcome,
 sent_at=CASE WHEN outcome='sent' THEN clock_timestamp() END, provider_message_id=message_id
 WHERE a.fingerprint=f AND a.claim_token=t AND a.status='claimed';
 RETURN FOUND;
END $s$;
REVOKE ALL ON FUNCTION lityfied_intake.record_ack_verdict(text,boolean) FROM PUBLIC;
REVOKE ALL ON FUNCTION lityfied_intake.claim_ack(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION lityfied_intake.settle_ack(text,uuid,text,text) FROM PUBLIC;
COMMIT;
-- Grant dispatcher EXECUTE claim/settle only, verifier verdict only, after gates.
-- Unknown transport outcome (timeout, 5xx, process crash): never reclaim or resend.
-- Before any provider attempt recheck authoritative suppression/consent for exact
-- recipient. If lookup unavailable, do not send. For ambiguous send, reconcile via
-- Sent with exact internal reference and recipient. Verified Sent can settle once;
-- otherwise settle review with null ID, no automatic retries or reset.

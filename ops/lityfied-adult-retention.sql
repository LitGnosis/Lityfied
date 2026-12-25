-- Apply once only to the specifically approved isolated adult Passport database.
-- Prune expired security metadata without deleting any account, customer state, or child data.
BEGIN;
CREATE FUNCTION lityfied_adult.prune_ephemeral() RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE cutoff timestamptz:=now(); removed_challenges integer; removed_invites integer; removed_buckets integer; removed_sessions integer;
BEGIN
 DELETE FROM lityfied_adult.challenges WHERE digest IN (SELECT digest FROM lityfied_adult.challenges WHERE expires_at<=cutoff ORDER BY expires_at LIMIT 5000 FOR UPDATE SKIP LOCKED);
 GET DIAGNOSTICS removed_challenges=ROW_COUNT;
 DELETE FROM lityfied_adult.invites WHERE digest IN (SELECT digest FROM lityfied_adult.invites WHERE expires_at<=cutoff OR consumed_at IS NOT NULL AND consumed_at<=cutoff-interval '7 days' ORDER BY expires_at LIMIT 5000 FOR UPDATE SKIP LOCKED);
 GET DIAGNOSTICS removed_invites=ROW_COUNT;
 DELETE FROM lityfied_adult.buckets WHERE key IN (SELECT key FROM lityfied_adult.buckets WHERE expires_at<=cutoff ORDER BY expires_at LIMIT 5000 FOR UPDATE SKIP LOCKED);
 GET DIAGNOSTICS removed_buckets=ROW_COUNT;
 DELETE FROM lityfied_adult.sessions WHERE digest IN (SELECT digest FROM lityfied_adult.sessions WHERE expires_at<=cutoff-interval '30 days' OR revoked_at IS NOT NULL AND revoked_at<=cutoff-interval '30 days' ORDER BY expires_at LIMIT 5000 FOR UPDATE SKIP LOCKED);
 GET DIAGNOSTICS removed_sessions=ROW_COUNT;
 RETURN jsonb_build_object('challenges',removed_challenges,'invites',removed_invites,'buckets',removed_buckets,'sessions',removed_sessions);
END $$;
REVOKE ALL ON FUNCTION lityfied_adult.prune_ephemeral() FROM PUBLIC;
COMMIT;

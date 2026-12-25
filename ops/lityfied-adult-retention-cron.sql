-- Isolated adult Passport DB only. One daily maintenance job; no HTTP/keepalive.
-- Supabase Free may pause this project; do not claim continuous availability.
BEGIN;
CREATE EXTENSION IF NOT EXISTS pg_cron WITH SCHEMA pg_catalog;
-- schedule() replaces the schedule for the same named job owned by the DBA.
SELECT cron.schedule('lityfied-adult-expired-security-metadata','35 9 * * *',
  $job$SELECT lityfied_adult.prune_ephemeral();
DELETE FROM cron.job_run_details WHERE jobid IN (SELECT jobid FROM cron.job WHERE jobname='lityfied-adult-expired-security-metadata' AND username=current_user) AND end_time<now()-interval '30 days';$job$);
COMMIT;

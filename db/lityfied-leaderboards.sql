-- Apply only in the explicitly authorized adult-account PostgreSQL database, after the adult schema.
-- Run as migration owner. Grant EXECUTE of listed functions ONLY to dedicated nonowner login.
BEGIN;
CREATE SCHEMA IF NOT EXISTS lityfied_leaderboards;
REVOKE ALL ON SCHEMA lityfied_leaderboards FROM PUBLIC;
CREATE TABLE IF NOT EXISTS lityfied_leaderboards.players (
 account_id uuid PRIMARY KEY,
 pseudonym text UNIQUE NOT NULL DEFAULT ('Player-'||substring(replace(gen_random_uuid()::text,'-',''),1,12)),
 last_issue timestamptz,
 last_seen timestamptz NOT NULL DEFAULT now()
);
-- The account FK provides actual erase-on-account-deletion, with no runtime privilege
-- across schemas. If orphaned rows exist, validation fails; never silently delete them.
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_constraint WHERE conname='leaderboard_adult_account_fk' AND conrelid='lityfied_leaderboards.players'::regclass) THEN
  ALTER TABLE lityfied_leaderboards.players ADD CONSTRAINT leaderboard_adult_account_fk FOREIGN KEY(account_id) REFERENCES lityfied_adult.accounts(id) ON DELETE CASCADE;
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS lityfied_leaderboards.challenges (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES lityfied_leaderboards.players(account_id) ON DELETE CASCADE,
 seed integer NOT NULL CHECK(seed BETWEEN 0 AND 2),
 ruleset text NOT NULL CHECK(ruleset='boundary-blitz-v1'),
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 used_at timestamptz,
 attempted_at timestamptz
);
ALTER TABLE lityfied_leaderboards.challenges ADD COLUMN IF NOT EXISTS attempted_at timestamptz;
CREATE INDEX IF NOT EXISTS leaderboard_challenges_owner_idx ON lityfied_leaderboards.challenges(account_id,issued_at);
CREATE TABLE IF NOT EXISTS lityfied_leaderboards.best_scores (
 account_id uuid NOT NULL REFERENCES lityfied_leaderboards.players(account_id) ON DELETE CASCADE,
 ruleset text NOT NULL CHECK(ruleset='boundary-blitz-v1'),
 score integer NOT NULL CHECK(score BETWEEN 1 AND 10000),
 elapsed_ms integer NOT NULL CHECK(elapsed_ms BETWEEN 1 AND 90000),
 achieved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(account_id,ruleset)
);
CREATE INDEX IF NOT EXISTS leaderboard_ranking_idx ON lityfied_leaderboards.best_scores(ruleset,score DESC,elapsed_ms,achieved_at);
ALTER TABLE lityfied_leaderboards.players ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_leaderboards.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_leaderboards.best_scores ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_leaderboards FROM PUBLIC;
CREATE OR REPLACE FUNCTION lityfied_leaderboards.issue(p_account uuid,p_seed integer)
RETURNS TABLE(challenge uuid,seed integer) LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE locked_at timestamptz;
BEGIN
 IF p_account IS NULL OR p_seed NOT BETWEEN 0 AND 2 THEN RETURN; END IF;
 INSERT INTO lityfied_leaderboards.players(account_id) VALUES(p_account) ON CONFLICT DO NOTHING;
 SELECT last_issue INTO locked_at FROM lityfied_leaderboards.players WHERE account_id=p_account FOR UPDATE;
 IF locked_at IS NOT NULL AND locked_at>clock_timestamp()-interval '30 seconds' THEN RETURN; END IF;
 DELETE FROM lityfied_leaderboards.challenges WHERE account_id=p_account AND issued_at<clock_timestamp()-interval '5 minutes';
 UPDATE lityfied_leaderboards.players SET last_issue=clock_timestamp(),last_seen=clock_timestamp() WHERE account_id=p_account;
 RETURN QUERY INSERT INTO lityfied_leaderboards.challenges(account_id,seed,ruleset) VALUES(p_account,p_seed,'boundary-blitz-v1') RETURNING id,lityfied_leaderboards.challenges.seed;
END;$$;
CREATE OR REPLACE FUNCTION lityfied_leaderboards.inspect(p_account uuid,p_challenge uuid)
RETURNS TABLE(seed integer,age_ms integer) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 UPDATE lityfied_leaderboards.challenges c SET attempted_at=clock_timestamp() WHERE c.id=p_challenge AND c.account_id=p_account AND c.used_at IS NULL AND c.attempted_at IS NULL AND c.issued_at>=clock_timestamp()-interval '5 minutes' AND c.ruleset='boundary-blitz-v1' RETURNING c.seed,floor(extract(epoch FROM clock_timestamp()-c.issued_at)*1000)::integer;
$$;
CREATE OR REPLACE FUNCTION lityfied_leaderboards.accept(p_account uuid,p_challenge uuid,p_score integer,p_elapsed integer)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE claimed uuid;
BEGIN
 IF p_score NOT BETWEEN 1 AND 10000 OR p_elapsed NOT BETWEEN 1 AND 90000 OR p_score IS NULL OR p_elapsed IS NULL THEN RETURN false; END IF;
 UPDATE lityfied_leaderboards.challenges SET used_at=clock_timestamp() WHERE id=p_challenge AND account_id=p_account AND used_at IS NULL AND attempted_at>=clock_timestamp()-interval '15 seconds' AND ruleset='boundary-blitz-v1' AND issued_at>=clock_timestamp()-interval '5 minutes' AND issued_at<=clock_timestamp()-make_interval(secs=>greatest(0,p_elapsed-250)/1000.0) RETURNING id INTO claimed;
 IF claimed IS NULL THEN RETURN false; END IF;
 INSERT INTO lityfied_leaderboards.best_scores(account_id,ruleset,score,elapsed_ms) VALUES(p_account,'boundary-blitz-v1',p_score,p_elapsed)
 ON CONFLICT(account_id,ruleset) DO UPDATE SET score=EXCLUDED.score,elapsed_ms=EXCLUDED.elapsed_ms,achieved_at=clock_timestamp()
 WHERE lityfied_leaderboards.best_scores.achieved_at<clock_timestamp()-interval '90 days' OR EXCLUDED.score>lityfied_leaderboards.best_scores.score OR (EXCLUDED.score=lityfied_leaderboards.best_scores.score AND EXCLUDED.elapsed_ms<lityfied_leaderboards.best_scores.elapsed_ms);
 RETURN true;
END;$$;
CREATE OR REPLACE FUNCTION lityfied_leaderboards.board()
RETURNS TABLE(pseudonym text,score integer,elapsed_ms integer) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT p.pseudonym,b.score,b.elapsed_ms FROM lityfied_leaderboards.best_scores b JOIN lityfied_leaderboards.players p USING(account_id)
 WHERE b.ruleset='boundary-blitz-v1' AND b.achieved_at>=clock_timestamp()-interval '90 days'
 ORDER BY b.score DESC,b.elapsed_ms,b.achieved_at,p.pseudonym LIMIT 50;
$$;
-- Personal best is independent of top-50 rank; no account ID, name or alias returned.
CREATE OR REPLACE FUNCTION lityfied_leaderboards.mine(p_account uuid)
RETURNS TABLE(score integer,elapsed_ms integer) LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT b.score,b.elapsed_ms FROM lityfied_leaderboards.best_scores b
 WHERE b.account_id=p_account AND b.ruleset='boundary-blitz-v1' AND b.achieved_at>=clock_timestamp()-interval '90 days';
$$;
CREATE OR REPLACE FUNCTION lityfied_leaderboards.erase(p_account uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN DELETE FROM lityfied_leaderboards.players WHERE account_id=p_account;RETURN true;END;$$;
-- Retention function is migration-owner only. No schedule or production access established here.
CREATE OR REPLACE FUNCTION lityfied_leaderboards.prune()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN DELETE FROM lityfied_leaderboards.challenges WHERE issued_at<clock_timestamp()-interval '5 minutes';DELETE FROM lityfied_leaderboards.best_scores WHERE achieved_at<clock_timestamp()-interval '90 days';DELETE FROM lityfied_leaderboards.players p WHERE last_seen<clock_timestamp()-interval '90 days' AND NOT EXISTS(SELECT 1 FROM lityfied_leaderboards.best_scores s WHERE s.account_id=p.account_id);END;$$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_leaderboards FROM PUBLIC;
COMMIT;
-- With owner-approved preexisting scoped login role, grant USAGE on this schema and EXECUTE
-- on each issue(uuid,integer), inspect(uuid,uuid), accept(uuid,uuid,integer,integer),
-- board(), mine(uuid), erase(uuid) function. Never grant table access or prune() to the web app.

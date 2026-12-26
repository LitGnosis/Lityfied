-- Isolated review candidate only. Requires staged adult schema; does not alter
-- existing leaderboard, accounts, family, checkout or Watch data. No seed/grants.
BEGIN;
CREATE SCHEMA lityfied_ranked;
REVOKE ALL ON SCHEMA lityfied_ranked FROM PUBLIC;
CREATE TABLE lityfied_ranked.consent(
 account_id uuid PRIMARY KEY REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0),
 enabled_at timestamptz
);
-- Kept through consent erase strictly to prevent immediate erase/start rate bypass.
-- This is minimal anti-abuse metadata, not gameplay history; expires after 30 s.
CREATE TABLE lityfied_ranked.throttle(
 account_id uuid PRIMARY KEY REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 next_issue_at timestamptz NOT NULL
);
CREATE TABLE lityfied_ranked.challenges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 generation bigint NOT NULL CHECK(generation>=0),
 seed integer NOT NULL CHECK(seed BETWEEN 0 AND 2),
 issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 attempted_at timestamptz,
 ruleset text NOT NULL DEFAULT 'boundary-blitz-v1' CHECK(ruleset='boundary-blitz-v1')
);
CREATE INDEX ranked_challenges_actor ON lityfied_ranked.challenges(account_id,issued_at);
CREATE TABLE lityfied_ranked.best(
 account_id uuid PRIMARY KEY REFERENCES lityfied_adult.accounts ON DELETE CASCADE,
 pseudonym text UNIQUE NOT NULL DEFAULT ('Player-'||substring(replace(gen_random_uuid()::text,'-',''),1,12)),
 score integer NOT NULL CHECK(score BETWEEN 1 AND 10000),
 elapsed_ms integer NOT NULL CHECK(elapsed_ms BETWEEN 1 AND 90000),
 achieved_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 xp integer GENERATED ALWAYS AS (least(100,score/100)) STORED
);
ALTER TABLE lityfied_ranked.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_ranked.throttle ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_ranked.challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_ranked.best ENABLE ROW LEVEL SECURITY;

-- Deterministic integer-ms replay of Boundary Blitz v1. Not a human/anti-bot
-- proof. No supplied score, XP, account ID, timestamps outside challenge age.
CREATE FUNCTION lityfied_ranked.replay(seed integer,events jsonb,finish_ms integer) RETURNS integer
LANGUAGE plpgsql IMMUTABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE seq integer[];ev jsonb;card integer;at_ms integer;prior integer:=-1;elapsed integer:=0;left_ms integer;step integer;remaining integer:=6000;
 rd integer:=1;incoming boolean:=true;energy integer:=9;shield integer:=150;composure integer:=100;score integer:=0;streak integer:=0;
 cooldown integer[]:=ARRAY[0,0,0,0,0];damage integer[]:=ARRAY[16,15,18,14];cost integer[]:=ARRAY[2,3,3,2,0];attack integer;won boolean:=false;
BEGIN
 IF seed IS NULL OR seed NOT BETWEEN 0 AND 2 OR events IS NULL OR jsonb_typeof(events)<>'array' OR finish_ms IS NULL OR finish_ms NOT BETWEEN 1 AND 90000 THEN RETURN NULL; END IF;
 IF jsonb_array_length(events) NOT BETWEEN 1 AND 120 OR octet_length(events::text)>16000 THEN RETURN NULL; END IF;
 seq:=CASE seed WHEN 0 THEN ARRAY[2,3,1,2,4,3,2,1,4] WHEN 1 THEN ARRAY[1,4,3,1,2,4,1,3,2] ELSE ARRAY[4,3,2,1,4,2,3,4,1] END;
 FOR ev IN SELECT value FROM jsonb_array_elements(events) LOOP
 IF won OR jsonb_typeof(ev)<>'object' OR NOT(ev ? 'atMs' AND ev ? 'card') OR (SELECT count(*) FROM jsonb_object_keys(ev))<>2 OR jsonb_typeof(ev->'atMs')<>'number' OR jsonb_typeof(ev->'card')<>'string' OR (ev->>'atMs')!~'^[0-9]{1,5}$' THEN RETURN NULL; END IF;
 at_ms:=(ev->>'atMs')::integer;
 IF at_ms<=prior OR at_ms>finish_ms THEN RETURN NULL; END IF;
 prior:=at_ms;card:=CASE ev->>'card' WHEN 'clarify' THEN 1 WHEN 'verify' THEN 2 WHEN 'limit' THEN 3 WHEN 'redirect' THEN 4 WHEN 'reset' THEN 5 ELSE 0 END;
 IF card=0 THEN RETURN NULL; END IF;
 left_ms:=at_ms-elapsed;
 WHILE left_ms>0 LOOP
  step:=least(left_ms,remaining,90000-elapsed);elapsed:=elapsed+step;left_ms:=left_ms-step;remaining:=remaining-step;
  IF elapsed>=90000 THEN RETURN NULL; END IF;
  IF remaining=0 THEN
   IF incoming THEN
    attack:=seq[((rd-1)%9)+1];composure:=greatest(0,composure-damage[attack]);streak:=0;incoming:=false;remaining:=950;
    IF composure=0 THEN RETURN NULL; END IF;
   ELSE
    rd:=rd+1;incoming:=true;remaining:=greatest(3600,6000-(rd-1)*220);energy:=least(10,energy+2);
   END IF;
  END IF;
 END LOOP;
 IF NOT incoming OR cooldown[card]>=rd OR energy<cost[card] THEN RETURN NULL; END IF;
 attack:=seq[((rd-1)%9)+1];energy:=energy-cost[card];cooldown[card]:=rd+1;
 IF card=5 THEN
  energy:=least(10,energy+4);composure:=least(100,greatest(0,composure-ceil(damage[attack]*.35)::integer+4));streak:=0;score:=score+12;
 ELSIF card=attack THEN
  shield:=greatest(0,shield-(22+CASE WHEN streak>=2 THEN 4 ELSE 0 END));streak:=streak+1;score:=score+90+streak*12;composure:=least(100,composure+2);
 ELSE
  shield:=greatest(0,shield-6);composure:=greatest(0,composure-ceil(damage[attack]*.62)::integer);streak:=0;score:=score+20;
 END IF;
 IF shield=0 THEN
  won:=true;score:=score+round(composure*2+(90000-elapsed)*.003)::integer;
 ELSIF composure=0 THEN RETURN NULL;
 ELSE incoming:=false;remaining:=950;
 END IF;
 END LOOP;
 IF NOT won OR prior<>finish_ms OR score NOT BETWEEN 1 AND 10000 THEN RETURN NULL; END IF;
 RETURN score;
END $$;

CREATE FUNCTION lityfied_ranked.set_consent(session_digest text,expected_generation bigint,enable boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF expected_generation IS NULL OR expected_generation<0 OR enable IS NULL THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,93));
 SELECT generation INTO g FROM lityfied_ranked.consent WHERE account_id=actor;g:=coalesce(g,0);
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g); END IF;
 IF enable THEN
  INSERT INTO lityfied_ranked.consent AS c(account_id,generation,enabled_at) VALUES(actor,g,clock_timestamp())
  ON CONFLICT(account_id) DO UPDATE SET enabled_at=coalesce(c.enabled_at,clock_timestamp());
  RETURN jsonb_build_object('status','enabled','generation',g);
 END IF;
 INSERT INTO lityfied_ranked.consent AS c(account_id,generation,enabled_at) VALUES(actor,g+1,NULL)
 ON CONFLICT(account_id) DO UPDATE SET generation=c.generation+1,enabled_at=NULL;
 DELETE FROM lityfied_ranked.challenges WHERE account_id=actor;
 DELETE FROM lityfied_ranked.best WHERE account_id=actor;
 DELETE FROM lityfied_ranked.throttle WHERE account_id=actor AND next_issue_at<=clock_timestamp();
 RETURN jsonb_build_object('status','cleared','generation',g+1);
END $$;
CREATE FUNCTION lityfied_ranked.issue(session_digest text,expected_generation bigint) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;sid uuid;challenge_id uuid;challenge_seed integer;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF expected_generation IS NULL OR expected_generation<0 THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,93));
 SELECT generation,enabled_at IS NOT NULL INTO g,enabled FROM lityfied_ranked.consent WHERE account_id=actor;
 IF NOT coalesce(enabled,false) THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g); END IF;
 IF EXISTS(SELECT 1 FROM lityfied_ranked.throttle t WHERE t.account_id=actor AND t.next_issue_at>clock_timestamp()) THEN RETURN jsonb_build_object('status','rate_limited'); END IF;
 DELETE FROM lityfied_ranked.challenges WHERE account_id=actor AND issued_at<clock_timestamp()-interval '5 minutes';
 IF (SELECT count(*) FROM lityfied_ranked.challenges c WHERE c.account_id=actor)>=10 THEN RETURN jsonb_build_object('status','rate_limited'); END IF;
 INSERT INTO lityfied_ranked.throttle AS t(account_id,next_issue_at) VALUES(actor,clock_timestamp()+interval '30 seconds')
 ON CONFLICT(account_id) DO UPDATE SET next_issue_at=EXCLUDED.next_issue_at;
 sid:=gen_random_uuid();challenge_seed:=get_byte(uuid_send(sid),15)%3;
 INSERT INTO lityfied_ranked.challenges(account_id,generation,seed) VALUES(actor,g,challenge_seed) RETURNING id INTO challenge_id;
 RETURN jsonb_build_object('status','issued','challenge',challenge_id,'seed',challenge_seed,'generation',g);
END $$;

CREATE FUNCTION lityfied_ranked.submit_run(session_digest text,expected_generation bigint,challenge uuid,events jsonb,finish_ms integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;c lityfied_ranked.challenges%ROWTYPE;computed integer;best_xp integer;age_ms bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 IF expected_generation IS NULL OR expected_generation<0 OR challenge IS NULL THEN RETURN jsonb_build_object('status','invalid'); END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,93));
 SELECT generation,enabled_at IS NOT NULL INTO g,enabled FROM lityfied_ranked.consent WHERE account_id=actor;
 IF NOT coalesce(enabled,false) THEN RETURN jsonb_build_object('status','consent_required'); END IF;
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict'); END IF;
 SELECT * INTO c FROM lityfied_ranked.challenges x WHERE x.id=challenge AND x.account_id=actor AND x.generation=g AND x.attempted_at IS NULL AND x.issued_at>=clock_timestamp()-interval '5 minutes' FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('status','not_found'); END IF;
 -- Consume before proof evaluation, including malformed/impossible attempts.
 UPDATE lityfied_ranked.challenges SET attempted_at=clock_timestamp() WHERE id=challenge;
 age_ms:=floor(extract(epoch FROM clock_timestamp()-c.issued_at)*1000);
 IF finish_ms IS NULL OR finish_ms>age_ms+250 OR finish_ms NOT BETWEEN 1 AND 90000 THEN RETURN jsonb_build_object('status','invalid_replay'); END IF;
 computed:=lityfied_ranked.replay(c.seed,events,finish_ms);
 IF computed IS NULL THEN RETURN jsonb_build_object('status','invalid_replay'); END IF;
 INSERT INTO lityfied_ranked.best AS b(account_id,score,elapsed_ms) VALUES(actor,computed,finish_ms)
 ON CONFLICT(account_id) DO UPDATE SET score=EXCLUDED.score,elapsed_ms=EXCLUDED.elapsed_ms,achieved_at=clock_timestamp()
 WHERE b.achieved_at<clock_timestamp()-interval '90 days' OR EXCLUDED.score>b.score OR (EXCLUDED.score=b.score AND EXCLUDED.elapsed_ms<b.elapsed_ms);
 SELECT xp INTO best_xp FROM lityfied_ranked.best b WHERE b.account_id=actor;
 RETURN jsonb_build_object('status','accepted','score',computed,'elapsed_ms',finish_ms,'best_xp',best_xp);
END $$;
-- Private read for another signed-in device. No caller-supplied account or score.
CREATE FUNCTION lityfied_ranked.personal_best(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid; result jsonb;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 SELECT jsonb_build_object('status','ok','best',
   CASE WHEN b.account_id IS NULL THEN NULL ELSE
    jsonb_build_object('score',b.score,'elapsed_ms',b.elapsed_ms,'xp',b.xp) END)
 INTO result FROM lityfied_ranked.consent c
 LEFT JOIN lityfied_ranked.best b ON b.account_id=c.account_id
   AND b.achieved_at>=clock_timestamp()-interval '90 days'
 WHERE c.account_id=actor AND c.enabled_at IS NOT NULL;
 RETURN coalesce(result,jsonb_build_object('status','consent_required'));
END $$;
CREATE FUNCTION lityfied_ranked.board(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found'); END IF;
 RETURN jsonb_build_object('status','ok','entries',coalesce((SELECT jsonb_agg(to_jsonb(x)) FROM (
 SELECT b.pseudonym,b.score,b.elapsed_ms,b.xp FROM lityfied_ranked.best b JOIN lityfied_ranked.consent c ON c.account_id=b.account_id WHERE c.enabled_at IS NOT NULL AND b.achieved_at>=clock_timestamp()-interval '90 days' ORDER BY b.score DESC,b.elapsed_ms,b.achieved_at,b.pseudonym LIMIT 50
 )x),'[]'::jsonb));
END $$;
CREATE FUNCTION lityfied_ranked.prune() RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 DELETE FROM lityfied_ranked.throttle WHERE next_issue_at<=clock_timestamp();
 DELETE FROM lityfied_ranked.challenges WHERE issued_at<clock_timestamp()-interval '5 minutes';
 DELETE FROM lityfied_ranked.best WHERE achieved_at<clock_timestamp()-interval '90 days';
END $$;

REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_ranked FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_ranked FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_ranked FROM PUBLIC;
COMMIT;

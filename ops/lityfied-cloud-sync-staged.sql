-- Additive isolated QA candidate only. Run after lityfied-adult-accounts.sql
-- and lityfied-watch-commerce-staged.sql in a separately approved database.
-- Never apply to an existing production/intake/commerce database by default.
BEGIN;
CREATE SCHEMA lityfied_sync;
REVOKE ALL ON SCHEMA lityfied_sync FROM PUBLIC;
-- No runtime writer to these owner-reviewed registries. Durations and epoch must
-- match the released deterministic public schedule exactly, not an arbitrary URL.
CREATE TABLE lityfied_sync.channels(
 channel_id text PRIMARY KEY CHECK(channel_id~'^[a-z][a-z0-9-]{1,39}$' AND channel_id!~'(^|-)(family|kids|glowville|lil-lit|lillit)(-|$)'),
 epoch_ms bigint NOT NULL CHECK(epoch_ms BETWEEN 946684800000 AND 4102444800000),
 durations_ms integer[] NOT NULL CHECK(array_ndims(durations_ms)=1 AND cardinality(durations_ms) BETWEEN 1 AND 40 AND array_position(durations_ms,NULL) IS NULL AND 600000<=ALL(durations_ms) AND 86400000>=ALL(durations_ms)),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_sync.passport_games(
 game_slug text PRIMARY KEY CHECK(game_slug~'^[a-z][a-z0-9-]{1,79}$' AND game_slug!~'(^|-)(family|kids|glowville|lil-lit|lillit)(-|$)'),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_sync.reminders(
 account_id uuid REFERENCES lityfied_watch.viewing_consent(account_id) ON DELETE CASCADE,
 channel_id text REFERENCES lityfied_sync.channels(channel_id) ON DELETE CASCADE,
 start_ms bigint CHECK(start_ms BETWEEN 946684800000 AND 4102444800000),
 wanted boolean NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,channel_id,start_ms)
);
CREATE TABLE lityfied_sync.passport_shards(
 account_id uuid REFERENCES lityfied_watch.viewing_consent(account_id) ON DELETE CASCADE,
 game_slug text REFERENCES lityfied_sync.passport_games(game_slug) ON DELETE CASCADE,
 local_shards integer NOT NULL CHECK(local_shards BETWEEN 0 AND 1000000000),
 revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,game_slug)
);
-- Completion flags only: no text, mood, note, prompt response, timestamp or search terms.
CREATE TABLE lityfied_sync.reflection_days(
 account_id uuid REFERENCES lityfied_watch.viewing_consent(account_id) ON DELETE CASCADE,
 day_number smallint CHECK(day_number BETWEEN 1 AND 30),
 completed boolean NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,day_number)
);
CREATE TABLE lityfied_sync.events(
 account_id uuid REFERENCES lityfied_watch.viewing_consent(account_id) ON DELETE CASCADE,
 event_id uuid, payload jsonb NOT NULL, result jsonb NOT NULL,
 PRIMARY KEY(account_id,event_id)
);
ALTER TABLE lityfied_sync.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_sync.passport_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_sync.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_sync.passport_shards ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_sync.reflection_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_sync.events ENABLE ROW LEVEL SECURITY;
-- The existing watch consent generation is the only sync switch. Its existing
-- erase function clears viewing and this trigger clears all additional state.
CREATE FUNCTION lityfied_sync.clear_on_generation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.generation<>OLD.generation OR (OLD.opted_in_at IS NOT NULL AND NEW.opted_in_at IS NULL) THEN
  DELETE FROM lityfied_sync.events WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_sync.reminders WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_sync.passport_shards WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_sync.reflection_days WHERE account_id=NEW.account_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cloud_sync_erase AFTER UPDATE OF generation,opted_in_at ON lityfied_watch.viewing_consent FOR EACH ROW EXECUTE FUNCTION lityfied_sync.clear_on_generation();
-- Exact immutable cyclic-program boundary; server separately matches current guide.
CREATE FUNCTION lityfied_sync.valid_slot(channel text,start_at bigint) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE epoch bigint; durations integer[];cycle bigint;pos bigint;offset_ms bigint:=0; len integer;
BEGIN
 SELECT c.epoch_ms,c.durations_ms INTO epoch,durations FROM lityfied_sync.channels c WHERE c.channel_id=channel AND c.active;
 IF NOT FOUND OR start_at IS NULL OR start_at NOT BETWEEN 946684800000 AND 4102444800000 THEN RETURN false; END IF;
 SELECT sum(n)::bigint INTO cycle FROM unnest(durations) AS n;
 pos:=mod(mod(start_at-epoch,cycle)+cycle,cycle);
 FOREACH len IN ARRAY durations LOOP IF pos=offset_ms THEN RETURN true;END IF;offset_ms:=offset_ms+len;END LOOP;
 RETURN false;
END $$;
-- Registry-only readiness, no private rows. Runtime compares exact public schedule.
CREATE FUNCTION lityfied_sync.registry() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT jsonb_build_object('channels',coalesce((SELECT jsonb_agg(jsonb_build_object('id',c.channel_id,'epoch',c.epoch_ms,'durations',c.durations_ms) ORDER BY c.channel_id) FROM lityfied_sync.channels c WHERE c.active),'[]'::jsonb),'games',coalesce((SELECT jsonb_agg(g.game_slug ORDER BY g.game_slug) FROM lityfied_sync.passport_games g WHERE g.active),'[]'::jsonb),'catalog_ready',EXISTS(SELECT 1 FROM lityfied_watch.catalog_items c WHERE c.audience='adult' AND c.state='active' AND c.rights_state='verified'))
$$;
CREATE FUNCTION lityfied_sync.list_state(session_digest text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;w jsonb;enabled boolean;now_ms bigint;
BEGIN
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 w:=lityfied_watch.list_viewing(session_digest);IF w->>'status'<>'ok' THEN RETURN w;END IF;
 enabled:=coalesce((w->>'opted_in')::boolean,false);now_ms:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
 RETURN w||jsonb_build_object('reminders',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT x.channel_id,x.start_ms,x.wanted,x.revision FROM lityfied_sync.reminders x JOIN lityfied_sync.channels c ON c.channel_id=x.channel_id WHERE x.account_id=actor AND enabled AND c.active AND x.start_ms>now_ms AND lityfied_sync.valid_slot(x.channel_id,x.start_ms) ORDER BY x.start_ms LIMIT 250) r),'[]'::jsonb),
 'passport_shards',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT x.game_slug,x.local_shards,x.revision,'self_reported'::text AS verification FROM lityfied_sync.passport_shards x JOIN lityfied_sync.passport_games g ON g.game_slug=x.game_slug WHERE x.account_id=actor AND enabled AND g.active ORDER BY x.game_slug LIMIT 100) s),'[]'::jsonb),
 'reflection_days',coalesce((SELECT jsonb_agg(to_jsonb(d)) FROM (SELECT x.day_number,x.completed,x.revision FROM lityfied_sync.reflection_days x WHERE x.account_id=actor AND enabled ORDER BY x.day_number) d),'[]'::jsonb));
END $$;
CREATE FUNCTION lityfied_sync.mutate(session_digest text,operation text,item text,start_at bigint,new_value integer,expected_generation bigint,expected_revision bigint,event uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;prior bigint;now_ms bigint;day_n smallint;payload_in jsonb;old_payload jsonb;old_result jsonb;answer jsonb;
BEGIN
 IF operation='watchlist' AND start_at IS NULL THEN RETURN lityfied_watch.mutate_viewing(session_digest,'watchlist',item,new_value,expected_generation,expected_revision,event);END IF;
 SELECT i.account_id INTO actor FROM lityfied_adult.identity(session_digest) i;
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF operation IS NULL OR operation NOT IN ('reminder','shards','reflection') OR item IS NULL OR length(item)>80 OR new_value IS NULL OR expected_generation IS NULL OR expected_generation<0 OR expected_revision IS NULL OR expected_revision<0 OR event IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 IF operation='reminder' THEN
  IF start_at IS NULL OR new_value NOT IN (0,1) THEN RETURN jsonb_build_object('status','invalid');END IF;
 ELSIF operation='shards' THEN
  IF start_at IS NOT NULL OR new_value NOT BETWEEN 0 AND 1000000000 THEN RETURN jsonb_build_object('status','invalid');END IF;
 ELSE
  IF start_at IS NOT NULL OR item!~'^([1-9]|[12][0-9]|30)$' OR new_value NOT IN (0,1) THEN RETURN jsonb_build_object('status','invalid');END IF;day_n:=item::smallint;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 SELECT generation,opted_in_at IS NOT NULL INTO g,enabled FROM lityfied_watch.viewing_consent WHERE account_id=actor;
 IF enabled IS DISTINCT FROM true THEN RETURN jsonb_build_object('status','consent_required');END IF;
 IF g IS DISTINCT FROM expected_generation THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 payload_in:=jsonb_build_object('operation',operation,'item',item,'start',start_at,'value',new_value,'generation',g,'revision',expected_revision);
 SELECT e.payload,e.result INTO old_payload,old_result FROM lityfied_sync.events e WHERE e.account_id=actor AND e.event_id=event;
 IF FOUND THEN IF old_payload IS DISTINCT FROM payload_in THEN RETURN jsonb_build_object('status','conflict');END IF;RETURN old_result||jsonb_build_object('status','duplicate');END IF;
 IF (SELECT count(*) FROM lityfied_sync.events e WHERE e.account_id=actor)>=5000 THEN RETURN jsonb_build_object('status','limit');END IF;
 IF operation='reminder' THEN
  now_ms:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF NOT lityfied_sync.valid_slot(item,start_at) THEN RETURN jsonb_build_object('status','not_found');END IF;
  IF start_at<=now_ms OR start_at>now_ms+604800000 THEN RETURN jsonb_build_object('status','invalid');END IF;
  DELETE FROM lityfied_sync.reminders x WHERE x.account_id=actor AND x.start_ms<now_ms-2592000000;
  SELECT x.revision INTO prior FROM lityfied_sync.reminders x WHERE x.account_id=actor AND x.channel_id=item AND x.start_ms=start_at;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  IF prior=0 AND (SELECT count(*) FROM lityfied_sync.reminders x WHERE x.account_id=actor)>=250 THEN RETURN jsonb_build_object('status','limit');END IF;
  IF new_value=1 AND NOT EXISTS(SELECT 1 FROM lityfied_sync.reminders x WHERE x.account_id=actor AND x.channel_id=item AND x.start_ms=start_at AND x.wanted) AND (SELECT count(*) FROM lityfied_sync.reminders x WHERE x.account_id=actor AND x.start_ms>now_ms AND x.wanted)>=12 THEN RETURN jsonb_build_object('status','limit');END IF;
  INSERT INTO lityfied_sync.reminders(account_id,channel_id,start_ms,wanted,revision) VALUES(actor,item,start_at,new_value=1,prior+1) ON CONFLICT(account_id,channel_id,start_ms) DO UPDATE SET wanted=excluded.wanted,revision=excluded.revision;
 ELSIF operation='shards' THEN
  IF NOT EXISTS(SELECT 1 FROM lityfied_sync.passport_games p WHERE p.game_slug=item AND p.active) THEN RETURN jsonb_build_object('status','not_found');END IF;
  SELECT x.revision INTO prior FROM lityfied_sync.passport_shards x WHERE x.account_id=actor AND x.game_slug=item;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  IF prior=0 AND (SELECT count(*) FROM lityfied_sync.passport_shards x WHERE x.account_id=actor)>=100 THEN RETURN jsonb_build_object('status','limit');END IF;
  INSERT INTO lityfied_sync.passport_shards(account_id,game_slug,local_shards,revision) VALUES(actor,item,new_value,prior+1) ON CONFLICT(account_id,game_slug) DO UPDATE SET local_shards=excluded.local_shards,revision=excluded.revision;
 ELSE
  SELECT x.revision INTO prior FROM lityfied_sync.reflection_days x WHERE x.account_id=actor AND x.day_number=day_n;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  INSERT INTO lityfied_sync.reflection_days(account_id,day_number,completed,revision) VALUES(actor,day_n,new_value=1,prior+1) ON CONFLICT(account_id,day_number) DO UPDATE SET completed=excluded.completed,revision=excluded.revision;
 END IF;
 answer:=jsonb_build_object('status','saved','revision',prior+1,'generation',g);
 INSERT INTO lityfied_sync.events VALUES(actor,event,payload_in,answer);RETURN answer;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_sync FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_sync FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_sync FROM PUBLIC;
COMMIT;

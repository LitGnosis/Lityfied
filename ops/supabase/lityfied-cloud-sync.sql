-- Standalone Supabase PostgreSQL/Auth alternative. Run once only in an approved
-- isolated Supabase project; never alongside the Render adapter. No provider
-- setup, signup, adult membership or reviewed catalog data is automatically created.
BEGIN;
CREATE SCHEMA lityfied_cloud_sync;
REVOKE ALL ON SCHEMA lityfied_cloud_sync FROM PUBLIC,anon,authenticated,service_role;
-- Provision only after verified adult consent/identity through a trusted operator.
-- Unverified Supabase signups and client metadata never create adult membership.
CREATE TABLE lityfied_cloud_sync.adult_members(
 account_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_cloud_sync.consent(
 account_id uuid PRIMARY KEY REFERENCES lityfied_cloud_sync.adult_members(account_id) ON DELETE CASCADE,
 generation bigint NOT NULL DEFAULT 0 CHECK(generation>=0), opted_in_at timestamptz
);
CREATE TABLE lityfied_cloud_sync.catalog_items(
 item_slug text PRIMARY KEY CHECK(item_slug~'^[a-z][a-z0-9-]{1,79}$' AND item_slug!~'(^|-)(family|kids|glowville|lil-lit|lillit)(-|$)'),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_cloud_sync.watchlist(
 account_id uuid REFERENCES lityfied_cloud_sync.consent(account_id) ON DELETE CASCADE,
 item_slug text REFERENCES lityfied_cloud_sync.catalog_items(item_slug) ON DELETE CASCADE,
 wanted boolean NOT NULL, revision bigint NOT NULL CHECK(revision>0), PRIMARY KEY(account_id,item_slug)
);
ALTER TABLE lityfied_cloud_sync.adult_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.consent ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.catalog_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.watchlist ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION lityfied_cloud_sync.actor() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
 SELECT m.account_id FROM lityfied_cloud_sync.adult_members m WHERE m.account_id=auth.uid() AND m.active
$$;
CREATE FUNCTION lityfied_cloud_sync.set_consent(expected_generation bigint,enable boolean) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;
BEGIN
 actor:=lityfied_cloud_sync.actor();IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF expected_generation IS NULL OR expected_generation<0 OR enable IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 IF actor IS DISTINCT FROM lityfied_cloud_sync.actor() THEN RETURN jsonb_build_object('status','not_found');END IF;
 SELECT generation INTO g FROM lityfied_cloud_sync.consent WHERE account_id=actor;g:=coalesce(g,0);
 IF expected_generation<>g THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 IF enable THEN
  INSERT INTO lityfied_cloud_sync.consent AS c(account_id,generation,opted_in_at) VALUES(actor,g,now()) ON CONFLICT(account_id) DO UPDATE SET opted_in_at=coalesce(c.opted_in_at,now());
  RETURN jsonb_build_object('status','enabled','generation',g);
 END IF;
 INSERT INTO lityfied_cloud_sync.consent AS c(account_id,generation,opted_in_at) VALUES(actor,g+1,NULL) ON CONFLICT(account_id) DO UPDATE SET generation=c.generation+1,opted_in_at=NULL;
 RETURN jsonb_build_object('status','cleared','generation',g+1);
END $$;
-- No runtime writer to these owner-reviewed registries. Durations and epoch must
-- match the released deterministic public schedule exactly, not an arbitrary URL.
CREATE TABLE lityfied_cloud_sync.channels(
 channel_id text PRIMARY KEY CHECK(channel_id~'^[a-z][a-z0-9-]{1,39}$' AND channel_id!~'(^|-)(family|kids|glowville|lil-lit|lillit)(-|$)'),
 epoch_ms bigint NOT NULL CHECK(epoch_ms BETWEEN 946684800000 AND 4102444800000),
 durations_ms integer[] NOT NULL CHECK(array_ndims(durations_ms)=1 AND cardinality(durations_ms) BETWEEN 1 AND 40 AND array_position(durations_ms,NULL) IS NULL AND 600000<=ALL(durations_ms) AND 86400000>=ALL(durations_ms)),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_cloud_sync.passport_games(
 game_slug text PRIMARY KEY CHECK(game_slug~'^[a-z][a-z0-9-]{1,79}$' AND game_slug!~'(^|-)(family|kids|glowville|lil-lit|lillit)(-|$)'),
 active boolean NOT NULL DEFAULT false
);
CREATE TABLE lityfied_cloud_sync.reminders(
 account_id uuid REFERENCES lityfied_cloud_sync.consent(account_id) ON DELETE CASCADE,
 channel_id text REFERENCES lityfied_cloud_sync.channels(channel_id) ON DELETE CASCADE,
 start_ms bigint CHECK(start_ms BETWEEN 946684800000 AND 4102444800000),
 wanted boolean NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,channel_id,start_ms)
);
CREATE TABLE lityfied_cloud_sync.passport_shards(
 account_id uuid REFERENCES lityfied_cloud_sync.consent(account_id) ON DELETE CASCADE,
 game_slug text REFERENCES lityfied_cloud_sync.passport_games(game_slug) ON DELETE CASCADE,
 local_shards integer NOT NULL CHECK(local_shards BETWEEN 0 AND 1000000000),
 revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,game_slug)
);
-- Completion flags only: no text, mood, note, prompt response, timestamp or search terms.
CREATE TABLE lityfied_cloud_sync.reflection_days(
 account_id uuid REFERENCES lityfied_cloud_sync.consent(account_id) ON DELETE CASCADE,
 day_number smallint CHECK(day_number BETWEEN 1 AND 30),
 completed boolean NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 PRIMARY KEY(account_id,day_number)
);
CREATE TABLE lityfied_cloud_sync.events(
 account_id uuid REFERENCES lityfied_cloud_sync.consent(account_id) ON DELETE CASCADE,
 event_id uuid, payload jsonb NOT NULL, result jsonb NOT NULL,
 PRIMARY KEY(account_id,event_id)
);
ALTER TABLE lityfied_cloud_sync.channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.passport_games ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.reminders ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.passport_shards ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.reflection_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE lityfied_cloud_sync.events ENABLE ROW LEVEL SECURITY;
-- Consent generation bump clears all private synced rows, including watchlists.
CREATE FUNCTION lityfied_cloud_sync.clear_on_generation() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.generation<>OLD.generation OR (OLD.opted_in_at IS NOT NULL AND NEW.opted_in_at IS NULL) THEN
  DELETE FROM lityfied_cloud_sync.events WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_cloud_sync.watchlist WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_cloud_sync.reminders WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_cloud_sync.passport_shards WHERE account_id=NEW.account_id;
  DELETE FROM lityfied_cloud_sync.reflection_days WHERE account_id=NEW.account_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cloud_sync_erase AFTER UPDATE OF generation,opted_in_at ON lityfied_cloud_sync.consent FOR EACH ROW EXECUTE FUNCTION lityfied_cloud_sync.clear_on_generation();
CREATE FUNCTION lityfied_cloud_sync.revoke_membership() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF OLD.active AND NOT NEW.active THEN
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.account_id::text,42));
  INSERT INTO lityfied_cloud_sync.consent AS c(account_id,generation,opted_in_at) VALUES(NEW.account_id,1,NULL)
  ON CONFLICT(account_id) DO UPDATE SET generation=c.generation+1,opted_in_at=NULL;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cloud_membership_revoked AFTER UPDATE OF active ON lityfied_cloud_sync.adult_members FOR EACH ROW EXECUTE FUNCTION lityfied_cloud_sync.revoke_membership();

-- Exact immutable cyclic-program boundary; server separately matches current guide.
CREATE FUNCTION lityfied_cloud_sync.valid_slot(channel text,start_at bigint) RETURNS boolean
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE epoch bigint; durations integer[];cycle bigint;pos bigint;offset_ms bigint:=0; len integer;
BEGIN
 SELECT c.epoch_ms,c.durations_ms INTO epoch,durations FROM lityfied_cloud_sync.channels c WHERE c.channel_id=channel AND c.active;
 IF NOT FOUND OR start_at IS NULL OR start_at NOT BETWEEN 946684800000 AND 4102444800000 THEN RETURN false; END IF;
 SELECT sum(n)::bigint INTO cycle FROM unnest(durations) AS n;
 pos:=mod(mod(start_at-epoch,cycle)+cycle,cycle);
 FOREACH len IN ARRAY durations LOOP IF pos=offset_ms THEN RETURN true;END IF;offset_ms:=offset_ms+len;END LOOP;
 RETURN false;
END $$;
CREATE FUNCTION lityfied_cloud_sync.list_state() RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;w jsonb;enabled boolean;now_ms bigint;g bigint;
BEGIN
 actor:=lityfied_cloud_sync.actor();
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 IF actor IS DISTINCT FROM lityfied_cloud_sync.actor() THEN RETURN jsonb_build_object('status','not_found');END IF;
 SELECT generation,opted_in_at IS NOT NULL INTO g,enabled FROM lityfied_cloud_sync.consent WHERE account_id=actor;
 enabled:=coalesce(enabled,false);g:=coalesce(g,0);
 w:=jsonb_build_object('status','ok','generation',g,'opted_in',enabled,'watchlist',coalesce((SELECT jsonb_agg(to_jsonb(v)) FROM (SELECT x.item_slug,x.wanted,x.revision FROM lityfied_cloud_sync.watchlist x JOIN lityfied_cloud_sync.catalog_items c ON c.item_slug=x.item_slug WHERE x.account_id=actor AND enabled AND c.active ORDER BY x.item_slug LIMIT 250) v),'[]'::jsonb));now_ms:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
 RETURN w||jsonb_build_object('reminders',coalesce((SELECT jsonb_agg(to_jsonb(r)) FROM (SELECT x.channel_id,x.start_ms,x.wanted,x.revision FROM lityfied_cloud_sync.reminders x JOIN lityfied_cloud_sync.channels c ON c.channel_id=x.channel_id WHERE x.account_id=actor AND enabled AND c.active AND x.start_ms>now_ms AND lityfied_cloud_sync.valid_slot(x.channel_id,x.start_ms) ORDER BY x.start_ms LIMIT 250) r),'[]'::jsonb),
 'passport_shards',coalesce((SELECT jsonb_agg(to_jsonb(s)) FROM (SELECT x.game_slug,x.local_shards,x.revision,'self_reported'::text AS verification FROM lityfied_cloud_sync.passport_shards x JOIN lityfied_cloud_sync.passport_games g ON g.game_slug=x.game_slug WHERE x.account_id=actor AND enabled AND g.active ORDER BY x.game_slug LIMIT 100) s),'[]'::jsonb),
 'reflection_days',coalesce((SELECT jsonb_agg(to_jsonb(d)) FROM (SELECT x.day_number,x.completed,x.revision FROM lityfied_cloud_sync.reflection_days x WHERE x.account_id=actor AND enabled ORDER BY x.day_number) d),'[]'::jsonb));
END $$;
CREATE FUNCTION lityfied_cloud_sync.mutate(operation text,item text,start_at bigint,new_value integer,expected_generation bigint,expected_revision bigint,event uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE actor uuid;g bigint;enabled boolean;prior bigint;now_ms bigint;day_n smallint;payload_in jsonb;old_payload jsonb;old_result jsonb;answer jsonb;
BEGIN
 actor:=lityfied_cloud_sync.actor();
 IF actor IS NULL THEN RETURN jsonb_build_object('status','not_found');END IF;
 IF operation IS NULL OR operation NOT IN ('watchlist','reminder','shards','reflection') OR item IS NULL OR length(item)>80 OR new_value IS NULL OR expected_generation IS NULL OR expected_generation<0 OR expected_revision IS NULL OR expected_revision<0 OR event IS NULL THEN RETURN jsonb_build_object('status','invalid');END IF;
 IF operation='reminder' THEN
  IF start_at IS NULL OR new_value NOT IN (0,1) THEN RETURN jsonb_build_object('status','invalid');END IF;
 ELSIF operation='watchlist' THEN
  IF start_at IS NOT NULL OR new_value NOT IN (0,1) THEN RETURN jsonb_build_object('status','invalid');END IF;
 ELSIF operation='shards' THEN
  IF start_at IS NOT NULL OR new_value NOT BETWEEN 0 AND 1000000000 THEN RETURN jsonb_build_object('status','invalid');END IF;
 ELSE
  IF start_at IS NOT NULL OR item!~'^([1-9]|[12][0-9]|30)$' OR new_value NOT IN (0,1) THEN RETURN jsonb_build_object('status','invalid');END IF;day_n:=item::smallint;
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(actor::text,42));
 IF actor IS DISTINCT FROM lityfied_cloud_sync.actor() THEN RETURN jsonb_build_object('status','not_found');END IF;
 SELECT generation,opted_in_at IS NOT NULL INTO g,enabled FROM lityfied_cloud_sync.consent WHERE account_id=actor;
 IF enabled IS DISTINCT FROM true THEN RETURN jsonb_build_object('status','consent_required');END IF;
 IF g IS DISTINCT FROM expected_generation THEN RETURN jsonb_build_object('status','conflict','generation',g);END IF;
 payload_in:=jsonb_build_object('operation',operation,'item',item,'start',start_at,'value',new_value,'generation',g,'revision',expected_revision);
 SELECT e.payload,e.result INTO old_payload,old_result FROM lityfied_cloud_sync.events e WHERE e.account_id=actor AND e.event_id=event;
 IF FOUND THEN IF old_payload IS DISTINCT FROM payload_in THEN RETURN jsonb_build_object('status','conflict');END IF;RETURN old_result||jsonb_build_object('status','duplicate');END IF;
 IF (SELECT count(*) FROM lityfied_cloud_sync.events e WHERE e.account_id=actor)>=5000 THEN RETURN jsonb_build_object('status','limit');END IF;
 IF operation='reminder' THEN
  now_ms:=floor(extract(epoch FROM clock_timestamp())*1000)::bigint;
  IF NOT lityfied_cloud_sync.valid_slot(item,start_at) THEN RETURN jsonb_build_object('status','not_found');END IF;
  IF start_at<=now_ms OR start_at>now_ms+604800000 THEN RETURN jsonb_build_object('status','invalid');END IF;
  DELETE FROM lityfied_cloud_sync.reminders x WHERE x.account_id=actor AND x.start_ms<now_ms-2592000000;
  SELECT x.revision INTO prior FROM lityfied_cloud_sync.reminders x WHERE x.account_id=actor AND x.channel_id=item AND x.start_ms=start_at;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  IF prior=0 AND (SELECT count(*) FROM lityfied_cloud_sync.reminders x WHERE x.account_id=actor)>=250 THEN RETURN jsonb_build_object('status','limit');END IF;
  IF new_value=1 AND NOT EXISTS(SELECT 1 FROM lityfied_cloud_sync.reminders x WHERE x.account_id=actor AND x.channel_id=item AND x.start_ms=start_at AND x.wanted) AND (SELECT count(*) FROM lityfied_cloud_sync.reminders x WHERE x.account_id=actor AND x.start_ms>now_ms AND x.wanted)>=12 THEN RETURN jsonb_build_object('status','limit');END IF;
  INSERT INTO lityfied_cloud_sync.reminders(account_id,channel_id,start_ms,wanted,revision) VALUES(actor,item,start_at,new_value=1,prior+1) ON CONFLICT(account_id,channel_id,start_ms) DO UPDATE SET wanted=excluded.wanted,revision=excluded.revision;
 ELSIF operation='watchlist' THEN
  IF NOT EXISTS(SELECT 1 FROM lityfied_cloud_sync.catalog_items c WHERE c.item_slug=item AND c.active) THEN RETURN jsonb_build_object('status','not_found');END IF;
  SELECT x.revision INTO prior FROM lityfied_cloud_sync.watchlist x WHERE x.account_id=actor AND x.item_slug=item;prior:=coalesce(prior,0);
  IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  IF prior=0 AND (SELECT count(*) FROM lityfied_cloud_sync.watchlist x WHERE x.account_id=actor)>=250 THEN RETURN jsonb_build_object('status','limit');END IF;
  INSERT INTO lityfied_cloud_sync.watchlist(account_id,item_slug,wanted,revision) VALUES(actor,item,new_value=1,prior+1) ON CONFLICT(account_id,item_slug) DO UPDATE SET wanted=excluded.wanted,revision=excluded.revision;
 ELSIF operation='shards' THEN
  IF NOT EXISTS(SELECT 1 FROM lityfied_cloud_sync.passport_games p WHERE p.game_slug=item AND p.active) THEN RETURN jsonb_build_object('status','not_found');END IF;
  SELECT x.revision INTO prior FROM lityfied_cloud_sync.passport_shards x WHERE x.account_id=actor AND x.game_slug=item;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  IF prior=0 AND (SELECT count(*) FROM lityfied_cloud_sync.passport_shards x WHERE x.account_id=actor)>=100 THEN RETURN jsonb_build_object('status','limit');END IF;
  INSERT INTO lityfied_cloud_sync.passport_shards(account_id,game_slug,local_shards,revision) VALUES(actor,item,new_value,prior+1) ON CONFLICT(account_id,game_slug) DO UPDATE SET local_shards=excluded.local_shards,revision=excluded.revision;
 ELSE
  SELECT x.revision INTO prior FROM lityfied_cloud_sync.reflection_days x WHERE x.account_id=actor AND x.day_number=day_n;
  prior:=coalesce(prior,0);IF prior<>expected_revision THEN RETURN jsonb_build_object('status','conflict','revision',prior,'generation',g);END IF;
  INSERT INTO lityfied_cloud_sync.reflection_days(account_id,day_number,completed,revision) VALUES(actor,day_n,new_value=1,prior+1) ON CONFLICT(account_id,day_number) DO UPDATE SET completed=excluded.completed,revision=excluded.revision;
 END IF;
 answer:=jsonb_build_object('status','saved','revision',prior+1,'generation',g);
 INSERT INTO lityfied_cloud_sync.events VALUES(actor,event,payload_in,answer);RETURN answer;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_cloud_sync FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA lityfied_cloud_sync FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_cloud_sync FROM PUBLIC,anon,authenticated,service_role;
-- Supabase PostgREST exposes public RPC functions (not the private schema).
-- No browser caller may supply an account ID or session digest.
CREATE FUNCTION public.lityfied_cloud_sync_state() RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$SELECT lityfied_cloud_sync.list_state()$$;
CREATE FUNCTION public.lityfied_cloud_sync_consent(expected_generation bigint,enable boolean) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$SELECT lityfied_cloud_sync.set_consent(expected_generation,enable)$$;
CREATE FUNCTION public.lityfied_cloud_sync_mutate(operation text,item text,start_at bigint,new_value integer,expected_generation bigint,expected_revision bigint,event uuid) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog AS $$SELECT lityfied_cloud_sync.mutate(operation,item,start_at,new_value,expected_generation,expected_revision,event)$$;
REVOKE ALL ON FUNCTION public.lityfied_cloud_sync_state(),public.lityfied_cloud_sync_consent(bigint,boolean),public.lityfied_cloud_sync_mutate(text,text,bigint,integer,bigint,bigint,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.lityfied_cloud_sync_state(),public.lityfied_cloud_sync_consent(bigint,boolean),public.lityfied_cloud_sync_mutate(text,text,bigint,integer,bigint,bigint,uuid) TO authenticated;
COMMIT;

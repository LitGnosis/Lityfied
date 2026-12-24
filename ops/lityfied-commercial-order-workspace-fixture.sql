-- STAGED QA ONLY. Apply to a fresh ephemeral PostgreSQL-compatible fixture
-- after lityfied-adult-accounts.sql; never mount or migrate production.
-- Actual Stripe IDs and credentials cannot satisfy these fixture gates.
BEGIN;
CREATE SCHEMA lityfied_commercial_fixture;
REVOKE ALL ON SCHEMA lityfied_commercial_fixture FROM PUBLIC;
CREATE TABLE lityfied_commercial_fixture.approved_quotes (
  quote_id text PRIMARY KEY CHECK(quote_id ~ '^quote_fixture_[a-z0-9_]{1,96}$'),
  session_id text NOT NULL UNIQUE CHECK(session_id ~ '^cs_test_fixture_[a-z0-9_]{1,96}$'),
  intent_id text NOT NULL UNIQUE CHECK(intent_id ~ '^pi_fixture_[a-z0-9_]{1,96}$'),
  price_id text NOT NULL CHECK(price_id ~ '^price_fixture_[a-z0-9_]{1,96}$'),
  client_id uuid NOT NULL REFERENCES lityfied_adult.accounts,
  owner_id uuid NOT NULL REFERENCES lityfied_adult.accounts,
  project_title text NOT NULL CHECK(length(trim(project_title)) BETWEEN 1 AND 120),
  subtotal_cents integer NOT NULL CHECK(subtotal_cents BETWEEN 1 AND 100000000),
  tax_cents integer NOT NULL CHECK(tax_cents BETWEEN 0 AND 100000000),
  approved_at timestamptz NOT NULL DEFAULT now(),
  CHECK(client_id <> owner_id)
);
CREATE TABLE lityfied_commercial_fixture.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id text NOT NULL UNIQUE REFERENCES lityfied_commercial_fixture.approved_quotes,
  workspace_id uuid NOT NULL UNIQUE REFERENCES lityfied_adult.deals,
  session_id text NOT NULL UNIQUE,
  intent_id text NOT NULL UNIQUE,
  amount_cents integer NOT NULL CHECK(amount_cents > 0),
  state text NOT NULL DEFAULT 'verified_local_review_only' CHECK(state='verified_local_review_only'),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE lityfied_commercial_fixture.events (
  event_id text PRIMARY KEY CHECK(event_id ~ '^evt_fixture_[a-z0-9_]{1,96}$'),
  order_id uuid NOT NULL REFERENCES lityfied_commercial_fixture.orders,
  recorded_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_commercial_fixture FROM PUBLIC;

-- A single atomic function call. The restricted webhook adapter cannot set
-- client/owner, alter a quote, assign a role, or read any other orders.
-- All canonical amounts/IDs must match the separately seeded approved quote.
CREATE FUNCTION lityfied_commercial_fixture.record_verified(
  event_ref text, session_ref text, quote_ref text, intent_ref text,
  price_ref text, subtotal integer, tax integer
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE
  q lityfied_commercial_fixture.approved_quotes%ROWTYPE;
  existing lityfied_commercial_fixture.orders%ROWTYPE;
  replay_order uuid;
  workspace uuid;
  new_order uuid;
BEGIN
  IF event_ref IS NULL OR event_ref !~ '^evt_fixture_[a-z0-9_]{1,96}$'
     OR session_ref IS NULL OR session_ref !~ '^cs_test_fixture_[a-z0-9_]{1,96}$'
     OR quote_ref IS NULL OR quote_ref !~ '^quote_fixture_[a-z0-9_]{1,96}$'
     OR intent_ref IS NULL OR intent_ref !~ '^pi_fixture_[a-z0-9_]{1,96}$'
     OR price_ref IS NULL OR price_ref !~ '^price_fixture_[a-z0-9_]{1,96}$'
     OR subtotal IS NULL OR tax IS NULL THEN RETURN 'unapproved'; END IF;
  SELECT * INTO q FROM lityfied_commercial_fixture.approved_quotes x WHERE x.quote_id=quote_ref FOR UPDATE;
  IF NOT FOUND OR q.session_id IS DISTINCT FROM session_ref
     OR q.intent_id IS DISTINCT FROM intent_ref OR q.price_id IS DISTINCT FROM price_ref
     OR q.subtotal_cents IS DISTINCT FROM subtotal OR q.tax_cents IS DISTINCT FROM tax
  THEN RETURN 'unmatched'; END IF;
  SELECT e.order_id INTO replay_order FROM lityfied_commercial_fixture.events e WHERE e.event_id=event_ref;
  SELECT * INTO existing FROM lityfied_commercial_fixture.orders o WHERE o.quote_id=q.quote_id;
  IF replay_order IS NOT NULL THEN
    IF replay_order=existing.id THEN RETURN 'duplicate_event'; END IF;
    RETURN 'event_conflict';
  END IF;
  IF existing.id IS NOT NULL THEN
    INSERT INTO lityfied_commercial_fixture.events(event_id,order_id) VALUES(event_ref,existing.id);
    RETURN 'duplicate_session';
  END IF;
  IF NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=q.owner_id AND a.role='owner' AND a.disabled_at IS NULL)
     OR NOT EXISTS(SELECT 1 FROM lityfied_adult.accounts a WHERE a.id=q.client_id AND a.role='client' AND a.disabled_at IS NULL)
  THEN RETURN 'unapproved'; END IF;
  -- Order review does not authorize production, legal terms, payouts, or delivery.
  -- The existing account workspace begins only at inquiry_received.
  INSERT INTO lityfied_adult.deals(client_id,title) VALUES(q.client_id,q.project_title) RETURNING id INTO workspace;
  INSERT INTO lityfied_adult.events(deal_id,actor,next_state) VALUES(workspace,q.owner_id,'inquiry_received');
  INSERT INTO lityfied_commercial_fixture.orders(quote_id,workspace_id,session_id,intent_id,amount_cents)
    VALUES(q.quote_id,workspace,q.session_id,q.intent_id,q.subtotal_cents+q.tax_cents) RETURNING id INTO new_order;
  INSERT INTO lityfied_commercial_fixture.events(event_id,order_id) VALUES(event_ref,new_order);
  RETURN 'verified_local_review_only';
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA lityfied_commercial_fixture FROM PUBLIC;
COMMIT;
-- Only in the isolated fixture, grant a dedicated role:
-- GRANT USAGE ON SCHEMA lityfied_commercial_fixture TO commercial_review_fixture;
-- GRANT EXECUTE ON FUNCTION lityfied_commercial_fixture.record_verified(text,text,text,text,text,integer,integer) TO commercial_review_fixture;
-- Never expose this schema in production or grant it to a client/intake role.

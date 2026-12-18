-- Apply only to an empty, dedicated Neon database named lityfied_sandbox.
-- Do not apply to a production branch or share a production connection string.
BEGIN;
DO $$
BEGIN
  IF current_database() <> 'lityfied_sandbox' THEN
    RAISE EXCEPTION 'Refusing to install sandbox schema on a non-sandbox database';
  END IF;
END $$;

CREATE SCHEMA IF NOT EXISTS lityfied_sandbox;
REVOKE ALL ON SCHEMA lityfied_sandbox FROM PUBLIC;

CREATE TABLE IF NOT EXISTS lityfied_sandbox.passport_accounts (
  account_id uuid PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS lityfied_sandbox.passport_progress (
  account_id uuid PRIMARY KEY REFERENCES lityfied_sandbox.passport_accounts(account_id) ON DELETE CASCADE,
  visits text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(visits) <= 12 AND array_position(visits, NULL) IS NULL
      AND visits <@ ARRAY['pillar-0','pillar-1','pillar-2','pillar-3','pillar-4','pillar-5','pillar-6','feature-0','feature-2','feature-3','feature-4','feature-5']::text[]),
  unlocks text[] NOT NULL DEFAULT '{}'
    CHECK (cardinality(unlocks) <= 3 AND array_position(unlocks, NULL) IS NULL
      AND unlocks <@ ARRAY['first-awakening-v1','illusion-breaker','sovereign-protector']::text[])
);

CREATE TABLE IF NOT EXISTS lityfied_sandbox.subscriptions (
  account_id uuid NOT NULL REFERENCES lityfied_sandbox.passport_accounts(account_id) ON DELETE CASCADE,
  subscription_id text PRIMARY KEY,
  tier text NOT NULL CHECK (tier IN ('sovereign-monthly','sovereign-annual')),
  status text NOT NULL,
  first_seen timestamptz NOT NULL DEFAULT now(),
  observed_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS subscriptions_access
  ON lityfied_sandbox.subscriptions (account_id, observed_at DESC)
  WHERE status IN ('active','trialing');

CREATE TABLE IF NOT EXISTS lityfied_sandbox.subscription_checkout_attempts (
  account_id uuid PRIMARY KEY REFERENCES lityfied_sandbox.passport_accounts(account_id) ON DELETE CASCADE,
  session_id text UNIQUE,
  request_key uuid NOT NULL,
  price_id text NOT NULL,
  tier text NOT NULL CHECK (tier IN ('sovereign-monthly','sovereign-annual')),
  expires_at timestamptz NOT NULL
);
REVOKE ALL ON ALL TABLES IN SCHEMA lityfied_sandbox FROM PUBLIC;

-- Grant USAGE and minimum table privileges to dedicated sandbox deployment roles
-- after reviewing the isolated Neon environment. Never expose credentials in browsers.
COMMIT;

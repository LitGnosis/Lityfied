-- Additive migration. Apply ONLY to a reviewed isolated test database first.
-- Run under a dedicated migration role; runtime role needs restricted table permissions.
BEGIN;
CREATE SCHEMA IF NOT EXISTS lgu_fulfillment;
CREATE TABLE IF NOT EXISTS lgu_fulfillment.events (
 event_id text PRIMARY KEY, event_type text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lgu_fulfillment.holds (
 payment_intent text PRIMARY KEY, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS lgu_fulfillment.orders (
 session_id text PRIMARY KEY, payment_intent text UNIQUE NOT NULL, buyer_email text NOT NULL,
 sku text NOT NULL, currency text NOT NULL, amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
 status text NOT NULL CHECK(status IN ('granted','held')),
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS lgu_orders_buyer ON lgu_fulfillment.orders (buyer_email,sku,status);
CREATE TABLE IF NOT EXISTS lgu_fulfillment.outbox (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 session_id text NOT NULL REFERENCES lgu_fulfillment.orders(session_id),
 message_type text NOT NULL CHECK(message_type IN ('download_ready','payment_hold')),
 created_at timestamptz NOT NULL DEFAULT now(), sent_at timestamptz,
 UNIQUE(session_id,message_type)
);
COMMIT;
-- No data-destructive down migration. To roll back, disable routes/webhook, retain records privately.
-- Do not grant schema/table access to anonymous, public-site or reviewer roles.
-- Additive delivery state migration (run once under migration role, safe to repeat).
BEGIN;
ALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS claimed_at timestamptz;
ALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS failed_at timestamptz;
ALTER TABLE lgu_fulfillment.outbox ADD COLUMN IF NOT EXISTS suppressed_at timestamptz;
COMMIT;
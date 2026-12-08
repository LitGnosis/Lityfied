ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS paid_until timestamptz;
ALTER TABLE workspaces ADD COLUMN IF NOT EXISTS billing_hold boolean NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS billing_orders (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id), sku text NOT NULL,
 mode text NOT NULL CHECK(mode IN ('payment','subscription')), price_id text NOT NULL,
 units bigint NOT NULL CHECK(units>=0), amount_cents bigint NOT NULL CHECK(amount_cents>0),
 session_id text UNIQUE, payment_intent text UNIQUE, state text NOT NULL DEFAULT 'open'
 CHECK(state IN ('open','paid','expired','failed')), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,id)
);
CREATE UNIQUE INDEX IF NOT EXISTS billing_single_pending_subscription ON billing_orders(workspace_id) WHERE mode='subscription' AND state='open';
CREATE TABLE IF NOT EXISTS credit_ledger (
 workspace_id uuid NOT NULL REFERENCES workspaces(id), reference text NOT NULL,
 delta bigint NOT NULL CHECK(delta<>0), created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,reference)
);
CREATE TABLE IF NOT EXISTS billing_inbox (
 id text PRIMARY KEY, event_type text NOT NULL, object_id text NOT NULL,
 customer_id text, state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','done')),
 attempts int NOT NULL DEFAULT 0, next_at timestamptz NOT NULL DEFAULT now(),
 created_at timestamptz NOT NULL DEFAULT now(), last_error text
);
CREATE INDEX IF NOT EXISTS billing_inbox_due ON billing_inbox(next_at) WHERE state='queued';

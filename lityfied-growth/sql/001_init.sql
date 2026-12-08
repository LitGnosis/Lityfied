CREATE TABLE IF NOT EXISTS workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, owner_email text NOT NULL,
 owner_phone text, owner_sms_verified boolean NOT NULL DEFAULT false, postal_address text NOT NULL DEFAULT '',
 stripe_customer text UNIQUE, stripe_subscription text UNIQUE, billing_status text NOT NULL DEFAULT 'trial',
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS api_keys (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 digest text UNIQUE NOT NULL, revoked_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS pages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 slug text UNIQUE NOT NULL, draft jsonb NOT NULL, published jsonb, published_at timestamptz,
 active boolean NOT NULL DEFAULT true, UNIQUE(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS leads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 page_id uuid NOT NULL, request_id uuid NOT NULL, name text NOT NULL, email text NOT NULL, phone text,
 message text NOT NULL DEFAULT '', email_opt_in boolean NOT NULL, sms_opt_in boolean NOT NULL,
 consent_text text NOT NULL, consent_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'new'
 CHECK(status IN ('new','contacted','qualified','won','lost')), value_cents bigint NOT NULL DEFAULT 0 CHECK(value_cents>=0),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(page_id,request_id), UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,page_id) REFERENCES pages(workspace_id,id)
);
CREATE INDEX IF NOT EXISTS leads_workspace_time ON leads(workspace_id,created_at DESC);
CREATE TABLE IF NOT EXISTS campaigns (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 offer jsonb NOT NULL, content jsonb NOT NULL, source text NOT NULL DEFAULT 'template',
 state text NOT NULL DEFAULT 'draft' CHECK(state IN ('draft','approved','ai_pending')),
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS enrollments (
 workspace_id uuid NOT NULL, campaign_id uuid NOT NULL, lead_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(workspace_id,campaign_id,lead_id), FOREIGN KEY(workspace_id,campaign_id) REFERENCES campaigns(workspace_id,id),
 FOREIGN KEY(workspace_id,lead_id) REFERENCES leads(workspace_id,id)
);
CREATE TABLE IF NOT EXISTS webhooks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 url text NOT NULL, secret text NOT NULL, active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS suppressions (
 workspace_id uuid NOT NULL REFERENCES workspaces(id), channel text NOT NULL, destination text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(workspace_id,channel,destination)
);
CREATE TABLE IF NOT EXISTS sms_stops (phone text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 kind text NOT NULL, payload jsonb NOT NULL, dedupe text UNIQUE NOT NULL, state text NOT NULL DEFAULT 'queued'
 CHECK(state IN ('queued','running','done','dead','uncertain')), attempts int NOT NULL DEFAULT 0,
 run_at timestamptz NOT NULL DEFAULT now(), lease_until timestamptz, error text, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS jobs_due ON jobs(state,run_at);
CREATE TABLE IF NOT EXISTS stripe_events (id text PRIMARY KEY, received_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS rate_buckets (bucket text NOT NULL, window_start bigint NOT NULL, hits int NOT NULL DEFAULT 1, PRIMARY KEY(bucket,window_start));
CREATE TABLE IF NOT EXISTS usage_events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 campaign_id uuid UNIQUE NOT NULL REFERENCES campaigns(id), units int NOT NULL DEFAULT 1, created_at timestamptz NOT NULL DEFAULT now());

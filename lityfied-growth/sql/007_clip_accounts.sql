CREATE TABLE clip_accounts (
    email text PRIMARY KEY,
    workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE clip_login_codes (
    email text PRIMARY KEY,
    challenge text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE clip_sessions (
    digest text PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces(id),
    expires_at timestamptz NOT NULL
);
CREATE INDEX clip_sessions_expiry ON clip_sessions(expires_at);

CREATE TABLE IF NOT EXISTS growth_identities (
    issuer text NOT NULL,
    subject text NOT NULL,
    workspace_id uuid NOT NULL UNIQUE REFERENCES workspaces(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (issuer, subject)
);

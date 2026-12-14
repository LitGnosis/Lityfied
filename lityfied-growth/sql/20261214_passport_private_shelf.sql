-- Manual private shelf. No scores, rewards, billing, tenancy from clients, or activity logs.
CREATE TABLE IF NOT EXISTS passport_private_shelf (
    workspace_id uuid NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
    title_id text NOT NULL CHECK (title_id IN ('archetype-wars','lantern-signal','perception-lab')),
    state text NOT NULL CHECK (state IN ('saved','started','finished')),
    PRIMARY KEY (workspace_id, title_id)
);

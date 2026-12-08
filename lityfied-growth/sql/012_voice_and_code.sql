CREATE TABLE unified_voice_profiles (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL REFERENCES workspaces(id),
 display_name text NOT NULL CHECK(length(display_name) BETWEEN 1 AND 120),
 provider_voice_id text NOT NULL CHECK(length(provider_voice_id) BETWEEN 1 AND 100),
 consent_reference text NOT NULL CHECK(length(consent_reference) BETWEEN 1 AND 240),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 revoked_at timestamptz,
 UNIQUE(workspace_id,provider_voice_id)
);

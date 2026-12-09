CREATE TABLE advanced_media_jobs (
    id uuid PRIMARY KEY,
    workspace_id uuid NOT NULL REFERENCES workspaces(id),
    request_id uuid NOT NULL,
    kind text NOT NULL CHECK (kind IN ('music','lip_sync')),
    payload jsonb NOT NULL,
    input_keys jsonb NOT NULL DEFAULT '{}'::jsonb,
    state text NOT NULL DEFAULT 'queued' CHECK (state IN ('queued','submitting','submitted','complete','failed','uncertain')),
    provider_task text,
    output_key text,
    result jsonb,
    error text,
    created_at timestamptz NOT NULL DEFAULT now(),
    submitted_at timestamptz,
    next_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    lease_id uuid,
    UNIQUE (workspace_id,request_id)
);
CREATE INDEX advanced_media_due ON advanced_media_jobs(state,next_at);
CREATE INDEX advanced_media_workspace ON advanced_media_jobs(workspace_id,created_at DESC);
CREATE UNIQUE INDEX advanced_media_one_active ON advanced_media_jobs(workspace_id)
WHERE state IN ('queued','submitting','submitted','uncertain');

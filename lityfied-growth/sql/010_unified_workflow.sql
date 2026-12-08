CREATE TABLE unified_jobs (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 request_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('chat','script','code','photo','voice','music','video')),
 payload jsonb NOT NULL,
 parent_id uuid,
 credits integer NOT NULL CHECK(credits BETWEEN 1 AND 10),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','failed','uncertain')),
 stage text NOT NULL DEFAULT 'plan',
 checkpoint jsonb NOT NULL DEFAULT '{}'::jsonb,
 result jsonb,
 error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 next_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz,
 completed_at timestamptz,
 UNIQUE(workspace_id,request_id), UNIQUE(workspace_id,id),
 FOREIGN KEY(workspace_id,parent_id) REFERENCES unified_jobs(workspace_id,id)
);
CREATE INDEX unified_jobs_due ON unified_jobs(next_at,created_at) WHERE state='queued';

CREATE TABLE creative_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 request_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('assistant','chapter','promo')),
 payload jsonb NOT NULL,
 credits integer NOT NULL CHECK(credits>0),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','uncertain','failed')),
 result jsonb,
 output_key text,
 created_at timestamptz NOT NULL DEFAULT now(),
 started_at timestamptz,
 completed_at timestamptz,
 UNIQUE(workspace_id,request_id), UNIQUE(workspace_id,id)
);
CREATE INDEX creative_due ON creative_jobs(created_at) WHERE state='queued';
CREATE TABLE creative_gallery (
 job_id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL,
 title text NOT NULL,
 description text NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','approved','withdrawn','rejected')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,job_id) REFERENCES creative_jobs(workspace_id,id)
);
CREATE INDEX creative_gallery_search ON creative_gallery USING gin(to_tsvector('simple',title||' '||description)) WHERE state='approved';

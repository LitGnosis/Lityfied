CREATE TABLE omni_runs (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 project_id uuid NOT NULL,
 request_id uuid NOT NULL,
 specification jsonb NOT NULL,
 credits integer NOT NULL CHECK(credits BETWEEN 1 AND 10),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,id), UNIQUE(workspace_id,request_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES unified_projects(workspace_id,id)
);
ALTER TABLE unified_jobs ADD COLUMN omni_run_id uuid;
ALTER TABLE unified_jobs ADD COLUMN depends_on uuid;
ALTER TABLE unified_jobs ADD CONSTRAINT unified_jobs_run_fk FOREIGN KEY(workspace_id,omni_run_id) REFERENCES omni_runs(workspace_id,id);
ALTER TABLE unified_jobs ADD CONSTRAINT unified_jobs_dependency_fk FOREIGN KEY(workspace_id,depends_on) REFERENCES unified_jobs(workspace_id,id);
CREATE INDEX unified_jobs_run ON unified_jobs(workspace_id,omni_run_id,created_at);

CREATE TABLE unified_projects (
 id uuid PRIMARY KEY,
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 context text NOT NULL DEFAULT '' CHECK(length(context)<=24000),
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,id)
);
ALTER TABLE unified_jobs ADD COLUMN project_id uuid;
ALTER TABLE unified_jobs ADD COLUMN project_context jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE unified_jobs ADD CONSTRAINT unified_jobs_project_fk FOREIGN KEY(workspace_id,project_id) REFERENCES unified_projects(workspace_id,id);
CREATE INDEX unified_jobs_project ON unified_jobs(workspace_id,project_id,created_at DESC);
ALTER TABLE unified_jobs DROP CONSTRAINT unified_jobs_kind_check;
ALTER TABLE unified_jobs ADD CONSTRAINT unified_jobs_kind_check CHECK(kind IN ('chat','script','code','photo','photo_edit','voice','music','video','research'));
CREATE TABLE unified_project_images (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, project_id uuid NOT NULL,
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 120),
 jpeg bytea NOT NULL CHECK(octet_length(jpeg) BETWEEN 1 AND 1500000),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,project_id) REFERENCES unified_projects(workspace_id,id),
 UNIQUE(workspace_id,id)
);

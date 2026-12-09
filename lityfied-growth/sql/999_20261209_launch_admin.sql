CREATE TABLE launch_admin_refunds (
 source text NOT NULL CHECK(source IN ('unified','advanced')),
 job_id uuid NOT NULL,
 workspace_id uuid NOT NULL REFERENCES workspaces(id),
 admin_workspace_id uuid NOT NULL REFERENCES workspaces(id),
 credits integer NOT NULL CHECK(credits>0),
 reason text NOT NULL CHECK(length(reason) BETWEEN 3 AND 500),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(source,job_id)
);

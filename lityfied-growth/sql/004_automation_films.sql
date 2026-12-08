ALTER TABLE pages ADD COLUMN IF NOT EXISTS followup_campaign_id uuid;
ALTER TABLE pages ADD CONSTRAINT pages_followup_campaign_fk FOREIGN KEY(workspace_id,followup_campaign_id) REFERENCES campaigns(workspace_id,id);
CREATE TABLE notification_deliveries (
 job_id uuid PRIMARY KEY REFERENCES jobs(id), provider text NOT NULL CHECK(provider IN ('resend','sendgrid','twilio')),
 payload jsonb NOT NULL, provider_id text, accepted_at timestamptz
);
CREATE TABLE films (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES workspaces(id),
 request_id uuid NOT NULL, title text NOT NULL, script text NOT NULL, style text NOT NULL,
 shot_count integer NOT NULL CHECK(shot_count BETWEEN 1 AND 1440), credits bigint NOT NULL CHECK(credits>0),
 state text NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','running','complete','failed','uncertain')),
 next_at timestamptz NOT NULL DEFAULT now(), error text, attempts integer NOT NULL DEFAULT 0,
 output_key text, completed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(workspace_id,request_id), UNIQUE(workspace_id,id)
);
CREATE INDEX films_due ON films(next_at) WHERE state IN ('queued','running');
CREATE TABLE film_shots (
 film_id uuid NOT NULL REFERENCES films(id), ordinal integer NOT NULL, excerpt text NOT NULL,
 stage text NOT NULL DEFAULT 'plan' CHECK(stage IN ('plan','plan_calling','image','image_calling','video','video_calling','poll','voice','voice_calling','encode','done')),
 plan jsonb, runway_task text, poll_started timestamptz, PRIMARY KEY(film_id,ordinal)
);

-- Existing in-progress films remain legacy five-second Runway jobs.
ALTER TABLE films ADD COLUMN engine text NOT NULL DEFAULT 'legacy_runway'
  CHECK (engine IN ('legacy_runway','heygen','longcat','runway'));
ALTER TABLE films ADD COLUMN duration_seconds integer;
UPDATE films SET duration_seconds=shot_count*5;
ALTER TABLE films ALTER COLUMN duration_seconds SET NOT NULL;
ALTER TABLE films ADD CONSTRAINT film_duration_check CHECK(duration_seconds BETWEEN 5 AND 7200 AND duration_seconds%5=0);
ALTER TABLE films ADD COLUMN estimated_cost_cents bigint NOT NULL DEFAULT 0 CHECK(estimated_cost_cents>=0);
ALTER TABLE film_shots ADD COLUMN duration_seconds integer NOT NULL DEFAULT 5 CHECK(duration_seconds IN (5,10,15));
CREATE TABLE cinema_credit_ledger (
    workspace_id uuid NOT NULL REFERENCES workspaces(id),
    reference text NOT NULL,
    delta bigint NOT NULL CHECK(delta<>0),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(workspace_id,reference)
);

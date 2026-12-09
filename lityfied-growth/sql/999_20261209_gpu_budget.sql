CREATE TABLE runpod_budget_reservations (
    id uuid PRIMARY KEY,
    kind text NOT NULL CHECK(kind IN ('image','image_edit','speech','video','music','lip_sync')),
    reserved_cents integer NOT NULL CHECK(reserved_cents>0),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX runpod_budget_created ON runpod_budget_reservations(created_at);

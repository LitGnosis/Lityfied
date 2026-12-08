ALTER TABLE films ADD COLUMN story_bible jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE film_shots ADD COLUMN scene_no integer;
ALTER TABLE film_shots ADD COLUMN scene_heading text NOT NULL DEFAULT '';
ALTER TABLE film_shots ADD COLUMN cast_names jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE film_shots ADD COLUMN location_names jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE INDEX film_shots_scene ON film_shots(film_id,scene_no,ordinal);

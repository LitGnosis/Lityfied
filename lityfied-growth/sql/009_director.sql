-- Additive migration; existing films and checkpoints stay intact.
ALTER TABLE films ADD COLUMN director_paused boolean NOT NULL DEFAULT false;
ALTER TABLE films ADD COLUMN director_revision integer NOT NULL DEFAULT 0 CHECK(director_revision>=0);
ALTER TABLE film_shots ADD COLUMN director_snapshot jsonb;
CREATE TABLE film_director_commands (
 film_id uuid NOT NULL,
 workspace_id uuid NOT NULL,
 request_id uuid NOT NULL,
 revision integer NOT NULL CHECK(revision>0),
 action text NOT NULL CHECK(action IN ('note','pause','resume')),
 scene_no integer CHECK(scene_no>0),
 instruction text NOT NULL DEFAULT '' CHECK(length(instruction)<=1200),
 visual_style text CHECK(visual_style IN ('custom','sketch','cartoon','anime','3d_animation','claymation','live_action','documentary')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(film_id,revision), UNIQUE(film_id,request_id),
 FOREIGN KEY(workspace_id,film_id) REFERENCES films(workspace_id,id)
);
CREATE INDEX film_director_commands_scope ON film_director_commands(film_id,scene_no,revision) WHERE action='note';

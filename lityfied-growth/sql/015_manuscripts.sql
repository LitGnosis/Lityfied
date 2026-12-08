CREATE TABLE cinema_manuscripts (
 id uuid PRIMARY KEY, workspace_id uuid NOT NULL, project_id uuid NOT NULL,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 checksum text NOT NULL CHECK(length(checksum)=64),
 word_count integer NOT NULL CHECK(word_count BETWEEN 1 AND 150000),
 character_count integer NOT NULL CHECK(character_count BETWEEN 1 AND 1800000),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,project_id) REFERENCES unified_projects(workspace_id,id),
 UNIQUE(workspace_id,id)
);
CREATE TABLE cinema_manuscript_chunks (
 manuscript_id uuid NOT NULL REFERENCES cinema_manuscripts(id) ON DELETE CASCADE,
 ordinal integer NOT NULL CHECK(ordinal>=0),
 heading text NOT NULL,
 source_text text NOT NULL CHECK(length(source_text) BETWEEN 1 AND 18000),
 words integer NOT NULL CHECK(words>0),
 PRIMARY KEY(manuscript_id,ordinal)
);
CREATE INDEX cinema_manuscript_search ON cinema_manuscript_chunks USING gin(to_tsvector('simple'::regconfig,source_text));

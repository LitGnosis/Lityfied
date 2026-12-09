"""Bounded native audio outputs."""
from alembic import op
revision='creator_022_native_assets'
down_revision='creator_021_pilot_images'
branch_labels=None
depends_on=None
def upgrade():
    op.execute("""CREATE TABLE public.native_assets (
        job_id uuid NOT NULL REFERENCES public.unified_jobs(id) ON DELETE CASCADE,
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        name text NOT NULL CHECK(name IN ('voice.mp3','track.mp3','captions.srt')),
        data bytea NOT NULL CHECK(octet_length(data) BETWEEN 1 AND 8000000),
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(job_id,name)
    )""")
def downgrade():raise RuntimeError('Destructive downgrade prohibited')

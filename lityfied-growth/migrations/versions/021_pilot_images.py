"""Small private owner-pilot JPEGs; not a replacement for feature-film storage."""
from alembic import op
revision='creator_021_pilot_images'
down_revision='creator_020_github_sync'
branch_labels=None
depends_on=None
def upgrade():
    op.execute("""CREATE TABLE public.pilot_images (
        job_id uuid PRIMARY KEY REFERENCES public.unified_jobs(id) ON DELETE CASCADE,
        workspace_id uuid NOT NULL REFERENCES public.workspaces(id) ON DELETE CASCADE,
        data bytea NOT NULL CHECK(octet_length(data) BETWEEN 1 AND 8000000),
        created_at timestamptz NOT NULL DEFAULT now()
    )""")
def downgrade():raise RuntimeError('Destructive downgrade prohibited')

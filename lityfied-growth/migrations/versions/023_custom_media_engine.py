"""Add custom engine without altering or deleting historical film rows."""
from alembic import op
revision='creator_023_custom_media_engine'
down_revision='creator_022_native_assets'
branch_labels=None
depends_on=None
def upgrade():
    op.execute("ALTER TABLE public.films DROP CONSTRAINT IF EXISTS films_engine_check")
    op.execute("ALTER TABLE public.films ADD CONSTRAINT films_engine_check CHECK(engine IN ('legacy_runway','heygen','longcat','runway','custom'))")
def downgrade():raise RuntimeError('Destructive downgrade prohibited')

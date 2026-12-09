"""Signed GitHub delivery tracking."""
from alembic import op
import sqlalchemy as sa
revision='creator_020_github_sync'
down_revision='creator_019_firefly'
branch_labels=None
depends_on=None

def upgrade():
    op.create_table('github_push_deliveries',
        sa.Column('delivery_id',sa.Text(),primary_key=True),
        sa.Column('commit_sha',sa.Text(),nullable=False),
        sa.Column('received_at',sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()),schema='public')
    op.create_index('github_push_commit_idx','github_push_deliveries',['commit_sha'],schema='public')
def downgrade():raise RuntimeError('Destructive downgrade prohibited')

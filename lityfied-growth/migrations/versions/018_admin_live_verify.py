"""Durable administrator-only live verification runs."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
revision='creator_018_live_verify'
down_revision='creator_017_vault'
branch_labels=None
depends_on=None

def upgrade():
    op.create_table('admin_live_verifications',
        sa.Column('id',postgresql.UUID(as_uuid=True),primary_key=True),
        sa.Column('state',sa.Text(),nullable=False,server_default='queued'),
        sa.Column('generate',sa.Boolean(),nullable=False),
        sa.Column('report',postgresql.JSONB(),nullable=False,server_default=sa.text("'{}'::jsonb")),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()),
        sa.Column('started_at',sa.DateTime(timezone=True)),
        sa.Column('finished_at',sa.DateTime(timezone=True)),
        sa.CheckConstraint("state IN ('queued','running','passed','failed','uncertain')",name='admin_verify_state'),
        schema='public')
    op.create_index('admin_verify_created_idx','admin_live_verifications',['created_at'],schema='public')

def downgrade():raise RuntimeError('Destructive downgrade prohibited; roll back application only')

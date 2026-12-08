"""Add tenant-scoped Creator Lab cloud vault."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
revision='creator_017_vault'
down_revision='ld_016_phase1'
branch_labels=None
depends_on=None

def upgrade():
    op.create_table('creator_projects',
        sa.Column('workspace_id',postgresql.UUID(as_uuid=True),sa.ForeignKey('public.workspaces.id',ondelete='CASCADE'),primary_key=True),
        sa.Column('id',postgresql.UUID(as_uuid=True),primary_key=True),
        sa.Column('project',postgresql.JSONB(),nullable=False),
        sa.Column('client_updated_at',sa.DateTime(timezone=True),nullable=False),
        sa.Column('deleted_at',sa.DateTime(timezone=True),nullable=True),
        schema='public')
    op.create_index('creator_projects_updated_idx','creator_projects',['workspace_id','client_updated_at'],schema='public')

def downgrade():
    raise RuntimeError('Destructive downgrade prohibited; roll back application only')

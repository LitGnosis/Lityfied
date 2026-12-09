"""Firefly job reservations and private input staging."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
revision='creator_019_firefly'
down_revision='creator_018_live_verify'
branch_labels=None
depends_on=None

def upgrade():
    U=postgresql.UUID(as_uuid=True)
    op.create_table('firefly_jobs',
        sa.Column('id',U,primary_key=True),
        sa.Column('workspace_id',U,sa.ForeignKey('public.workspaces.id',ondelete='CASCADE'),nullable=False),
        sa.Column('request_id',U,nullable=False),
        sa.Column('operation',sa.Text(),nullable=False),
        sa.Column('payload',postgresql.JSONB(),nullable=False),
        sa.Column('credits',sa.Integer(),nullable=False),
        sa.Column('state',sa.Text(),nullable=False,server_default='queued'),
        sa.Column('provider_job_id',sa.Text()),
        sa.Column('error',sa.Text()),
        sa.Column('created_at',sa.DateTime(timezone=True),nullable=False,server_default=sa.func.now()),
        sa.Column('started_at',sa.DateTime(timezone=True)),
        sa.Column('finished_at',sa.DateTime(timezone=True)),
        sa.UniqueConstraint('workspace_id','request_id'),
        sa.CheckConstraint("operation IN ('generate','fill','expand')"),
        sa.CheckConstraint("state IN ('queued','running','complete','failed','uncertain')"),
        sa.CheckConstraint('credits>0'),schema='public')
    op.create_index('firefly_jobs_state_created_idx','firefly_jobs',['state','created_at'],schema='public')
    op.create_table('firefly_inputs',
        sa.Column('job_id',U,sa.ForeignKey('public.firefly_jobs.id',ondelete='CASCADE'),primary_key=True),
        sa.Column('role',sa.Text(),primary_key=True),
        sa.Column('data',sa.LargeBinary(),nullable=False),
        sa.CheckConstraint("role IN ('source','mask','style','structure')"),schema='public')

def downgrade():raise RuntimeError('Destructive downgrade prohibited')

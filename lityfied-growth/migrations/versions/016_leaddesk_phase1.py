"""Add email verification and per-page notifications and webhooks."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql
revision='ld_016_phase1'
down_revision='ld_015_baseline'
branch_labels=None
depends_on=None
S='public'
UUID=postgresql.UUID(as_uuid=True)
TS=sa.DateTime(timezone=True)
def upgrade():
    op.add_column('workspaces',sa.Column('owner_email_verified_at',TS,nullable=True),schema=S)
    op.add_column('workspaces',sa.Column('verified_owner_email',sa.Text(),nullable=True),schema=S)
    op.create_table('leaddesk_email_verifications',
        sa.Column('id',UUID,primary_key=True,server_default=sa.text('gen_random_uuid()')),
        sa.Column('workspace_id',UUID,nullable=False),
        sa.Column('email',sa.Text(),nullable=False),
        sa.Column('token_hash',sa.Text(),nullable=False),
        sa.Column('expires_at',TS,nullable=False),
        sa.Column('used_at',TS,nullable=True),
        sa.Column('created_at',TS,nullable=False,server_default=sa.func.now()),
        sa.ForeignKeyConstraint(['workspace_id'],['public.workspaces.id'],name='ld_verification_workspace_fk',ondelete='CASCADE'),
        sa.UniqueConstraint('token_hash',name='ld_verification_token_uq'),schema=S)
    op.create_index('leaddesk_verification_workspace_idx','leaddesk_email_verifications',['workspace_id','expires_at'],schema=S)
    op.create_table('leaddesk_page_notifications',
        sa.Column('page_id',UUID,primary_key=True),
        sa.Column('workspace_id',UUID,nullable=False),
        sa.Column('owner_alert_enabled',sa.Boolean(),nullable=False,server_default=sa.true()),
        sa.Column('customer_reply_enabled',sa.Boolean(),nullable=False,server_default=sa.false()),
        sa.Column('reply_subject',sa.Text(),nullable=False,server_default='We received your inquiry'),
        sa.Column('reply_body',sa.Text(),nullable=False,server_default='Thank you for contacting us. We will be in touch shortly.'),
        sa.Column('updated_at',TS,nullable=False,server_default=sa.func.now()),
        sa.ForeignKeyConstraint(['workspace_id','page_id'],['public.pages.workspace_id','public.pages.id'],name='ld_notification_page_fk',ondelete='CASCADE'),
        sa.CheckConstraint('length(reply_subject) BETWEEN 1 AND 120',name='ld_reply_subject_length'),
        sa.CheckConstraint('length(reply_body) BETWEEN 1 AND 2000',name='ld_reply_body_length'),schema=S)
    op.add_column('webhooks',sa.Column('page_id',UUID,nullable=True),schema=S)
    op.create_foreign_key('webhooks_workspace_page_fk','webhooks','pages',['workspace_id','page_id'],['workspace_id','id'],source_schema=S,referent_schema=S,ondelete='CASCADE')
    op.create_index('webhooks_page_idx','webhooks',['workspace_id','page_id'],schema=S,postgresql_where=sa.text('active = TRUE'))
def downgrade():raise RuntimeError('Destructive downgrade prohibited; roll back application only')

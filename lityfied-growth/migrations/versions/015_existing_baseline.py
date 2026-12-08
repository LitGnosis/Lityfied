"""Adopt existing migrations, without replay."""
revision='ld_015_baseline'
down_revision=None
branch_labels=None
depends_on=None
def upgrade():pass
def downgrade():raise RuntimeError('Forward only')

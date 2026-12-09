"""Validate legacy ledger and required tenant-scoped schema before any DDL."""
import sqlalchemy as sa
LEGACY=frozenset('''001_init.sql 002_billing.sql 003_identity.sql
004_automation_films.sql 005_cinema_economics.sql 006_story_bible.sql
007_clip_accounts.sql 008_creative_studio.sql 009_director.sql
010_unified_workflow.sql 011_project_workspace.sql 012_voice_and_code.sql
013_omni_runs.sql 014_office.sql 015_manuscripts.sql'''.split())
REQUIRED={'workspaces':{'id','owner_email'},'pages':{'id','workspace_id','slug'},'leads':{'id','workspace_id','page_id','request_id'},'webhooks':{'id','workspace_id','url','secret','active'},'jobs':{'id','workspace_id','kind','dedupe'},'api_keys':{'id','workspace_id','digest'},'notification_deliveries':{'job_id','provider'},'suppressions':{'workspace_id','channel','destination'},'growth_identities':{'issuer','subject','workspace_id'},'clip_accounts':{'email','workspace_id'},'clip_sessions':{'digest','workspace_id'},'cinema_manuscripts':{'id','project_id'}}
NEW={'workspaces':{'owner_email_verified_at','verified_owner_email'},'webhooks':{'page_id'}}
NEW_TABLES={'leaddesk_email_verifications','leaddesk_page_notifications'}
VERSION_TABLE='leaddesk_alembic_version'
BASELINE='ld_015_baseline'
PHASE1='ld_016_phase1'
VAULT='creator_017_vault'
VERIFY='creator_018_live_verify'
FIREFLY='creator_019_firefly'
GITHUB='creator_020_github_sync'
IMAGES='creator_021_pilot_images'
AUDIO='creator_022_native_assets'
HEAD='creator_023_custom_media_engine'
REVISIONS=(BASELINE,PHASE1,VAULT,VERIFY,FIREFLY,GITHUB,IMAGES,AUDIO,HEAD)
def check_legacy(conn):
    if conn.dialect.name!='postgresql' or conn.execute(sa.text('SELECT current_schema()')).scalar_one()!='public':raise RuntimeError('Unexpected database or schema')
    i=sa.inspect(conn);tables=set(i.get_table_names(schema='public'))
    if 'schema_migrations' not in tables:raise RuntimeError('Missing legacy ledger')
    ledger=set(conn.execute(sa.text('SELECT name FROM public.schema_migrations')).scalars())
    advanced_migration='999_20261209_advanced_media.sql'
    budget_migration='999_20261209_gpu_budget.sql'
    launch_migration='999_20261209_launch_admin.sql'
    if ledger not in (LEGACY,LEGACY|{advanced_migration},LEGACY|{advanced_migration,budget_migration},LEGACY|{advanced_migration,budget_migration,launch_migration}):raise RuntimeError('Unexpected legacy migration history; stop')
    if launch_migration in ledger:
        if 'launch_admin_refunds' not in tables or not {'source','job_id','workspace_id','admin_workspace_id','credits','reason','created_at'}<={x['name'] for x in i.get_columns('launch_admin_refunds',schema='public')}:raise RuntimeError('Incomplete launch admin schema')
        if set(i.get_pk_constraint('launch_admin_refunds',schema='public')['constrained_columns'])!={'source','job_id'}:raise RuntimeError('Missing refund audit uniqueness')
    elif 'launch_admin_refunds' in tables:raise RuntimeError('Untracked launch admin schema')
    if budget_migration in ledger:
        if 'runpod_budget_reservations' not in tables or not {'id','kind','reserved_cents','created_at'}<={x['name'] for x in i.get_columns('runpod_budget_reservations',schema='public')}:raise RuntimeError('Incomplete GPU budget schema')
    elif 'runpod_budget_reservations' in tables:raise RuntimeError('Untracked GPU budget schema')
    if advanced_migration in ledger:
        if 'advanced_media_jobs' not in tables:raise RuntimeError('Missing advanced media schema')
        required={'id','workspace_id','request_id','kind','payload','input_keys','state','provider_task','output_key','result','error','created_at','submitted_at','next_at','finished_at','lease_id'}
        if not required<={x['name'] for x in i.get_columns('advanced_media_jobs',schema='public')}:raise RuntimeError('Incomplete advanced media schema')
        if not any(set(x['column_names'])=={'workspace_id','request_id'} for x in i.get_unique_constraints('advanced_media_jobs',schema='public')):raise RuntimeError('Missing advanced media idempotency constraint')
        if not any(x['constrained_columns']==['workspace_id'] and x['referred_table']=='workspaces' and x['referred_columns']==['id'] for x in i.get_foreign_keys('advanced_media_jobs',schema='public')):raise RuntimeError('Missing advanced media tenant constraint')
        if not any(x['name']=='advanced_media_one_active' and x['unique'] and x['column_names']==['workspace_id'] for x in i.get_indexes('advanced_media_jobs',schema='public')):raise RuntimeError('Missing advanced media active-job constraint')
    elif 'advanced_media_jobs' in tables:raise RuntimeError('Untracked advanced media schema')
    def columns(t):return {x['name'] for x in i.get_columns(t,schema='public')}
    for t,cols in REQUIRED.items():
        if t not in tables or not cols<=columns(t):raise RuntimeError('Missing legacy table or columns: '+t)
    if {'workspace_id','id'} not in [set(x['column_names']) for x in i.get_unique_constraints('pages',schema='public')]:raise RuntimeError('Missing tenant unique constraint')
    versions=list(conn.execute(sa.text('SELECT version_num FROM public.leaddesk_alembic_version')).scalars()) if VERSION_TABLE in tables else []
    if len(versions)>1 or (versions and versions[0] not in REVISIONS):raise RuntimeError('Unknown Alembic revision')
    level=REVISIONS.index(versions[0]) if versions else -1
    def at_least(rev):return level>=REVISIONS.index(rev)
    present={t:columns(t)&cols for t,cols in NEW.items()}
    new_tables=tables&NEW_TABLES
    if at_least(PHASE1):
        if any(present[t]!=cols for t,cols in NEW.items()) or new_tables!=NEW_TABLES:raise RuntimeError('Incomplete Phase 1 schema')
        expected={'leaddesk_email_verifications':{'id','workspace_id','email','token_hash','expires_at','used_at','created_at'},'leaddesk_page_notifications':{'page_id','workspace_id','owner_alert_enabled','customer_reply_enabled','reply_subject','reply_body','updated_at'}}
        for t,cols in expected.items():
            if not cols<=columns(t):raise RuntimeError('Incomplete table: '+t)
        if not any(x['name']=='webhooks_workspace_page_fk' and x['constrained_columns']==['workspace_id','page_id'] and x['referred_table']=='pages' and x['referred_columns']==['workspace_id','id'] for x in i.get_foreign_keys('webhooks',schema='public')):raise RuntimeError('Missing webhook tenant constraint')
    elif any(present.values()) or new_tables:raise RuntimeError('Untracked Phase 1 objects; never stamp blindly')
    if at_least(VAULT):
        if 'creator_projects' not in tables or not {'workspace_id','id','project','client_updated_at','deleted_at'}<=columns('creator_projects'):raise RuntimeError('Incomplete Creator vault schema')
    elif 'creator_projects' in tables:raise RuntimeError('Untracked Creator vault; never stamp blindly')
    if at_least(VERIFY):
        if 'admin_live_verifications' not in tables or not {'id','state','generate','report','created_at','started_at','finished_at'}<=columns('admin_live_verifications'):raise RuntimeError('Incomplete live verification schema')
    elif 'admin_live_verifications' in tables:raise RuntimeError('Untracked live verification schema')
    if at_least(FIREFLY):
        if not {'firefly_jobs','firefly_inputs'}<=tables or not {'id','workspace_id','request_id','operation','payload','credits','state','provider_job_id'}<=columns('firefly_jobs') or not {'job_id','role','data'}<=columns('firefly_inputs'):raise RuntimeError('Incomplete Firefly schema')
    elif {'firefly_jobs','firefly_inputs'}&tables:raise RuntimeError('Untracked Firefly schema')
    if at_least(GITHUB):
        if 'github_push_deliveries' not in tables or not {'delivery_id','commit_sha','received_at'}<=columns('github_push_deliveries'):raise RuntimeError('Incomplete GitHub sync schema')
    elif 'github_push_deliveries' in tables:raise RuntimeError('Untracked GitHub sync schema')
    for rev,t,cols in ((IMAGES,'pilot_images',{'job_id','workspace_id','data','created_at'}),(AUDIO,'native_assets',{'job_id','workspace_id','name','data','created_at'})):
        if at_least(rev):
            if t not in tables or not cols<=columns(t):raise RuntimeError('Incomplete media schema: '+t)
        elif t in tables:raise RuntimeError('Untracked media schema: '+t)
    if at_least(HEAD):
        checks=i.get_check_constraints('films',schema='public')
        if not any(x['name']=='films_engine_check' and "'custom'" in x['sqltext'] for x in checks):raise RuntimeError('Missing custom film engine constraint')
    return versions[0] if versions else None

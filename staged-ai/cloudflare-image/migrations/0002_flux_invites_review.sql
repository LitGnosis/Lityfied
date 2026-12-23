-- Staged only: requires existing approved D1 quota schema. Never run in production
-- automatically; operator provisions hashed invitations separately and sets expiry.
CREATE TABLE IF NOT EXISTS ai_flux_invites (
 digest TEXT PRIMARY KEY CHECK(length(digest)=64),
 enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0,1)),
 expires_at INTEGER NOT NULL CHECK(expires_at>0),
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
-- Existing ai_quota_log PK (day,bucket,kind) enforces one invite/day.
-- The same SQLite write checks total rows on kind='flux-image-v1' < 8.
CREATE INDEX IF NOT EXISTS ai_quota_log_kind_day ON ai_quota_log(kind,day);

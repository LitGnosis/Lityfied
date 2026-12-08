ALTER TABLE unified_jobs DROP CONSTRAINT unified_jobs_kind_check;
ALTER TABLE unified_jobs ADD CONSTRAINT unified_jobs_kind_check CHECK(kind IN ('chat','script','code','photo','photo_edit','voice','music','video','research','office'));

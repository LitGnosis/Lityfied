-- OPERATOR REVIEW CANDIDATE for the exact six-channel / 23-title catalog (December 25, 2026).
-- Run only after confirming current publicly released sources and permission, in the isolated approved DB.
-- No private or child rows, no sponsorship/ads, no hosted feature activation.
BEGIN;
INSERT INTO lityfied_cloud_sync.channels(channel_id,epoch_ms,durations_ms,active) VALUES
 ('space',1798070400000,ARRAY[639572,618133,947012],true),
 ('interviews',1798070400000,ARRAY[2921920,2940720,2621040,4040480],true),
 ('intelligence',1798070400000,ARRAY[4469920,5458360],true),
 ('culture',1798070400000,ARRAY[5364320,4796680,5102200,5235880,3055280],true),
 ('cosmos',1798070400000,ARRAY[4386360,4552920,3897440,3264560,4003320],true),
 ('life',1798070400000,ARRAY[3715760,3614560,4012720,4084920],true);
INSERT INTO lityfied_cloud_sync.passport_games(game_slug,active) VALUES ('discernment-arcade',true),('illusion-breaker-arena',true);
INSERT INTO lityfied_cloud_sync.catalog_items(item_slug,active) VALUES
 ('cosmic-cycles-sun',true),
 ('cosmic-cycles-moon',true),
 ('cosmic-cycles-big-bang',true),
 ('donald-hoffman',true),
 ('john-list',true),
 ('pascale-fung',true),
 ('hans-clevers',true),
 ('miguel-nicolelis',true),
 ('yoshua-bengio',true),
 ('hani-hayajneh',true),
 ('susant-pattnaik',true),
 ('jennifer-chayes',true),
 ('carolina-cruz',true),
 ('erik-demaine',true),
 ('juan-maldacena',true),
 ('rick-tumlinson',true),
 ('martin-rees',true),
 ('trond-helge-torsvik',true),
 ('yuri-oganessian',true),
 ('segenet-kelemu',true),
 ('george-church',true),
 ('joanna-aizenberg',true),
 ('george-whitesides',true);
COMMIT;

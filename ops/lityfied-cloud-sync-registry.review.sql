-- OPERATOR REVIEW CANDIDATE for the exact six-channel / 23-title catalog (December 25, 2026).
-- Run only after confirming current publicly released sources and permission, in the isolated approved DB.
-- No private or child rows, no sponsorship/ads, no hosted feature activation.
BEGIN;
INSERT INTO lityfied_sync.channels(channel_id,epoch_ms,durations_ms,active) VALUES
 ('space',1798070400000,ARRAY[639572,618133,947012],true),
 ('interviews',1798070400000,ARRAY[2921920,2940720,2621040,4040480],true),
 ('intelligence',1798070400000,ARRAY[4469920,5458360],true),
 ('culture',1798070400000,ARRAY[5364320,4796680,5102200,5235880,3055280],true),
 ('cosmos',1798070400000,ARRAY[4386360,4552920,3897440,3264560,4003320],true),
 ('life',1798070400000,ARRAY[3715760,3614560,4012720,4084920],true);
INSERT INTO lityfied_sync.passport_games(game_slug,active) VALUES ('discernment-arcade',true),('illusion-breaker-arena',true);
INSERT INTO lityfied_watch.catalog_items(slug,title,runtime_ms,rights_state,rights_reference,rights_reviewed_at,state) VALUES
 ('cosmic-cycles-sun','Cosmic Cycles 1: The Sun',639572,'verified','https://science.nasa.gov/svs/cosmic-cycles-1-the-sun/ | https://science.nasa.gov/svs/svs-faq/',now(),'active'),
 ('cosmic-cycles-moon','Cosmic Cycles 4: The Moon',618133,'verified','https://science.nasa.gov/svs/cosmic-cycles-4-the-moon/ | https://science.nasa.gov/svs/svs-faq/',now(),'active'),
 ('cosmic-cycles-big-bang','Cosmic Cycles 7: Echoes of the Big Bang',947012,'verified','https://science.nasa.gov/svs/cosmic-cycles-7-echoes-of-the-big-bang/ | https://science.nasa.gov/svs/svs-faq/',now(),'active'),
 ('donald-hoffman','Donald Hoffman on what reality is',2921920,'verified','https://themindoftheuniverse.org/play?id=Donald_Hoffman | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('john-list','John List on changing the rules of economy',2940720,'verified','https://themindoftheuniverse.org/play?id=John_List | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('pascale-fung','Pascale Fung on building robots with empathy',2621040,'verified','https://themindoftheuniverse.org/play?id=Pascale_Fung | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('hans-clevers','Chemist Hans Clevers replaces worn-down body parts with organoids created outside the body',4040480,'verified','https://themindoftheuniverse.org/play?id=Hans_Clevers | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('miguel-nicolelis','Neuroscientist Miguel Nicolelis on connecting brains and machines',4469920,'verified','https://themindoftheuniverse.org/play?id=Miguel_Nicolelis | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('yoshua-bengio','Yoshua Bengio on intelligent machines',5458360,'verified','https://themindoftheuniverse.org/play?id=Yoshua_Bengio | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('hani-hayajneh','Hani Hayajneh on pre-islamic cultures and languages',5364320,'verified','https://themindoftheuniverse.org/play?id=Hani_Hayajneh | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('susant-pattnaik','Innovator Susant Pattnaik on how to impact your local community',4796680,'verified','https://themindoftheuniverse.org/play?id=Susant_Pattnaik | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('jennifer-chayes','IAS-director and Leon Levy professor Robbert Dijkgraaf interviews networks expert Jennifer Chayes on how the world of technology will shape our future',5102200,'verified','https://themindoftheuniverse.org/play?id=Jennifer_Chayes | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('carolina-cruz','Carolina Cruz on how virtual reality will shape the world of tomorrow',5235880,'verified','https://themindoftheuniverse.org/play?id=Carolina_Cruz | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('erik-demaine','Erik Demaine, the genius that plays for a living',3055280,'verified','https://themindoftheuniverse.org/play?id=Erik_Demaine | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('juan-maldacena','Quantum physicist Juan Maldacena on the new quantum-reality theory',4386360,'verified','https://themindoftheuniverse.org/play?id=Juan_Maldacena | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('rick-tumlinson','Space pioneer Rick Tumlinson on colonizing space',4552920,'verified','https://themindoftheuniverse.org/play?id=Rick_Tumlinson | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('martin-rees','IAS-director and Leon Levy professor Robbert Dijkgraaf interviews Martin Rees on the future of man in the cosmos',3897440,'verified','https://themindoftheuniverse.org/play?id=Martin_Rees | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('trond-helge-torsvik','Trond Helge Torsvik',3264560,'verified','https://themindoftheuniverse.org/play?id=Trond_Helge_Torsvik | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('yuri-oganessian','Element hunter Yuri Oganessian on creating new chemical elements',4003320,'verified','https://themindoftheuniverse.org/play?id=Yuri_Oganessian | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('segenet-kelemu','Segenet Kelemu on how Africa can conquer the world through its knowledge of the world of insects',3715760,'verified','https://themindoftheuniverse.org/play?id=Segenet_Kelemu | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('george-church','George Church on the revolution in and future of dna editing',3614560,'verified','https://themindoftheuniverse.org/play?id=George_Church | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('joanna-aizenberg','Joanna Aizenberg about creating every desired material',4012720,'verified','https://themindoftheuniverse.org/play?id=Joanna_Aizenberg | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active'),
 ('george-whitesides','IAS-director and Leon Levy professor Robbert Dijkgraaf interviews George Whitesides on the world of chemistry shaping our future',4084920,'verified','https://themindoftheuniverse.org/play?id=George_Whitesides | VPRO | https://creativecommons.org/licenses/by-sa/4.0/',now(),'active')
ON CONFLICT(slug) DO NOTHING;
COMMIT;

/* Least-privilege role readiness; metadata only, never account/customer rows. */
export const LEADERBOARD_RUNTIME_ROUTINES=Object.freeze([
 'lityfied_leaderboards.issue(uuid,integer)','lityfied_leaderboards.inspect(uuid,uuid)','lityfied_leaderboards.accept(uuid,uuid,integer,integer)','lityfied_leaderboards.board()','lityfied_leaderboards.mine(uuid)','lityfied_leaderboards.erase(uuid)'
]);
const funcs=LEADERBOARD_RUNTIME_ROUTINES.map(x=>"pg_catalog.to_regprocedure('"+x+"')::oid").join(',');
export const LEADERBOARD_ROLE_READY_SQL=`SELECT r.rolcanlogin AND NOT(r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication)
 AND NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
 AND (SELECT count(*) FROM pg_catalog.pg_namespace n WHERE n.nspname='lityfied_leaderboards' AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE') AND NOT pg_catalog.has_schema_privilege(current_user,n.oid,'CREATE'))=1
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_namespace n WHERE left(n.nspname,9)='lityfied_' AND n.nspname<>'lityfied_leaderboards' AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE,CREATE'))
 AND (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_leaderboards' AND p.oid=ANY(ARRAY[${funcs}]) AND p.prosecdef AND 'search_path=pg_catalog'=ANY(p.proconfig) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))=${LEADERBOARD_RUNTIME_ROUTINES.length}
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE left(n.nspname,9)='lityfied_' AND NOT(p.oid=ANY(ARRAY[${funcs}])) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))
 AND (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_leaderboards' AND c.relkind='r' AND c.relrowsecurity AND c.relname IN ('players','challenges','best_scores'))=3
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_leaderboards' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
 AND EXISTS(SELECT 1 FROM pg_catalog.pg_constraint c WHERE c.conrelid=(SELECT cl.oid FROM pg_catalog.pg_class cl JOIN pg_catalog.pg_namespace n ON n.oid=cl.relnamespace WHERE n.nspname='lityfied_leaderboards' AND cl.relname='players') AND c.confrelid=(SELECT cl.oid FROM pg_catalog.pg_class cl JOIN pg_catalog.pg_namespace n ON n.oid=cl.relnamespace WHERE n.nspname='lityfied_adult' AND cl.relname='accounts') AND c.contype='f' AND c.confdeltype='c' AND c.convalidated AND c.conname='leaderboard_adult_account_fk')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,9)='lityfied_' AND c.relkind IN ('r','p','v','m','f') AND pg_catalog.has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,9)='lityfied_' AND c.relkind='S' AND pg_catalog.has_sequence_privilege(current_user,c.oid,'USAGE,SELECT,UPDATE')) AS ready FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`;
export async function leaderboardRoleReady(query){try{return (await query(LEADERBOARD_ROLE_READY_SQL))[0]?.ready===true;}catch{return false;}}

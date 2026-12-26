/* Least-privilege role readiness; metadata only, never account/customer rows. */
export const PRIVATE_BEST_RUNTIME_ROUTINES=Object.freeze(['lityfied_ranked.personal_best(text)']);
const funcs=PRIVATE_BEST_RUNTIME_ROUTINES.map(x=>"pg_catalog.to_regprocedure('"+x+"')::oid").join(',');
export const PRIVATE_BEST_ROLE_READY_SQL=`SELECT r.rolcanlogin AND NOT(r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication)
 AND NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
 AND (SELECT count(*) FROM pg_catalog.pg_namespace n WHERE n.nspname='lityfied_ranked' AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE') AND NOT pg_catalog.has_schema_privilege(current_user,n.oid,'CREATE'))=1
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_namespace n WHERE left(n.nspname,9)='lityfied_' AND n.nspname<>'lityfied_ranked' AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE,CREATE'))
 AND (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_ranked' AND p.oid=ANY(ARRAY[${funcs}]) AND p.prosecdef AND 'search_path=pg_catalog'=ANY(p.proconfig) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))=${PRIVATE_BEST_RUNTIME_ROUTINES.length}
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE left(n.nspname,9)='lityfied_' AND NOT(p.oid=ANY(ARRAY[${funcs}])) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))
 AND (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_ranked' AND c.relkind='r' AND c.relrowsecurity AND c.relname IN ('consent','throttle','challenges','best'))=4
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_ranked' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,9)='lityfied_' AND c.relkind IN ('r','p','v','m','f') AND (pg_catalog.has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') OR pg_catalog.has_any_column_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')))
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE left(n.nspname,9)='lityfied_' AND c.relkind='S' AND pg_catalog.has_sequence_privilege(current_user,c.oid,'USAGE,SELECT,UPDATE')) AS ready FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`;

export async function privateBestRoleReady(query){
 try {
  const rows=await query(PRIVATE_BEST_ROLE_READY_SQL);
  return rows.length===1 && rows[0].ready===true;
 } catch { return false; }
}

/* Read only PostgreSQL metadata: never inspect inquiry rows. */
const ROUTINES=['lityfied_intake.submit(text,text,text,text,text,text)','lityfied_intake.submit_with_ack(text,text,text,text,text,text,boolean,text)'];
export function inquiryRoleReadySql(ack=false){
 const expected=ROUTINES.slice(0,ack?2:1);
 const approved=expected.map(x=>"pg_catalog.to_regprocedure('"+x+"')::oid").join(',');
 return `SELECT r.rolcanlogin AND NOT(r.rolsuper OR r.rolbypassrls OR r.rolcreatedb OR r.rolcreaterole OR r.rolreplication)
 AND NOT pg_catalog.has_database_privilege(current_user,current_database(),'CREATE')
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
 AND (SELECT count(*) FROM pg_catalog.pg_namespace n WHERE n.nspname='lityfied_intake' AND pg_catalog.has_schema_privilege(current_user,n.oid,'USAGE') AND NOT pg_catalog.has_schema_privilege(current_user,n.oid,'CREATE'))=1
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_namespace n WHERE n.nspname='public' AND pg_catalog.has_schema_privilege(current_user,n.oid,'CREATE'))
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_namespace n WHERE left(n.nspname,9)='lityfied_' AND n.nspname<>'lityfied_intake')
 AND (SELECT count(*) FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_intake' AND p.oid=ANY(ARRAY[${approved}]) AND p.prosecdef AND 'search_path=pg_catalog'=ANY(p.proconfig) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))=${expected.length}
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='lityfied_intake' AND NOT(p.oid=ANY(ARRAY[${approved}])) AND pg_catalog.has_function_privilege(current_user,p.oid,'EXECUTE'))
 AND (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='lityfied_intake' AND ((c.relkind='r' AND c.relname='inquiries') OR(c.relkind='v' AND c.relname='owner_queue')))=2
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema','pg_toast') AND n.nspname NOT LIKE 'pg_temp_%' AND n.nspname NOT LIKE 'pg_toast_temp_%' AND c.relkind IN ('r','p','v','m','f') AND pg_catalog.has_table_privilege(current_user,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
 AND NOT EXISTS(SELECT 1 FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname NOT IN ('pg_catalog','information_schema','pg_toast') AND n.nspname NOT LIKE 'pg_temp_%' AND n.nspname NOT LIKE 'pg_toast_temp_%' AND c.relkind='S' AND pg_catalog.has_sequence_privilege(current_user,c.oid,'USAGE,SELECT,UPDATE')) AS ready FROM pg_catalog.pg_roles r WHERE r.rolname=current_user`;
}
export async function inquiryRoleReady(query,ack=false){try{return (await query(inquiryRoleReadySql(ack)))[0]?.ready===true;}catch{return false;}}

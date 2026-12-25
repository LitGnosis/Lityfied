'use strict';
// A one-shot, operator-enabled, read-only probe from the actual Render runtime.
// Never exposes an HTTP endpoint, enables accounts, or blocks normal web start.
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const allowed=new Set(['provider_readiness_passed','operator_confirmation_missing','required_configuration_missing','database_scope_mismatch','adult_verified_tls_readonly','adult_role_or_database_mismatch','adult_least_privilege_policy','sync_verified_tls_readonly','sync_role_or_database_mismatch','sync_least_privilege_registry']);
function inspectStartup(env=process.env,runner=spawnSync){
 if(env.LITYFIED_PROVIDER_PREFLIGHT_CONFIRMED!=='YES')return null;
 if(env.ENABLE_LITYFIED_ADULT_ACCOUNTS==='true'||env.ENABLE_LITYFIED_CLOUD_SYNC==='true')return {ready:false,stage:'refused_active_account_flags'};
 try{
  const result=runner(process.execPath,['--import','tsx',path.join(__dirname,'verify-adult-provider-preflight.ts')],{env,encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:18000,maxBuffer:4096});
  const response=JSON.parse(result.stdout.trim());
  if(!allowed.has(response.stage)||typeof response.ready!=='boolean'||response.ready!==(response.stage==='provider_readiness_passed')||result.status!==(response.ready?0:2))return {ready:false,stage:'invalid_probe_response'};
  return {ready:response.ready,stage:response.stage};
 }catch{return {ready:false,stage:'probe_unavailable'};}
}
if(require.main===module){const result=inspectStartup();if(result)console.log('LITYFIED_PROVIDER_READONLY_PREFLIGHT '+JSON.stringify(result));}
module.exports={inspectStartup};

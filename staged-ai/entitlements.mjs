// Private proposal only: not imported by the live application or Stripe.
export const PROPOSED_TIERS = Object.freeze({
 Explorer:Object.freeze({projects:3,maxResolution:720,cloudAllowance:0,brandKits:0,collaboration:false,storage:false,commercial:false}),
 Creator:Object.freeze({projects:12,maxResolution:1080,cloudAllowance:0,brandKits:1,collaboration:false,storage:false,commercial:true}),
 Professional:Object.freeze({projects:40,maxResolution:1080,cloudAllowance:0,brandKits:5,collaboration:false,storage:false,commercial:true}),
 Studio:Object.freeze({projects:100,maxResolution:1080,cloudAllowance:0,brandKits:15,collaboration:true,storage:true,commercial:true}),
 Agency:Object.freeze({projects:300,maxResolution:1080,cloudAllowance:0,brandKits:40,collaboration:true,storage:true,commercial:true}),
 Enterprise:Object.freeze({projects:300,maxResolution:1080,cloudAllowance:0,brandKits:40,collaboration:true,storage:true,commercial:true})
});
const safe=Object.freeze({...PROPOSED_TIERS.Explorer,phase:'fixture',paid:false,cloudAllowance:0,storage:false,collaboration:false});
export function resolveFixtureEntitlement({fixtureMode=false,approved=false,principalId='',accountId='',serverPlan='',paymentVerified=false,expiresAt=0,now=Date.now()}={}){
 if(!fixtureMode||!approved||!principalId||principalId!==accountId||!paymentVerified||!Object.hasOwn(PROPOSED_TIERS,serverPlan)||!Number.isFinite(expiresAt)||expiresAt<=now)return safe;
 const tier=PROPOSED_TIERS[serverPlan];return Object.freeze({...tier,phase:'fixture',paid:serverPlan!=='Explorer',cloudAllowance:0,storage:false,collaboration:false});
}
export function permitsExport(entitlement,requested){return [720,1080].includes(requested)&&requested<=entitlement.maxResolution}

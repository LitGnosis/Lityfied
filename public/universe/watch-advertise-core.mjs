export const SPONSOR_TIERS=Object.freeze([
 Object.freeze({id:'bumper',name:'Network Bumper Spot',rate:'$150',unit:'week'}),
 Object.freeze({id:'episode',name:'Episode & Audio Drama Integration',rate:'$450',unit:'episode'}),
 Object.freeze({id:'partner',name:'Season Founding Partner',rate:'$1,500',unit:'month'})
]);
const placements=Object.freeze(['Original video proposal (review only)','Adult audio proposal (review only)','Discuss another eligible adult placement']);
const clean=(s,max,label,required=false)=>{
 if(typeof s!=='string'||s.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s)||/\r(?!\n)/.test(s))throw Error('Check '+label+'.');
 const v=s.trim();if(required&&!v)throw Error('Enter '+label+'.');return v;
};
export function buildSponsorBrief(raw){
 const tier=SPONSOR_TIERS.find(x=>x.id===raw.tier);
 if(!tier||!placements.includes(raw.placement))throw Error('Choose an existing starting package and placement.');
 if(raw.acknowledged!==true)throw Error('Confirm this is a proposal for review and not a reservation.');
 const org=clean(raw.organization,120,'your organization',true);
 const audience=clean(raw.audience,300,'the adult audience and campaign goal',true);
 const dates=clean(raw.dates,100,'target dates');
 const budget=clean(raw.budget,100,'estimated budget');
 const creative=clean(raw.creative,600,'creative and rights notes');
 const subject='Lityfied TV sponsorship inquiry: '+tier.name;
 const body=['Hello Lityfied Studio,','','I would like to request a review of a potential sponsorship.','Starting package: '+tier.name+' ('+tier.rate+' USD / '+tier.unit+' starting rate)','Organization: '+org,'Requested adult placement: '+raw.placement,'Adult audience and objective: '+audience,'Target dates / time zone: '+(dates||'To discuss'),'Estimated budget: '+(budget||'To discuss'),'Creative and usage-rights notes: '+(creative||'To discuss'),'','I understand this is an inquiry only. No inventory is reserved, campaign active, payment made, impressions or results guaranteed. All scope, availability, disclosures, rights and final pricing require written confirmation.','Thank you.'].join('\n');
 return Object.freeze({subject,body,mailto:'mailto:hello@litgnosis.com?cc=litgnosisllc%40gmail.com&subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body),status:'draft-only',inventoryReserved:false,paymentMade:false,advertiserConfirmed:false});
}

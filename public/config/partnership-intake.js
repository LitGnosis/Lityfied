// Public capability mapping. Keep provider secrets server-side.
export const businessEmail='litgnosisllc@gmail.com';
const channels=Object.freeze({
  licensing:'rights and licensing',
  'studio-licensing':'studio and licensing',
  investor:'corporate development and partnerships',
});
const onlineKinds=new Set(['licensing','wholesale','events','guild']);
export const inquiryEndpoint='/api/inquiries';
export function supportsOnlineInquiry(key){
  return onlineKinds.has(key);
}
export function contactAddress(key){
  return Object.hasOwn(channels,key)?businessEmail:null;
}
export function capability(response, body){
  const active=response===200 && body?.enabled===true;
  return Object.freeze({
    status:active?'available':'unavailable',
    acknowledgment:active && body?.acknowledgmentAvailable===true,
  });
}
/** @returns {'received'|'invalid'|'acknowledgment-unavailable'|'rate-limited'|'unavailable'|'unconfirmed'} */
export function inquiryResult(status, body){
  if(status===202 && body?.status==='received_for_review') return 'received';
  if(status===400 && body?.status==='invalid_inquiry') return 'invalid';
  if(status===409 && body?.status==='acknowledgment_unavailable') return 'acknowledgment-unavailable';
  if(status===429 && body?.status==='try_later') return 'rate-limited';
  if(status===503 && body?.status==='inquiry_unavailable') return 'unavailable';
  return 'unconfirmed';
}

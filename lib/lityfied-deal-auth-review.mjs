/** Staged, unmounted identity boundary for local QA only. This file deliberately
 * has no network, credential store, signup endpoint or production integration.
 * Passport/Neon claim contract and active-session verification require separate
 * real provider authentication and security review before use.
 */
import { createPublicKey, verify } from 'node:crypto';
const B64=/^[A-Za-z0-9_-]+$/;
function decode(segment){
  if(typeof segment!=='string'||!B64.test(segment)||segment.length>8192)throw Error('unauthorized');
  const value=Buffer.from(segment,'base64url');
  if(value.toString('base64url')!==segment)throw Error('unauthorized');
  const o=JSON.parse(value.toString('utf8'));
  if(!o||typeof o!=='object'||Array.isArray(o))throw Error('unauthorized');
  return o;
}
export function createReviewIdentityBoundary({issuer,audience,publicKeys,resolvePrincipal,isSessionActive,maxAge=900,now=()=>Math.floor(Date.now()/1000)}){
  if(typeof issuer!=='string'||!issuer.startsWith('https://')||typeof audience!=='string'||!audience||!(publicKeys instanceof Map)||!publicKeys.size||typeof resolvePrincipal!=='function'||typeof isSessionActive!=='function'||!Number.isInteger(maxAge)||maxAge<1||maxAge>900) throw Error('unconfigured');
  return async function authorize(header){
    try {
      if(typeof header!=='string'||header.length>12000)throw Error('unauthorized');
      const token=/^Bearer ([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(header)?.[1];
      if(!token)throw Error('unauthorized');
      const [h,p,s]=token.split('.');const protectedHeader=decode(h),claims=decode(p);
      if(protectedHeader.alg!=='EdDSA'||typeof protectedHeader.kid!=='string'||protectedHeader.crit!==undefined||protectedHeader.jwk!==undefined||protectedHeader.jku!==undefined||protectedHeader.x5u!==undefined)throw Error('unauthorized');
      const jwk=publicKeys.get(protectedHeader.kid);
      if(!jwk||jwk.kty!=='OKP'||jwk.crv!=='Ed25519'||jwk.d!==undefined)throw Error('unauthorized');
      const signature=Buffer.from(s,'base64url');
      if(signature.length!==64||signature.toString('base64url')!==s||!verify(null,Buffer.from(`${h}.${p}`),createPublicKey({key:jwk,format:'jwk'}),signature))throw Error('unauthorized');
      const t=now();
      if(claims.iss!==issuer||!(claims.aud===audience||(Array.isArray(claims.aud)&&claims.aud.length===1&&claims.aud[0]===audience))||typeof claims.sub!=='string'||!claims.sub.length||claims.sub.length>128||typeof claims.sid!=='string'||!claims.sid.length||claims.sid.length>128||claims.emailVerified!==true||!Number.isInteger(claims.iat)||!Number.isInteger(claims.exp)||claims.iat>t||claims.exp<=t||claims.exp-claims.iat>maxAge||claims.exp<=claims.iat||(claims.nbf!==undefined&&(!Number.isInteger(claims.nbf)||claims.nbf>t)))throw Error('unauthorized');
      if(await isSessionActive({issuer,subject:claims.sub,sessionId:claims.sid})!==true)throw Error('unauthorized');
      const mapping=await resolvePrincipal({issuer,subject:claims.sub});
      // Never trust the user-provided role or email, nor expose the DB principal
      // to the application response. This mapping is a separate admin action.
      if(!mapping||!['owner','client'].includes(mapping.kind)||typeof mapping.dbRole!=='string'||!mapping.dbRole.length)throw Error('unauthorized');
      return {kind:mapping.kind,dbRole:mapping.dbRole,subject:claims.sub};
    }catch{return null;}
  };
}

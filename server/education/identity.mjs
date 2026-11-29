import {verify} from 'node:crypto';

// Validate the identity provider's signed subject before mapping it to an EBUS actor.
export function verifiedActor(token, config, actors, now = Date.now()/1000) {
  if(!config?.publicKey || !config.issuer || !config.audience || !token || token.length>16000)return null;
  try {
    const parts=token.split('.');
    if(parts.length!==3)return null;
    const [header,payload,signature]=parts;
    const meta=JSON.parse(Buffer.from(header,'base64url'));
    if(meta.alg!=='RS256' || meta.crit?.length)return null;
    if(!verify('RSA-SHA256',Buffer.from(header+'.'+payload),config.publicKey,Buffer.from(signature,'base64url')))return null;
    const claims=JSON.parse(Buffer.from(payload,'base64url'));
    if(claims.iss!==config.issuer || ![claims.aud].flat().includes(config.audience) ||
       !Number.isFinite(claims.exp) || claims.exp<=now || claims.nbf>now || typeof claims.sub!=='string' || !claims.sub)return null;
    return actors.find(a=>a.subject===claims.sub && a.active!==false) || null;
  }catch{return null;}
}

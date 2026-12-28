// Public-account WebAuthn. The browser performs device verification; the service
// stores only a credential's public key, metadata and short-lived challenges.
import {generateRegistrationOptions,verifyRegistrationResponse,generateAuthenticationOptions,verifyAuthenticationResponse} from '@simplewebauthn/server';
import {isoBase64URL} from '@simplewebauthn/server/helpers';
import {ORIGIN,now,random,digest,fail,get,run,all,profile} from './store.mjs';
const RP_ID=new URL(ORIGIN).hostname,RP_NAME='LyricOS',TTL=300,LIMIT=10;
const b64re=/^[A-Za-z0-9_-]+$/;
const isB64=(s,max=2048)=>typeof s==='string'&&s.length>0&&s.length<=max&&b64re.test(s);
const handle=id=>isoBase64URL.fromBuffer(new TextEncoder().encode(id));
const transports=['usb','nfc','ble','internal','hybrid','smart-card','cable'];
const cleanTransports=value=>Array.isArray(value)?[...new Set(value.filter(x=>transports.includes(x)))]:[];
async function canManage(db,u){
 return !!await get(db,'SELECT 1 FROM public_passkey_email_auth WHERE session_hash=? AND expires>?',u.hash,now());
}
async function requireFresh(db,u){
 if(!await canManage(db,u))fail(403,'Verify your email again to manage passkeys');
}
async function challenge(db,kind,options,hash=null){
 await run(db,'DELETE FROM public_passkey_challenges WHERE expires<=?',now());
 await run(db,'INSERT INTO public_passkey_challenges VALUES(?,?,?,?)',options.challenge,kind,hash,now()+TTL);
 return {options};
}
async function consume(db,kind,d,hash=null){
 if(!isB64(d.challenge,128)||!d.response||typeof d.response!=='object'||Array.isArray(d.response))fail(400,'Invalid passkey response');
 const row=await get(db,'DELETE FROM public_passkey_challenges WHERE challenge=? AND kind=? AND session_hash IS ? AND expires>? RETURNING challenge',d.challenge,kind,hash,now());
 if(!row)fail(401,'Passkey request expired or invalid');
 return row.challenge;
}
export async function listPasskeys(db,u){
 const rows=await all(db,'SELECT credential_id,created_at,last_used_at,device_type FROM public_passkeys WHERE user_id=? ORDER BY created_at DESC',u.id);
 return {passkeys:rows.map(r=>({id:r.credential_id,createdAt:r.created_at,lastUsedAt:r.last_used_at,deviceType:r.device_type})),canManage:await canManage(db,u)};
}
export async function registrationOptions(db,u){
 await requireFresh(db,u);
 const keys=await all(db,'SELECT credential_id,transports FROM public_passkeys WHERE user_id=?',u.id);
 if(keys.length>=LIMIT)fail(409,'Maximum number of passkeys reached');
 const options=await generateRegistrationOptions({
  rpName:RP_NAME,rpID:RP_ID,userID:new TextEncoder().encode(u.id),
  userName:u.email,userDisplayName:[u.first_name,u.last_name].filter(Boolean).join(' ')||u.email,
  attestationType:'none',timeout:120000,authenticatorSelection:{residentKey:'required',userVerification:'required'},
  excludeCredentials:keys.map(k=>({id:k.credential_id,transports:cleanTransports(JSON.parse(k.transports))}))
 });
 return challenge(db,'register',options,u.hash);
}
export async function registerPasskey(db,u,d){
 await requireFresh(db,u);
 const expectedChallenge=await consume(db,'register',d,u.hash);
 let result;
 try{result=await verifyRegistrationResponse({response:d.response,expectedChallenge,expectedOrigin:ORIGIN,expectedRPID:RP_ID,requireUserPresence:true,requireUserVerification:true})}catch{fail(400,'Passkey registration could not be verified')}
 if(!result.verified||!result.registrationInfo?.userVerified)fail(400,'Passkey registration could not be verified');
 const {credential,credentialDeviceType,credentialBackedUp}=result.registrationInfo;
 if(!isB64(credential.id)||credential.id!==d.response.id)fail(400,'Invalid credential');
 // The enrollment grant, account status, credential uniqueness and limit are checked in one write.
 const row=await get(db,`INSERT INTO public_passkeys(credential_id,user_id,public_key,counter,transports,device_type,backed_up,created_at)
  SELECT ?,u.id,?,?,?,?,?,? FROM public_users u JOIN public_sessions s ON s.user_id=u.id
  JOIN public_passkey_email_auth ea ON ea.session_hash=s.token_hash
  WHERE u.id=? AND u.status='active' AND s.token_hash=? AND s.expires>? AND ea.expires>?
  AND (SELECT COUNT(*) FROM public_passkeys k WHERE k.user_id=u.id)<?
  ON CONFLICT(credential_id) DO NOTHING RETURNING credential_id`,
  credential.id,isoBase64URL.fromBuffer(credential.publicKey),credential.counter,JSON.stringify(cleanTransports(credential.transports)),credentialDeviceType,credentialBackedUp?1:0,now(),u.id,u.hash,now(),now(),LIMIT);
 if(!row)fail(409,'Passkey could not be added; verify email or check existing passkeys');
 return listPasskeys(db,u);
}
export async function removePasskey(db,u,d){
 await requireFresh(db,u);
 if(!isB64(d.id))fail(400,'Invalid passkey');
 const row=await get(db,"DELETE FROM public_passkeys WHERE credential_id=? AND user_id=? AND EXISTS(SELECT 1 FROM public_users WHERE id=? AND status='active') RETURNING credential_id",d.id,u.id,u.id);
 if(!row)fail(404,'Passkey not found');
 // Session validation checks the live credential, so deleting it immediately
 // invalidates sessions created with it (including a racing login).
 return listPasskeys(db,u);
}
export async function loginOptions(db){
 return challenge(db,'login',await generateAuthenticationOptions({rpID:RP_ID,userVerification:'required',timeout:120000}));
}
export async function loginPasskey(db,d){
 const expectedChallenge=await consume(db,'login',d);
 const response=d.response;
 if(!isB64(response.id)||response.id!==response.rawId)fail(401,'Passkey sign-in failed');
 const k=await get(db,"SELECT k.*,u.status FROM public_passkeys k JOIN public_users u ON u.id=k.user_id WHERE k.credential_id=? AND u.status='active'",response.id);
 // A discoverable credential must provide the user handle bound at enrollment.
 if(!k||response.response?.userHandle!==handle(k.user_id))fail(401,'Passkey sign-in failed');
 let result;
 try{result=await verifyAuthenticationResponse({response,expectedChallenge,expectedOrigin:ORIGIN,expectedRPID:RP_ID,requireUserVerification:true,
  credential:{id:k.credential_id,publicKey:isoBase64URL.toBuffer(k.public_key),counter:k.counter,transports:cleanTransports(JSON.parse(k.transports))}})}catch{fail(401,'Passkey sign-in failed')}
 const info=result.authenticationInfo;
 if(!result.verified||!info.userVerified||info.credentialID!==k.credential_id)fail(401,'Passkey sign-in failed');
 const changed=await get(db,"UPDATE public_passkeys SET counter=?,backed_up=?,last_used_at=? WHERE credential_id=? AND counter=? AND EXISTS(SELECT 1 FROM public_users WHERE id=? AND status='active') RETURNING user_id",info.newCounter,info.credentialBackedUp?1:0,now(),k.credential_id,k.counter,k.user_id);
 if(!changed)fail(401,'Passkey sign-in failed');
 const u=await get(db,"SELECT * FROM public_users WHERE id=? AND status='active'",k.user_id);
 if(!u)fail(401,'Passkey sign-in failed');
 const token=random(),hash=await digest(token),expires=now()+30*86400;
 await run(db,'DELETE FROM public_sessions WHERE expires<=?',now());
 // The random token is not returned until the passkey association has been
 // stored. Any interruption leaves no usable token with the caller.
 await run(db,'INSERT INTO public_sessions VALUES(?,?,?)',hash,u.id,expires);
 await run(db,'INSERT INTO public_passkey_sessions VALUES(?,?)',hash,k.credential_id);
 await run(db,'UPDATE public_users SET last_activity=? WHERE id=?',now(),u.id);
 return {token,profile:profile({...u,expires})};
}

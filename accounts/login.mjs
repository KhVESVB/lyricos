// Only this Worker is protected by a NEW Cloudflare Access app (email OTP).
// The private staff application's audience and policy must never be reused.
import {verifyAccessToken} from '../admin/worker/worker.mjs';
import {LOGIN,SITE,hex,issueTicket} from './store.mjs';
const headers={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",'X-Robots-Tag':'noindex'};
export function createLoginWorker(fetcher=fetch){
 const keyCache=new Map();
 return {async fetch(req,env){
  try{
   const url=new URL(req.url),challenge=url.searchParams.get('challenge'),state=url.searchParams.get('state');
   if(req.method!=='GET'||url.origin!==LOGIN||url.pathname!=='/login'||!hex(challenge)||!hex(state))return new Response('Open LyricOS to sign in.',{status:400,headers});
   if(!env.ACCOUNTS||!/^[0-9a-f]{64}$/.test(env.ACCESS_AUD||''))return new Response('Account login not configured.',{status:503,headers});
   const auth=await verifyAccessToken(req.headers.get('Cf-Access-Jwt-Assertion'),env,fetcher,keyCache);
   const code=await issueTicket(env.ACCOUNTS,auth,challenge);
   return new Response(null,{status:303,headers:{...headers,Location:SITE+'account/#'+new URLSearchParams({code,state})}});
  }catch{return new Response('Email sign-in unavailable. Return to LyricOS and try again.',{status:403,headers})}
 }};
}
export default createLoginWorker();

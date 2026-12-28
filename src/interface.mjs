// Device-local layout and history; these preferences never enter the popularity database.
export const MOBILE_QUERY='(max-width: 800px)';
export function resolveInterface(preference,mobile){
 return preference==='desktop'||preference==='mobile'?preference:mobile?'mobile':'desktop';
}
// A mobile entry link (for example, a link shared in Viber) affects only
// this browser tab/session, never the device's saved layout preference.
const MOBILE_ENTRY_KEY='lyricos-mobile-entry-v1';
export function mobileEntry(search,session){
 const requested=new URLSearchParams(search).get('interface')==='mobile';
 try{
  if(requested)session?.setItem(MOBILE_ENTRY_KEY,'1');
  return requested||session?.getItem(MOBILE_ENTRY_KEY)==='1';
 }catch{return requested}
}
export function clearMobileEntry(session){try{session?.removeItem(MOBILE_ENTRY_KEY)}catch{}}
export function recentItems(items,value,limit=12){
 if(typeof value!=='string'||!value.trim())return Array.isArray(items)?items:[];
 const clean=value.trim();
 return [clean,...(Array.isArray(items)?items:[]).filter(x=>typeof x==='string'&&x!==clean)].slice(0,limit);
}
export function availableHistory(items,songs,limit=5){
 const byId=new Map(songs.map(s=>[s.id,s]));
 return (Array.isArray(items)?[...new Set(items)]:[]).map(id=>byId.get(id)).filter(Boolean).slice(0,limit);
}

// Device-local layout and history; these preferences never enter the popularity database.
export const MOBILE_QUERY='(max-width: 800px)';
export function resolveInterface(preference,mobile){
 return preference==='desktop'||preference==='mobile'?preference:mobile?'mobile':'desktop';
}
export function recentItems(items,value,limit=12){
 if(typeof value!=='string'||!value.trim())return Array.isArray(items)?items:[];
 const clean=value.trim();
 return [clean,...(Array.isArray(items)?items:[]).filter(x=>typeof x==='string'&&x!==clean)].slice(0,limit);
}
export function availableHistory(items,songs,limit=5){
 const byId=new Map(songs.map(s=>[s.id,s]));
 return (Array.isArray(items)?[...new Set(items)]:[]).map(id=>byId.get(id)).filter(Boolean).slice(0,limit);
}

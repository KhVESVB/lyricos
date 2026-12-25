export const LANGS=['uk','ru','ro'];
export const TYPES=['verse','chorus','bridge','intro','outro','other'];
export const ID=/^[a-z0-9][a-z0-9-]{0,79}$/;
export function validateSong(s,categories=[]){
 const errs=[],check=(v,m)=>{if(!v)errs.push(m)},str=v=>typeof v==='string'&&v.trim()&&v.length<=10000;
 check(s&&typeof s==='object','Song must be an object');if(!s||typeof s!=='object')return errs;
 check(s.schemaVersion===1,'Schema version must be 1');check(typeof s.id==='string'&&ID.test(s.id),'Invalid ID');check(typeof s.slug==='string'&&ID.test(s.slug),'Invalid slug');
 const optString=(v)=>v==null||typeof v==='string'&&v.length<=10000,listOfStrings=v=>v==null||Array.isArray(v)&&v.every(x=>typeof x==='string'&&x.length<=10000);
 for(const k of ['originalTitle','source','copyright'])check(optString(s[k]),'Invalid '+k);for(const k of ['authors','composers','scripture','tags'])check(listOfStrings(s[k]),'Invalid '+k);if(s.year!=null)check(Number.isInteger(s.year)&&s.year>0&&s.year<3000,'Invalid year');
 check(['published','draft','unpublished'].includes(s.status),'Invalid status');
 check(/^\d{4}-\d\d-\d\d$/.test(s.dateAdded||''),'Invalid dateAdded');
 check(Array.isArray(s.categories)&&s.categories.every(x=>categories.includes(x)),'Invalid category IDs');
 const ts=s.translations||{};check(ts&&typeof ts==='object'&&!Array.isArray(ts),'Invalid translations');check(Object.keys(ts).length>0&&Object.keys(ts).every(x=>LANGS.includes(x)),'At least one supported translation required');
 for(const [l,v] of Object.entries(ts)){
 if(!v||typeof v!=='object'){errs.push(l+': invalid translation');continue}check(str(v.title),l+': title required');for(const k of ['alternativeTitles','translators'])check(listOfStrings(v[k]),l+': invalid '+k);for(const k of ['source','copyright'])check(optString(v[k]),l+': invalid '+k);const sections=v.sections||[];check(Array.isArray(sections)&&sections.length>0,l+': sections required');
 if(!Array.isArray(sections))continue;
 const ids=new Set();for(const x of sections){if(!x||typeof x!=='object'){errs.push(l+': invalid section');continue}check(typeof x.id==='string'&&ID.test(x.id)&&!ids.has(x.id),l+': invalid or repeated section id');ids.add(x.id);check(TYPES.includes(x.type),l+': invalid section type');check(Array.isArray(x.lines)&&x.lines.length&&x.lines.every(str),l+': lyrics required');}
 check(Array.isArray(v.defaultOrder)&&v.defaultOrder.length&&v.defaultOrder.every(x=>ids.has(x)),l+': invalid section order');
 if(v.music){check(typeof v.music==='object'&&!Array.isArray(v.music),l+': invalid music');check(optString(v.music.originalKey)&&optString(v.music.timeSignature),l+': invalid musical metadata');check(v.music.bpm==null||Number.isFinite(v.music.bpm)&&v.music.bpm>=30&&v.music.bpm<=250,l+': invalid BPM');check(listOfStrings(v.music.externalLinks)&&(v.music.externalLinks||[]).every(x=>x.startsWith('https://')),l+': invalid external links')}const charts=v.music?.charts||{};for(const [id,lines] of Object.entries(charts)){check(ids.has(id)&&Array.isArray(lines)&&lines.every(str),l+': invalid chord chart');}
 }
 return errs;
}
export const normalize=s=>String(s??'').normalize('NFC').toLocaleLowerCase().replace(/[șş]/g,'s').replace(/[țţ]/g,'t').replace(/[ăâ]/g,'a').replace(/î/g,'i').replace(/[’‘ʼ']/g,' ').replace(/[\p{P}\p{S}]/gu,' ').replace(/\s+/g,' ').trim();
export function distance(a,b){let row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let n=[i];for(let j=1;j<=b.length;j++)n[j]=Math.min(n[j-1]+1,row[j]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));row=n}return row[b.length]}
export function searchSongs(songs,q,categories=[],tags=[]){
 const nq=normalize(q);if(!nq)return songs.map(song=>({song,score:0}));const out=[];
 for(const song of songs){let best=null;for(const [lang,t] of Object.entries(song.translations)){
 const title=normalize([t.title,...(t.alternativeTitles||[]),song.originalTitle].join(' '));
 const lyrics=normalize(t.sections.flatMap(x=>x.lines).join(' '));
 const meta=normalize([...(song.authors||[]),...(song.composers||[]),...(t.translators||[]),...(song.scripture||[]),...categories.filter(x=>song.categories.includes(x.id)).flatMap(x=>[x.uk,x.ro]),...tags.filter(x=>(song.tags||[]).includes(x.id)).flatMap(x=>[x.uk,x.ro])].join(' '));
 const all=[title,lyrics,meta].join(' '),words=all.split(' ');let score=title.includes(nq)?100:lyrics.includes(nq)?60:meta.includes(nq)?50:0;
 if(!score&&nq.split(' ').every(x=>words.some(w=>w.includes(x)||(x.length>=4&&Math.abs(w.length-x.length)<=1&&distance(x,w)<=1))))score=15;
 if(score&&(!best||score>best.score))best={song,lang,score,snippet:t.sections.flatMap(x=>x.lines).find(x=>normalize(x).includes(nq))||t.title};
 }if(best)out.push(best)}
 return out.sort((a,b)=>b.score-a.score);
}
const PITCH=['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'],FLAT=['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'],SOL=['Do','Do#','Re','Re#','Mi','Fa','Fa#','Sol','Sol#','La','La#','Si'],SOLF=['Do','Reb','Re','Mib','Mi','Fa','Solb','Sol','Lab','La','Sib','Si'];
export function pitch(note){let n=note.replace('♯','#').replace('♭','b');let i=PITCH.indexOf(n);return i<0?FLAT.indexOf(n):i}
export function transposeChord(ch,shift=0,flat=false,sol=false){const m=ch.match(/^([A-G][#b♯♭]?)([^/]*)(?:\/([A-G][#b♯♭]?))?$/);if(!m)return ch;let names=sol?(flat?SOLF:SOL):(flat?FLAT:PITCH);let f=x=>pitch(x)<0?x:names[((pitch(x)+shift)%12+12)%12];return f(m[1])+m[2]+(m[3]?'/'+f(m[3]):'')}
export function chordParts(line){let result=[],re=/\[([^\]]+)\]([^\[]*)/g,m,start=line.indexOf('[');if(start<0)return [{chord:'',text:line}];if(start>0)result.push({chord:'',text:line.slice(0,start)});while((m=re.exec(line)))result.push({chord:m[1],text:m[2]});return result}
export function stripChords(s){return s.replace(/\[[^\]]+\]/g,'')}
export function importSections(text,lang='uk'){let parts=[],current=null;let start=(type='verse',num)=>{current={id:lang+'-'+type+'-'+(parts.length+1),type,number:num||undefined,pairKey:type+'-'+(num||parts.length+1),lines:[]};parts.push(current)};for(const line of text.replace(/\r/g,'').split('\n')){let m=line.trim().match(/^(куплет|строфа|verse|strofa|strofă|приспів|припев|chorus|refren|bridge|міст|бридж|punte)\s*(\d*)\s*[:.]?$/iu);if(m){const h=m[1].toLowerCase();start(/приспів|припев|chorus|refren/.test(h)?'chorus':/bridge|міст|бридж|punte/.test(h)?'bridge':'verse',Number(m[2])||undefined);continue}if(!line.trim()){if(current?.lines.length)current=null;continue}if(!current)start('verse');current.lines.push(line)}return parts.filter(p=>p.lines.length)}

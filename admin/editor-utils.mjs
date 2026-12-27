import {importSections,stripChords,normalize,validateSong,ID,LANGS,transposeChord,distance} from '/model.mjs';
export const unique=a=>[...new Set(a)];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function createSong(lang='uk',id='s-'+crypto.randomUUID()){
 return {schemaVersion:1,id,slug:id,status:'published',dateAdded:new Date().toISOString().slice(0,10),authors:[],composers:[],categories:[],tags:[],scripture:[],translations:{[lang]:{title:'',sections:[{id:lang+'-v1',type:'verse',number:1,pairKey:'v1',lines:['']}],defaultOrder:[lang+'-v1']}}};
}
export function parseText(text,lang,title){
 // Interpret only user-supplied text/chords. Never synthesize chord charts.
 const lines=text.replace(/^\uFEFF/,'').replace(/\r/g,'').split('\n');
 let heading=title,artist='',key='',bpm=null;const body=[];
 for(const line of lines){
  const d=line.match(/^\s*\{(title|t|artist|subtitle|key|tempo|start_of_chorus|soc|end_of_chorus|eoc|start_of_verse|sov|end_of_verse|eov|comment|c):?\s*([^}]*)\}\s*$/i);
  if(!d){if(/^\s*\{[^}]+\}\s*$/.test(line))throw Error('Unsupported ChordPro directive: '+line);body.push(line);continue}
  const name=d[1].toLowerCase(),value=d[2].trim();if(['title','t'].includes(name))heading=value;else if(['artist','subtitle'].includes(name))artist=value;else if(name==='key')key=value;else if(name==='tempo')bpm=Number(value);else if(['start_of_chorus','soc'].includes(name))body.push('Chorus');else if(['start_of_verse','sov'].includes(name))body.push('Verse');else if(['end_of_chorus','eoc','end_of_verse','eov'].includes(name))body.push('');else if(value&&/^(verse|chorus|bridge|куплет|приспів|strofa|refren)/i.test(value))body.push(value);
 }
 const raw=importSections(body.join('\n'),lang);if(!raw.length)throw Error('No lyrics found');
 const charts={};const sections=raw.map(s=>{if(s.lines.some(l=>/\[[^\]]+\]/.test(l)))charts[s.id]=s.lines.slice();return {...s,lines:s.lines.map(stripChords)}});
 const music={...(key?{originalKey:key}:{}),...(bpm?{bpm}:{}),...(Object.keys(charts).length?{charts}:{})};
 return {title:heading,authors:artist?[artist]:[],translation:{title:heading,sections,defaultOrder:sections.map(s=>s.id),...(Object.keys(music).length?{music}:{})}};
}
export function importFile(name,text,lang){
 if(/\.json$/i.test(name)){const s=JSON.parse(text.replace(/^\uFEFF/,''));if(!s||typeof s!=='object'||!ID.test(s.id||'')||!s.translations||!Object.keys(s.translations).some(l=>LANGS.includes(l)))throw Error('Invalid LyricOS JSON');return s}
 if(!/\.(txt|cho|chopro|chordpro|crd|pro)$/i.test(name))throw Error('Unsupported file type');
 const d=parseText(text,lang,name.replace(/\.[^.]+$/,'').replace(/[_-]/g,' ')),s=createSong(lang);s.translations[lang]=d.translation;s.authors=d.authors;return s;
}
export function chartLineAt(line,offset,chord){
 // An insertion uses the exact text position, skipping existing bracket tokens.
 if(!/^[A-G][#b♯♭]?(?:[A-Za-z0-9+#b♯♭°ø()/-]{0,20})$/.test(chord))throw Error('Invalid chord');
 let i=0,n=0;while(i<line.length){if(line[i]==='['){const end=line.indexOf(']',i+1);if(end>=0){if(n===offset)return line.slice(0,i)+'['+chord+']'+line.slice(end+1);i=end+1;continue}}
  if(n===offset)break;i++;n++;
 }return line.slice(0,i)+'['+chord+']'+line.slice(i);
}
export function songErrors(song,categories,tags){
 try{return [...validateSong(song,categories.map(c=>c.id)),...((song.tags||[]).some(id=>!tags.some(t=>t.id===id))?['Unknown tag']:[])]}catch{return ['Invalid song structure']}
}
export function filterSongs(items,filters){
 const q=normalize(filters.q);return items.filter(s=>(!q||normalize([s.id,s.title,...Object.values(s.titles||{}),...(s.authors||[])].join(' ')).includes(q))&&(!filters.lang||s.languages?.includes(filters.lang))&&(!filters.category||s.categories?.includes(filters.category))&&(!filters.tag||s.tags?.includes(filters.tag))&&(!filters.status||s.status===filters.status)&&(!filters.chords||Boolean(s.hasChords)===(filters.chords==='yes'))).sort((a,b)=>filters.sort==='date'?(b.dateAdded||'').localeCompare(a.dateAdded||'')||a.title.localeCompare(b.title):filters.sort==='desc'?b.title.localeCompare(a.title):a.title.localeCompare(b.title));
}

// Suggestions are entirely local and advisory; no song text is sent to a
// third-party service. These are simple keyword hints rather than AI analysis.
export function duplicateCandidates(song,items){
 const titles=Object.values(song.translations||{}).map(t=>normalize(t.title).slice(0,300)).filter(Boolean);
 return items.filter(s=>s.id!==song.id&&[...Object.values(s.titles||{}),s.title].some(v=>{const n=normalize(v).slice(0,300);return titles.some(t=>n===t||(t.length>=8&&Math.abs(t.length-n.length)<=2&&distance(t,n)<=2))})).slice(0,6);
}
const keywords={
 praise:['поклон','слав','хвал','inchin','laud','slav'],
 thanksgiving:['подяк','дякую','благодар','multum','recunost'],
 prayer:['молит','молюсь','молю','rugaci','ma rog'],
 'christian-life':['життя','вір','віра','жизн','credint','viata','urma'],
 comfort:['потіх','підбадьор','утеш','наді','mangai','sperant'],
 father:['отець','отче','отец','tatal','tata'],
 christ:['ісус','христ','иисус','isus','hristos','cristos'],
 spirit:['дух свят','святий дух','дух святой','duhul sfant','spiritul sfant'],
 salvation:['спасін','спасен','прощен','mantu','iert'],
 eternity:['вічн','вечн','небес','cerul','vesnic'],
 christmas:['різдв','рождеств','craciun','betleem','вифлеєм'],
 passion:['хрест','розпят','крест','cruce','rastign'],
 resurrection:['воскрес','великд','воскресен','invi','paste'],
 pentecost:['пятидесят','п’ятидесят','rusalii','cincizecim'],
 harvest:['жнив','жати','road','seceris'],
 communion:['вечеря','вечерю','вечер','cina','pahar'],
 baptism:['хрещ','крещ','botez'],
 fellowship:['церкв','спільн','брат','biseric','frat','partasie'],
 mission:['місі','євангел','евангел','misiun','evanghel'],
 children:['діти','дитя','дети','copii','copil','tiner'],
 family:['сім','родин','семь','famil','casator'],
 funerals:['похорон','смерт','прощан','inmormant','moarte']
};
export function classificationHints(song,list,kind){
 const text=normalize(Object.values(song.translations||{}).map(t=>[t.title,...(t.sections||[]).flatMap(s=>s.lines||[])].join(' ')).join(' '));
 if(!text)return [];
 return list.filter(x=>!(song[kind]||[]).includes(x.id)).map(x=>{
 const terms=[...(kind==='categories'?keywords[x.id]||[]:[]),...normalize(x.uk).split(' ').filter(w=>w.length>=4),...normalize(x.ro).split(' ').filter(w=>w.length>=4)];
 return {id:x.id,score:new Set(terms.map(normalize).filter(w=>w&&text.includes(w))).size};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6).map(x=>x.id);
}
export function transposeTranslation(translation,shift){
 if(!Number.isInteger(shift)||shift===0||Math.abs(shift)>11)throw Error('Choose a nonzero semitone shift');
 const music=translation.music;if(!music)return false;
 const charts=music.charts||{},flat=/b|♭/.test(music.originalKey||'');
 let changed=false;
 for(const [id,lines] of Object.entries(charts))charts[id]=lines.map(line=>line.replace(/\[([^\]]+)\]/g,(whole,ch)=>{const next=transposeChord(ch,shift,flat);if(next!==ch)changed=true;return '['+next+']'}));
 if(music.originalKey){const key=transposeChord(music.originalKey,shift,flat);if(key!==music.originalKey)changed=true;music.originalKey=key}
 return changed;
}

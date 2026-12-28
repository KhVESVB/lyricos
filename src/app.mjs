import {searchSongs,normalize,transposeChord,pitch,chordParts,stripChords} from './model.mjs';
import {createPopularity,rankedSongs,POPULARITY_ORIGIN,rankingYear,validRankingYear,FIRST_RANKING_YEAR} from './popularity.mjs';
import {startOfflineUpdates,readWorkerStatus} from './offline-update.mjs';
import {createAccounts,passkeysSupported} from './accounts.mjs';
import {MOBILE_QUERY,resolveInterface,mobileEntry,clearMobileEntry,recentItems,availableHistory} from './interface.mjs';
const base=document.querySelector('meta[name=lyricos-base]').content;
const root=document.querySelector('#app');const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const A=(p='')=>base+p.replace(/^\//,'');const json=await fetch(A('data.json')).then(r=>{if(!r.ok)throw Error('Library unavailable');return r.json()}).catch(()=>null);
if(!json){root.textContent='Бібліотека недоступна / Biblioteca indisponibilă. Connect and reload.';throw Error('No library')}
const {songs,categories,tags,church,version}=json;
const livePopularity=location.origin===POPULARITY_ORIGIN&&base==='/lyricos/';
let popularityStorage;try{popularityStorage=localStorage}catch{}
const popularity=createPopularity(songs,{storage:popularityStorage});

const STORE='lyricos-v1';let stored={};try{stored=JSON.parse(localStorage.getItem(STORE)||'{}')}catch{}
let prefs={ui:'uk',lang:'uk',theme:'system',font:20,align:'left',layout:'auto',notation:'letters',flat:false,favs:[],collections:[],keys:{},interfaceMode:'auto',visualStyle:'classic',recentSongs:[],recentSearches:[],...stored};
// Preserve old device favourites privately for optional import after approval.
const legacyKey='lyricos-legacy-private-v1';let legacy=null;
try{legacy=JSON.parse(localStorage.getItem(legacyKey)||'null');if(!legacy&&(prefs.favs.length||prefs.collections.length||prefs.recentSongs.length)){legacy={favs:prefs.favs,collections:prefs.collections,recentSongs:prefs.recentSongs};localStorage.setItem(legacyKey,JSON.stringify(legacy))}localStorage.removeItem('lyricos-global-popularity-v1')}catch{}
let viewSession;try{viewSession=typeof window!=='undefined'?window.sessionStorage:undefined}catch{}
let mobileEntryMode=mobileEntry(location.search,viewSession);
let accountNotice='',accountBusy=false,accountBooted=false,registrationFull=false,passkeyInfo=null,passkeyLoadError=false,passkeyLoading=false;
const accounts=createAccounts({storage:popularityStorage,sessionStorage:viewSession,notify:()=>{applyPrivate();if(accountBooted&&route()!=='projector'&&route()!=='presentation'&&!document.activeElement?.matches('input,select,textarea'))render()}});
const privateState=()=>({favs:prefs.favs,collections:prefs.collections,recentSongs:prefs.recentSongs});
const allowedPrivate=()=>accounts.active();
function applyPrivate(){Object.assign(prefs,accounts.state())}
applyPrivate();
const deviceQuery=typeof matchMedia==='function'?matchMedia(MOBILE_QUERY):null;
const interfacePreference=()=>mobileEntryMode?'mobile':prefs.interfaceMode;
const interfaceMode=()=>resolveInterface(interfacePreference(),!!deviceQuery?.matches);
const mobile=()=>interfaceMode()==='mobile';
const standalone=()=>!!(typeof matchMedia==='function'&&matchMedia('(display-mode: standalone)').matches||navigator.standalone);
let installPrompt=null;
const save=()=>{try{accounts.change(privateState());const {favs,collections,recentSongs,...devicePrefs}=prefs;localStorage.setItem(STORE,JSON.stringify(devicePrefs))}catch{toast('Local storage unavailable')}};
const text=(uk,ro)=>prefs.ui==='ro'?ro:uk,L={uk:'Українська',ru:'Русский',ro:'Română'},code={uk:'UA',ru:'RU',ro:'RO'};
const words={account:['Профіль','Cont','♙'],search:['Пошук','Căutare','⌕'],home:['Головна','Acasă','⌂'],songs:['Усі пісні','Toate cântările','☷'],popularity:['Рейтинг пісень','Clasamentul cântărilor','↗'],categories:['Категорії','Categorii','▦'],authors:['Автори','Autori','♙'],themes:['Теми','Teme','#'],scripture:['Біблійні тексти','Referințe biblice','▤'],favourites:['Обране','Favorite','♡'],collections:['Добірки','Colecții','≡'],settings:['Налаштування','Setări','⚙'],about:['Про збірник','Despre','ⓘ'],presentation:['Проєкція','Proiecție','▣']};
const w=k=>text(words[k]?.[0]||k,words[k]?.[1]||k);
const sort=(arr,key)=>[...arr].sort((a,b)=>key(a).localeCompare(key(b),prefs.lang));
const avail=s=>Object.keys(s.translations),preferred=s=>[prefs.lang,prefs.ui,'uk','ro','ru'].find(l=>s.translations[l])||avail(s)[0],title=(s,l=preferred(s))=>s.translations[l]?.title||s.translations[preferred(s)].title;
const songUrl=(s,l)=>A('songs/'+s.id+'/'+s.slug+'/'+(l?'?lang='+l:''));
const getSong=id=>songs.find(s=>s.id===id),uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);
const route=()=>decodeURIComponent(location.pathname.slice(base.length)).replace(/(?:index\.html)?\/$/,'').replace(/^\//,'').replace(/index\.html$/,'');
const params=()=>new URLSearchParams(location.search);
const isRankingPage=()=>['','home','popularity'].includes(route());
function selectedRankingYear(){
 const current=rankingYear(),raw=params().get('year'),year=Number(raw);
 return route()==='popularity'&&/^\d{4}$/.test(raw||'')&&validRankingYear(year,current)?year:current;
}
let rankYear=selectedRankingYear(),popularRanking=popularity.cached(rankYear),popularityState=livePopularity?'loading':'unavailable';
let rankingRequest=0,displayCalendarYear=rankingYear();
const rankingUrl=year=>nav('popularity')+'?year='+year;

let filter=params().get('langfilter')||'',categoryFilter=params().get('category')||'',query=params().get('q')||'',selectedCollection=params().get('collection')||'',collectionSearch='',reading={},scrollTimer,beatTimer,wake,offlineUpdater,offlineStatus='…',showMore=false;
function toast(msg){document.querySelector('.toast')?.remove();let d=document.createElement('div');d.className='toast';d.textContent=msg;document.body.append(d);setTimeout(()=>d.remove(),2700)}
function nav(k){return A(k==='home'?'':k==='search'?'songs/?view=search':k+'/')}
function btn(action,label,extra='',cl=''){return '<button class="'+cl+'" data-action="'+action+'" '+extra+'>'+label+'</button>'}
function option(value,label,selected){return '<option value="'+esc(value)+'" '+(selected===value?'selected':'')+'>'+esc(label)+'</option>'}
function link(k,active){
 const current=active===k;const locked=['favourites','collections'].includes(k)&&!allowedPrivate();
 return '<a href="'+nav(k)+'" class="'+(current?'active':'')+'"'+(current?' aria-current="page"':'')+'><span class="ico" aria-hidden="true">'+words[k][2]+'</span><span>'+esc(w(k))+(locked?' <small aria-label="'+text('Потрібна реєстрація','Necesită înregistrare')+'">🔒</small>':'')+'</span></a>';
}
function shell(content,active){
 const c=church[prefs.ui],keys=Object.keys(words).filter(k=>!['presentation','search'].includes(k)),mobileKeys=['home','search','categories','favourites'];
 const navActive=active==='songs'?'search':active;
 document.body.dataset.theme=prefs.theme;document.body.dataset.visual=prefs.visualStyle==='modern'?'modern':'classic';document.body.dataset.interface=interfaceMode();document.body.dataset.page=active;document.documentElement.lang=prefs.ui;
 root.innerHTML='<div class="shell"><aside class="sidebar"><a class="brand" href="'+A()+'"><img src="'+A('icon.svg')+'" alt=""><div><strong>'+esc(c.short)+'</strong><small>'+esc(c.locality)+'</small></div></a><nav class="nav">'+keys.map(k=>link(k,active)).join('')+'</nav><div class="sidebar-footer">'+link('presentation',active)+'<small>Powered by LyricOS</small></div></aside><div class="shell-body"><header class="topbar"><a class="mobile-brand" href="'+A()+'"><img src="'+A('icon.svg')+'" alt=""><strong>'+esc(c.short)+'</strong></a><div class="global-search"><span aria-hidden="true">⌕</span><input id="global-search" type="search" aria-label="'+w('search')+'" placeholder="'+text('Пошук за назвою, текстом, автором…','Caută titlu, text, autor…')+'" value="'+esc(active==='songs'?query:'')+'"></div><div class="right"><a class="btn account-link" href="'+nav('account')+'">'+(accounts.profile()?text('Профіль','Cont'):text('Увійти','Intră'))+'</a><select id="ui-lang" aria-label="'+text('Мова інтерфейсу','Limba interfeței')+'">'+option('uk','UA',prefs.ui)+option('ro','RO',prefs.ui)+'</select>'+btn('theme',prefs.theme==='dark'?'☀':'☾','aria-label="'+text('Тема','Temă')+'"','iconbtn')+'</div></header><main class="main stack" id="main">'+content+'<footer class="footer">Powered by LyricOS</footer></main></div></div><nav class="mobile-nav" aria-label="'+text('Основна навігація','Navigare principală')+'">'+mobileKeys.map(k=>link(k,navActive)).join('')+btn('more','<span class="ico" aria-hidden="true">···</span><span>'+text('Ще','Mai mult')+'</span>','aria-expanded="'+showMore+'" aria-controls="mobile-more"',''+(showMore?'active':''))+'</nav>'+(showMore?'<div class="menu-shade" data-action="more"></div><nav id="mobile-more" class="mobile-more" aria-label="'+text('Інші розділи','Mai multe secțiuni')+'">'+keys.filter(k=>!mobileKeys.includes(k)).map(k=>link(k,active)).join('')+link('presentation',active)+btn('more',text('Закрити','Închide'),'','mobile-menu-close')+'</nav>':'');
}

function empty(msg){return '<p class="empty">'+esc(msg)+'</p>'}
function highlight(value,q){
 const str=String(value??''),needle=String(q||'').trim();if(!needle)return esc(str);
 const i=str.toLocaleLowerCase().indexOf(needle.toLocaleLowerCase());
 if(i>=0)return esc(str.slice(0,i))+'<mark>'+esc(str.slice(i,i+needle.length))+'</mark>'+esc(str.slice(i+needle.length));
 const terms=normalize(needle).split(' ').filter(Boolean);
 return str.split(/([\p{L}\p{N}’'ʼ-]+)/gu).map(part=>terms.some(t=>normalize(part).includes(t))?'<mark>'+esc(part)+'</mark>':esc(part)).join('');
}
function row(s,match,opens){let l=match?.lang||preferred(s);return '<div class="song-row"><a class="songlink" href="'+songUrl(s,match?.lang||l)+'"><b>'+highlight(title(s,l),query)+'</b><small>'+esc((s.authors||[]).join(', '))+(match?.snippet?' · '+highlight(match.snippet,query):'')+'</small></a><span class="langs" title="'+esc(avail(s).map(x=>L[x]).join(', '))+'">'+avail(s).map(x=>code[x]).join(' · ')+'</span>'+(opens===undefined?'':openingCount(opens))+btn('fav',prefs.favs.includes(s.id)?'♥':'♡','data-id="'+s.id+'" aria-label="'+text('Обране','Favorite')+'"','iconbtn '+(prefs.favs.includes(s.id)?'saved':''))+'</div>'}
const eyeIcon='<svg class="count-eye" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>';
function openingCount(opens){
 if(!allowedPrivate()){
  const label=text('Переглянути кількість відкриттів — потрібна реєстрація','Vezi numărul de accesări — necesită înregistrare');
  return btn('view-count',eyeIcon,'type="button" aria-label="'+esc(label)+'" title="'+esc(label)+'"','open-count count-button');
 }
 const value=opens===null?'—':new Intl.NumberFormat(prefs.ui==='ro'?'ro-RO':'uk-UA').format(opens);
 const label=opens===null?text('Кількість відкриттів недоступна','Numărul de accesări este indisponibil'):text('Відкриттів: ','Accesări: ')+value;
 return '<span class="open-count" title="'+esc(label)+'"><span class="sr-only">'+esc(label)+'</span>'+eyeIcon+'<span aria-hidden="true">'+esc(value)+'</span></span>';
}
function panel(heading,content,tail=''){return '<section class="panel"><div class="panel-head"><h2>'+esc(heading)+'</h2>'+tail+'</div>'+content+'</section>'}
function cats(list){return '<div class="directory">'+list.map(c=>'<a href="'+A('songs/?category='+encodeURIComponent(c.id))+'">'+esc(c[prefs.ui])+'<span class="muted">'+songs.filter(s=>s.categories.includes(c.id)).length+'</span></a>').join('')+'</div>'}
function rankingHeading(year){
 return text('Найпопулярніші пісні '+year+' року','Cele mai populare cântări din '+year);
}
function popularRows(limit=10){
 let note='';
 if(popularRanking===null){
  return empty(popularityState==='loading'?text('Завантажуємо рейтинг…','Se încarcă clasamentul…'):text('Рейтинг недоступний. Спробуйте пізніше.','Clasamentul este indisponibil. Încearcă mai târziu.'));
 }
 if(popularityState==='unavailable')note=text('Останній доступний рейтинг','Ultimul clasament disponibil');
 const cachedCounts=accounts.cachedCounts(rankYear),counts=new Map((cachedCounts||[]).map(x=>[x.id,x.opens]));
 const ranked=rankedSongs(songs,popularRanking,limit);
 return (note?empty(note):'')+(ranked.length?ranked.map((s,i)=>'<div class="ranked-row"><span class="rank-number" aria-label="'+esc(text('Місце ','Locul ')+(i+1))+'">'+(i+1)+'</span>'+row(s,undefined,allowedPrivate()?(counts.get(s.id)??null):null)+'</div>').join(''):empty(text('Рейтинг за цей рік ще формується.','Clasamentul pentru acest an este în curs de formare.')));
}
function rankingPage(){
 const current=rankingYear(),years=Array.from({length:Math.max(0,current-FIRST_RANKING_YEAR+1)},(_,i)=>current-i);
 return '<h1>'+esc(w('popularity'))+'</h1><section class="panel"><div class="panel-head ranking-year-head"><h2>'+esc(rankingHeading(rankYear))+'</h2><label class="ranking-year-select">'+text('Рік','Anul')+' <select id="ranking-year" aria-label="'+text('Оберіть рік','Selectează anul')+'">'+years.map(year=>option(String(year),String(year)+(year===current?text(' (поточний)',' (curent)'):''),String(rankYear))).join('')+'</select></label></div><div id="annual-popular">'+popularRows(Infinity)+'</div></section><a class="btn ranking-home" href="'+nav('home')+'">← '+text('На головну','Acasă')+'</a>';
}
function home(){
 const c=church[prefs.ui],recent=availableHistory(prefs.recentSongs,songs,5),favourite=availableHistory(prefs.favs,songs,5);
 const personalRows=(items,message)=>items.map(s=>row(s)).join('')||empty(message);
 const shortcuts=['songs','categories','favourites','collections','authors','presentation'];
 const top='<section class="hero home-hero"><div><p class="eyebrow">'+esc(c.title)+'</p><h1>'+esc(c.name)+'</h1><p class="locality">'+esc(c.locality)+'</p></div><form class="search-row" id="home-search-form"><input id="home-search" type="search" aria-label="'+w('search')+'" placeholder="'+text('Знайти пісню…','Găsește o cântare…')+'">'+btn('home-search',text('Пошук','Caută'),'type="submit"','primary')+'</form></section><div class="tiles home-tiles">'+shortcuts.map(k=>'<a class="tile" data-key="'+k+'" href="'+nav(k)+'"><span class="ico" aria-hidden="true">'+words[k][2]+'</span><div><strong>'+esc(w(k))+'</strong><small>'+esc(k==='songs'?songs.length+' '+text('пісень','cântări'):k==='categories'?categories.length+' '+text('категорії','categorii'):k==='favourites'&&!allowedPrivate()?'🔒 '+text('Потрібна реєстрація','Necesită cont'):k==='collections'&&!allowedPrivate()?'🔒 '+text('Потрібна реєстрація','Necesită cont'):k==='favourites'?prefs.favs.length+' '+text('збережено','salvate'):k==='collections'?prefs.collections.length+' '+text('добірок','colecții'):'')+'</small></div></a>').join('')+'</div>';
 const popularCard='<div class="dashboard-popular">'+ panel(rankingHeading(rankYear),'<div id="home-popular">'+popularRows()+'</div>','<a href="'+rankingUrl(Math.max(FIRST_RANKING_YEAR,rankYear-1))+'">'+text('Рейтинг за роками','Clasament pe ani')+' →</a>')+'</div>';
 const recentCard='<div class="dashboard-recent">'+ panel(text('Нещодавно відкриті','Deschise recent'),allowedPrivate()?personalRows(recent,text('Відкриті пісні з’являться тут','Cântările deschise vor apărea aici')):gate(false),recent.length?btn('clear-recent',text('Очистити','Șterge'),'','text-button'):'')+'</div>';
 const favouriteCard='<div class="dashboard-favourites">'+ panel(w('favourites'),allowedPrivate()?personalRows(favourite,text('Збережіть пісні, натиснувши ♡','Salvează cântări cu ♡')):gate(false),'<a href="'+nav('favourites')+'">'+text('Усі','Toate')+' →</a>')+'</div>';
 const categoryCard=panel(w('categories'),cats(categories.slice(0,8)),'<a href="'+nav('categories')+'">'+text('Усі','Toate')+' →</a>');
 const dashboard=mobile()?'<div class="dashboard-grid dashboard-mobile-primary">'+popularCard+'</div>'+categoryCard+'<div class="dashboard-grid dashboard-mobile-personal">'+recentCard+favouriteCard+'</div>':'<div class="dashboard-grid">'+popularCard+recentCard+favouriteCard+'</div>'+categoryCard;
 return top+dashboard+(songs.some(s=>s.demo)?'<div class="notice">'+text('Демонстраційні тексти. Замініть їх затвердженим репертуаром перед запуском.','Texte demonstrative. Înlocuiți-le cu repertoriul aprobat înainte de lansare.')+'</div>':'');
}
function songResults(){
 const p=params(),arr=songs.filter(s=>(!filter||s.translations[filter])&&(!categoryFilter||s.categories.includes(categoryFilter))&&(!p.get('tag')||(s.tags||[]).includes(p.get('tag')))&&(!p.get('author')||[...(s.authors||[]),...(s.composers||[]),...Object.values(s.translations).flatMap(t=>t.translators||[])].includes(p.get('author')))&&(!p.get('ref')||(s.scripture||[]).includes(p.get('ref'))));
 let results=searchSongs(arr,query,categories,tags);if(!query)results=sort(results,r=>title(r.song));
 return results.map(r=>row(r.song,query?r:null)).join('')||empty(text('Нічого не знайдено','Niciun rezultat'));
}
function searchHistory(){
 const recent=Array.isArray(prefs.recentSearches)?prefs.recentSearches.slice(0,8):[];
 return !query.trim()&&recent.length?'<section class="panel search-history"><div class="panel-head"><h2>'+text('Нещодавні пошуки','Căutări recente')+'</h2>'+btn('clear-searches',text('Очистити','Șterge'),'','text-button')+'</div><div class="search-chips">'+recent.map(q=>btn('recent-query',esc(q),'data-query="'+esc(q)+'"')).join('')+'</div></section>':'';
}
function list(){
 return '<h1>'+esc(params().get('view')==='search'?w('search'):w('songs'))+'</h1><section class="panel search-panel"><form class="filterbar" id="list-search-form"><div class="search-field"><span aria-hidden="true">⌕</span><input id="list-search" type="search" aria-label="'+w('search')+'" placeholder="'+text('Пошук пісень…','Caută cântări…')+'" value="'+esc(query)+'"></div><div class="search-filters"><select id="language-filter" aria-label="'+text('Мова','Limbă')+'">'+option('',text('Усі мови','Toate limbile'),filter)+Object.keys(L).map(l=>option(l,L[l],filter)).join('')+'</select><select id="category-filter" aria-label="'+w('categories')+'">'+option('',text('Усі категорії','Toate categoriile'),categoryFilter)+categories.map(c=>option(c.id,c[prefs.ui],categoryFilter)).join('')+'</select><a class="btn" href="'+nav('search')+'">'+text('Скинути','Resetează')+'</a></div></form></section><div id="recent-searches">'+searchHistory()+'</div><div class="panel" id="results">'+songResults()+'</div>';
}

function directory(type){if(type==='categories')return '<h1>'+w(type)+'</h1>'+panel(w(type),cats(categories));let values=[],param='';if(type==='authors'){values=[...new Set(songs.flatMap(s=>[...(s.authors||[]),...(s.composers||[]),...Object.values(s.translations).flatMap(t=>t.translators||[])]))];param='author'}else if(type==='themes'){return '<h1>'+w(type)+'</h1>'+panel(w(type),'<div class="directory">'+tags.map(t=>'<a href="'+A('songs/?tag='+t.id)+'">'+esc(t[prefs.ui])+'</a>').join('')+'</div>')}else{values=[...new Set(songs.flatMap(s=>s.scripture||[]))];param='ref'}return '<h1>'+w(type)+'</h1>'+panel(w(type),'<div class="directory">'+sort(values,x=>x).map(v=>'<a href="'+A('songs/?'+param+'='+encodeURIComponent(v))+'">'+esc(v)+'</a>').join('')+'</div>')}
function sectionLabel(s,l){let m={uk:{verse:'Куплет',chorus:'Приспів',bridge:'Бридж',intro:'Вступ',outro:'Закінчення',other:'Частина'},ru:{verse:'Куплет',chorus:'Припев',bridge:'Бридж',intro:'Вступление',outro:'Окончание',other:'Часть'},ro:{verse:'Strofa',chorus:'Refren',bridge:'Punte',intro:'Introducere',outro:'Final',other:'Secțiune'}};return (m[l]?.[s.type]||s.type)+(s.number?' '+s.number:'')}
function initReader(s){if(reading.id!==s.id){let l=params().get('lang');reading={id:s.id,lang:s.translations[l]?l:preferred(s),second:'',chords:false,shift:(prefs.collections.find(c=>c.id===params().get('collection'))?.entries.find(e=>e.id===params().get('entry'))?.shift??prefs.keys[s.id])||0,capo:0,scroll:0,full:false,diagram:'',bpm:s.translations[s.translations[l]?l:preferred(s)]?.music?.bpm||76}}}
function renderSection(s,sec,l,chords){if(!sec)return '<div class="section muted">'+text('Переклад відсутній','Traducere indisponibilă')+'</div>';let music=s.translations[l].music,chart=chords&&music?.charts?.[sec.id];return '<div class="section"><div class="section-label">'+esc(sectionLabel(sec,l))+(reading.second?' · '+code[l]:'')+'</div>'+ (chart?chart.map(line=>'<div class="chord-line">'+chordParts(line).map(p=>'<span class="chord-part"><span class="chord-name" data-action="diagram" data-chord="'+esc(transposeChord(p.chord,reading.shift-reading.capo,prefs.flat))+'">'+esc(transposeChord(p.chord,reading.shift-reading.capo,prefs.flat,prefs.notation==='sol'))+'</span><span>'+esc(p.text)+'</span></span>').join('')+'</div>').join(''):sec.lines.map(line=>'<div class="line">'+esc(line)+'</div>').join(''))+'</div>'}
function lyrics(s){let a=s.translations[reading.lang].sections,b=s.translations[reading.second]?.sections;let c='';if(!b)c=a.map(sec=>renderSection(s,sec,reading.lang,reading.chords)).join('');else{let used=new Set();let pairs=a.map(sec=>{let i=b.findIndex((v,i)=>!used.has(i)&&sec.pairKey&&v.pairKey===sec.pairKey);if(i<0)i=b.findIndex((v,i)=>!used.has(i)&&v.type===sec.type&&v.number===sec.number);if(i>=0)used.add(i);return [sec,b[i]]});b.forEach((x,i)=>{if(!used.has(i))pairs.push([null,x])});c=pairs.map(([x,y])=>'<div class="bilingual-row '+(prefs.layout==='stack'?'stacked':prefs.layout==='cols'?'cols':'')+'"><div>'+renderSection(s,x,reading.lang,reading.chords)+'</div><div>'+renderSection(s,y,reading.second,false)+'</div></div>').join('')}return '<div class="lyrics" style="font-size:'+prefs.font+'px;text-align:'+prefs.align+'">'+c+'</div>'}
function info(s){let t=s.translations[reading.lang],items=[[text('Оригінальна назва','Titlu original'),s.originalTitle],[text('Інші назви','Alte titluri'),t.alternativeTitles],[text('Автори','Autori'),s.authors],[text('Композитори','Compozitori'),s.composers],[text('Перекладачі','Traducători'),t.translators],[text('Рік','An'),s.year],[w('categories'),categories.filter(c=>s.categories.includes(c.id)).map(c=>c[prefs.ui])],[w('themes'),tags.filter(c=>s.tags?.includes(c.id)).map(c=>c[prefs.ui])],[w('scripture'),s.scripture],[text('Джерело','Sursă'),t.source||s.source],[text('Право','Drepturi'),t.copyright||s.copyright],[text('Додано','Adăugată'),s.dateAdded]];return '<details class="panel details metadata"><summary>'+text('Інформація про пісню','Informații despre cântare')+'</summary><dl>'+items.filter(([,v])=>Array.isArray(v)?v.length:v).map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(Array.isArray(v)?v.join(', '):v)+'</dd>').join('')+'</dl></details>'}
const guitar={C:'x32010',D:'xx0232',E:'022100',F:'133211',G:'320003',A:'x02220',B:'x24442',Am:'x02210',Dm:'xx0231',Em:'022000',Bm:'x24432','C7':'x32310','D7':'xx0212','G7':'320001','A7':'x02020','E7':'020100'};
function diagrams(ch){if(!ch)return '';const m=ch.match(/^([A-G][#b]?)(m(?!aj))?(7)?$/),p=m?pitch(m[1]):-1,notes=p>=0?[p,(p+(m[2]?3:4))%12,(p+7)%12,...(m[3]?[(p+10)%12]:[])]:[];return '<div class="chord-visual"><strong>'+esc(ch)+'</strong><div><small>'+text('Гітара E A D G B E','Chitară E A D G B E')+'</small><div style="font-family:monospace;letter-spacing:5px">'+esc(guitar[ch]||'—')+'</div>'+ (guitar[ch]?'<small>x = '+text('не грати','nu se cântă')+' · 0 = '+text('відкрита','liberă')+'</small>':'<small>'+text('Аплікатура відсутня','Diagramă indisponibilă')+'</small>')+'</div><div><small>'+text('Фортепіано','Pian')+'</small><div class="piano">'+['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'].map((n,i)=>'<span class="key '+(n.includes('#')?'black ':'')+(notes.includes(i)?'active':'')+'">'+n+'</span>').join('')+'</div></div>'+btn('diagram-close','×','aria-label="Close"')+'</div>'}
function musician(s){let music=s.translations[reading.lang].music||{};let original=music.originalKey||'C';return '<div class="panel details stack musician-panel"><div class="toolbar"><b>'+text('Тональність','Tonalitate')+': '+esc(transposeChord(original,reading.shift,prefs.flat,prefs.notation==='sol'))+'</b>'+btn('transpose','−','data-delta="-1"')+btn('transpose','+','data-delta="1"')+btn('reset-key','↺')+'<label>Capo <select id="capo">'+Array.from({length:13},(_,i)=>option(String(i),String(i),String(reading.capo))).join('')+'</select></label><select id="notation">'+option('letters','C D E',prefs.notation)+option('sol','Do Re Mi',prefs.notation)+'</select><select id="accidental">'+option('sharp','♯',prefs.flat?'flat':'sharp')+option('flat','♭',prefs.flat?'flat':'sharp')+'</select></div><div class="toolbar"><small>'+esc(music.originalKey||'—')+' · '+esc(music.timeSignature||'—')+'</small><label>BPM <input id="bpm" type="number" min="30" max="250" value="'+reading.bpm+'" style="width:76px"></label>'+btn('beat',text('Метроном','Metronom'))+'<span id="beat" class="beat"></span>'+btn('print',text('Друк акордів','Tipărește acorduri'))+'</div>'+diagrams(reading.diagram)+(music.externalLinks||[]).filter(x=>typeof x==='string'&&x.startsWith('https://')).map(x=>'<a href="'+esc(x)+'" target="_blank" rel="noopener noreferrer">'+esc(x)+'</a>').join('')+'</div>'}
function reader(s){
 initReader(s);
 const v=s.translations[reading.lang],collection=prefs.collections.find(c=>c.id===params().get('collection')),entries=collection?.entries.filter(e=>getSong(e.songId))||[],sorted=collection?entries.map(e=>getSong(e.songId)):sort(songs,x=>title(x)),idx=collection?entries.findIndex(e=>e.id===params().get('entry')):sorted.findIndex(x=>x.id===s.id),contextUrl=(x,i)=>collection?songUrl(x,entries[i].lang)+'&collection='+encodeURIComponent(collection.id)+'&entry='+encodeURIComponent(entries[i].id):songUrl(x);
 const chordButton=btn('chords',reading.chords?text('Слова','Versuri'):text('Акорди','Acorduri'),'aria-pressed="'+reading.chords+'"','primary');
 const tools='<div class="toolbar">'+btn('share',text('Поділитися','Distribuie'))+btn('collection-add',text('До добірки','În colecție'))+btn('projection',w('presentation'))+btn('align',prefs.align==='left'?text('По центру','Centrat'):text('Ліворуч','Stânga'))+btn('wake',text('Не вимикати','Ecran activ'))+btn('copy',text('Копіювати','Copiază'))+btn('print',text('Друк','Tipărește'))+'</div><div class="toolbar"><label>'+text('Друга мова','A doua limbă')+' <select id="second">'+option('',text('Немає','Niciuna'),reading.second)+avail(s).filter(l=>l!==reading.lang).map(l=>option(l,L[l],reading.second)).join('')+'</select></label><select id="layout" aria-label="'+text('Розташування перекладів','Aranjarea traducerilor')+'">'+option('auto',text('Автоматично','Automat'),prefs.layout)+option('cols',text('Колонки','Coloane'),prefs.layout)+option('stack',text('По черзі','Alternat'),prefs.layout)+'</select></div>';
 return '<section class="song-head"><div class="toolbar song-heading-actions"><a href="'+nav('songs')+'">‹ '+w('songs')+'</a><span style="flex:1"></span>'+btn('fav',prefs.favs.includes(s.id)?'♥':'♡','data-id="'+s.id+'" aria-label="'+w('favourites')+'"','iconbtn '+(prefs.favs.includes(s.id)?'saved':''))+'</div><h1>'+esc(v.title)+'</h1>'+(s.authors?.length?'<p class="muted">'+esc(s.authors.join(', '))+'</p>':'')+'<div class="tabs">'+avail(s).map(l=>btn('song-lang',L[l],'data-lang="'+l+'" aria-pressed="'+(l===reading.lang)+'"',l===reading.lang?'active':'')).join('')+'</div></section><div class="reader-toolbar panel no-print"><div class="toolbar reader-primary">'+chordButton+btn('font','A−','data-delta="-2" aria-label="'+text('Зменшити текст','Micșorează textul')+'"')+btn('font','A+','data-delta="2" aria-label="'+text('Збільшити текст','Mărește textul')+'"')+btn('scroll',reading.scroll?text('Пауза','Pauză'):text('Прокрутка','Derulare'))+'<select id="scroll-speed" aria-label="'+text('Швидкість прокрутки','Viteza derulării')+'">'+[1,2,3,4,6].map(i=>option(String(i),String(i)+'×',String(reading.speed||2))).join('')+'</select>'+btn('full',reading.full?text('Вийти','Ieșire'):text('На весь екран','Ecran complet'),'aria-pressed="'+reading.full+'"')+btn('reader-tools',reading.tools?text('Менше','Mai puțin'):text('Ще','Mai mult'),'aria-expanded="'+!!reading.tools+'" aria-controls="reader-extra"','reader-more')+'</div><div id="reader-extra" class="reader-extra '+(reading.tools?'is-open':'')+'">'+tools+'</div></div>'+(reading.chords?musician(s):'')+lyrics(s)+info(s)+'<div class="toolbar song-neighbours">'+(idx>0?'<a class="btn" href="'+contextUrl(sorted[idx-1],idx-1)+'">‹ '+esc(title(sorted[idx-1]))+'</a>':'')+(idx<sorted.length-1?'<a class="btn" href="'+contextUrl(sorted[idx+1],idx+1)+'">'+esc(title(sorted[idx+1]))+' ›</a>':'')+'</div>';
}

function collectionMatches(){
 const results=searchSongs(songs,collectionSearch,categories,tags);
 return normalize(collectionSearch)?results:sort(results,r=>title(r.song));
}
function collectionSongOptions(results){
 return results.length?results.map(({song,lang})=>{
  const label=title(song);
  return option(song.id,lang&&lang!==preferred(song)&&title(song,lang)!==label?title(song,lang)+' · '+label:label,'');
 }).join(''):option('',text('Нічого не знайдено','Niciun rezultat'),'');
}
function collectionMatchStatus(results){return normalize(collectionSearch)?text('Знайдено: ','Rezultate: ')+results.length:''}
function collectionPicker(){
 const results=collectionMatches();
 return '<div class="collection-picker stack"><div class="search-field"><span aria-hidden="true">⌕</span><input id="collection-search" type="search" aria-label="'+text('Пошук пісні для добірки','Caută o cântare pentru colecție')+'" placeholder="'+text('Пошук за назвою, текстом, автором…','Caută titlu, text, autor…')+'" value="'+esc(collectionSearch)+'" aria-controls="add-song collection-search-status"></div><div class="toolbar collection-picker-actions"><select id="add-song" aria-label="'+text('Пісня для додавання','Cântare de adăugat')+'" '+(results.length?'':'disabled')+'>'+collectionSongOptions(results)+'</select>'+btn('add-entry',text('Додати','Adaugă'),results.length?'':'disabled','primary')+'</div><small id="collection-search-status" class="muted" role="status">'+collectionMatchStatus(results)+'</small></div>';
}
function changeCollectionSearch(value){
 collectionSearch=value;
 const results=collectionMatches(),select=document.querySelector('#add-song'),add=document.querySelector('[data-action="add-entry"]'),status=document.querySelector('#collection-search-status');
 if(select){select.innerHTML=collectionSongOptions(results);select.disabled=!results.length}
 if(add)add.disabled=!results.length;
 if(status)status.textContent=collectionMatchStatus(results);
}
function collectionPage(){let c=prefs.collections.find(c=>c.id===selectedCollection);return '<h1>'+w('collections')+'</h1><div class="toolbar"><input id="collection-name" placeholder="'+text('Назва добірки','Numele colecției')+'">'+btn('collection-create',text('Створити','Creează'),'','primary')+'</div><div class="panel">'+prefs.collections.map(x=>'<div class="song-row"><a class="songlink" href="'+A('collections/?collection='+x.id)+'"><b>'+esc(x.name)+'</b><small>'+x.entries.length+' '+text('пісень','cântări')+'</small></a>'+btn('collection-delete','×','data-id="'+x.id+'"')+'</div>').join('')+(!prefs.collections.length?empty(text('Створіть свою першу добірку','Creează prima colecție')):'')+'</div>'+(c?panel(c.name,'<div class="details stack">'+collectionPicker()+'<div class="toolbar">'+btn('launch-collection',w('presentation'),'','primary')+btn('rename-collection',text('Перейменувати','Redenumește'))+'</div>'+c.entries.map((e,i)=>{const s=getSong(e.songId);return '<div class="song-row"><div class="songlink"><b>'+esc(s?title(s,e.lang):text('Недоступна','Indisponibilă'))+'</b><div class="toolbar">'+(s?'<a class="btn" href="'+songUrl(s,e.lang)+'&collection='+encodeURIComponent(c.id)+'&entry='+encodeURIComponent(e.id)+'">'+text('Відкрити','Deschide')+'</a><select data-entry-lang="'+e.id+'">'+avail(s).map(l=>option(l,L[l],e.lang)).join('')+'</select><select data-entry-key="'+e.id+'">'+Array.from({length:12},(_,n)=>option(String(n),transposeChord(s.translations[e.lang]?.music?.originalKey||'C',n),String(e.shift||0))).join('')+'</select><input data-entry-order="'+e.id+'" aria-label="'+text('Порядок секцій','Ordinea secțiunilor')+'" value="'+esc((e.order||s.translations[e.lang]?.defaultOrder||[]).join(', '))+'"></div>':'')+'</div></div>'+btn('entry-move','↑','data-index="'+i+'" data-delta="-1"')+btn('entry-move','↓','data-index="'+i+'" data-delta="1"')+btn('entry-delete','×','data-index="'+i+'"')+'</div>'}).join('')+'</div>'):'')}
function settings(){
 const settingRow=([label,control])=>'<div class="settings-row"><b>'+label+'</b><div class="toolbar">'+control+'</div></div>';
 const install=standalone()?'<p class="muted">'+text('Ви вже використовуєте встановлений додаток.','Folosești deja aplicația instalată.')+'</p>':'<div class="install-options">'+(installPrompt?btn('install-app',text('Встановити додаток','Instalează aplicația'),'','primary'):'')+'<div><h3>Android</h3><p>'+text('Відкрийте меню Chrome ⋮ → «Встановити додаток» або «Додати на головний екран».','Deschide meniul Chrome ⋮ → „Instalează aplicația” sau „Adaugă pe ecranul de pornire”.')+'</p></div><div><h3>iPhone / iPad</h3><p>'+text('У Safari натисніть «Поділитися» → «На початковий екран» → «Додати».','În Safari apasă „Partajează” → „Adaugă la ecranul principal” → „Adaugă”.')+'</p></div><div><h3>'+text('Комп’ютер','Calculator')+'</h3><p>'+text('У Chrome або Edge відкрийте меню браузера та виберіть встановлення додатка, якщо доступне.','În Chrome sau Edge deschide meniul browserului și alege instalarea aplicației, dacă este disponibilă.')+'</p></div></div>';
 return '<h1>'+w('settings')+'</h1>'+panel(text('Інтерфейс','Interfață'),[
 [text('Мова інтерфейсу','Limba interfeței'),'<select id="ui-setting" aria-label="'+text('Мова інтерфейсу','Limba interfeței')+'">'+option('uk',L.uk,prefs.ui)+option('ro',L.ro,prefs.ui)+'</select>'],
 [text('Мова пісень','Limba cântărilor'),'<select id="pref-lang" aria-label="'+text('Мова пісень','Limba cântărilor')+'">'+Object.keys(L).map(l=>option(l,L[l],prefs.lang)).join('')+'</select>'],
 [text('Версія інтерфейсу','Tipul interfeței'),'<select id="interface-mode" aria-label="'+text('Версія інтерфейсу','Tipul interfeței')+'">'+option('auto',text('Автоматично','Automat'),interfacePreference())+option('desktop',text('Комп’ютер','Calculator'),interfacePreference())+option('mobile',text('Мобільний','Mobil'),interfacePreference())+'</select>'],
 [text('Стиль оформлення','Stil vizual'),'<select id="visual-style" aria-label="'+text('Стиль оформлення','Stil vizual')+'">'+option('classic',text('Класичний','Clasic'),prefs.visualStyle)+option('modern',text('Сучасне поклоніння','Închinare modernă'),prefs.visualStyle)+'</select>'],
 [text('Оформлення','Aspect'),'<select id="appearance" aria-label="'+text('Оформлення','Aspect')+'">'+option('system',text('Системне','Sistem'),prefs.theme)+option('light',text('Світле','Luminos'),prefs.theme)+option('dark',text('Темне','Întunecat'),prefs.theme)+'</select>'],
 [text('Розмір тексту','Mărime text'),'<select id="pref-font" aria-label="'+text('Розмір тексту','Mărime text')+'">'+[14,16,18,20,22,24,28,32,36,40].map(x=>option(String(x),x+' px',String(prefs.font))).join('')+'</select>']
 ].map(settingRow).join(''))+panel(text('Офлайн бібліотека','Bibliotecă offline'),[
 [text('Стан','Stare'),'<span id="offline-status" class="muted">'+esc(offlineStatus)+'</span>'+btn('offline-check',text('Перевірити','Verifică'))+btn('update',text('Оновити','Actualizează'))],
 [text('Версія','Versiune'),'<code>'+version+'</code>']
 ].map(settingRow).join(''))+panel(text('Встановити додаток','Instalează aplicația'),'<div class="details stack"><p>'+text('Користуйтеся сайтом у браузері або додайте його на головний екран для швидкого доступу.','Folosește site-ul în browser sau adaugă-l pe ecranul principal pentru acces rapid.')+'</p>'+install+'</div>')+panel(text('Дані на цьому пристрої','Date pe acest dispozitiv'),'<div class="details stack"><p class="muted">'+text('Налаштування зберігаються на цьому пристрої. Особиста бібліотека зареєстрованих користувачів синхронізується.','Setările sunt păstrate pe acest dispozitiv. Biblioteca personală a utilizatorilor se sincronizează.')+'</p><div class="toolbar">'+btn('clear-recent',text('Очистити історію пісень','Șterge istoricul cântărilor'))+btn('clear-searches',text('Очистити історію пошуку','Șterge istoricul căutărilor'))+'</div></div>');
}


function gate(full=true){
 const p=accounts.profile(),pending=p&&p.status==='pending',blocked=p&&['suspended','rejected'].includes(p.status);
 return '<section class="account-gate '+(full?'panel details stack':'')+'"><h2>'+text('Особистий пісенник','Cântări personale')+' 🔒</h2><p>'+text('Після реєстрації та схвалення ви зможете зберігати обране, створювати добірки, синхронізувати історію та переглядати кількість відкриттів пісень.','După înregistrare și aprobare, poți salva favorite, crea colecții, sincroniza istoricul și vedea numărul de accesări.')+'</p>'+(pending?'<p class="muted">'+text('Заявка очікує схвалення.','Cererea așteaptă aprobarea.')+'</p>':blocked?'<p class="muted">'+text('Доступ неактивний.','Acces inactiv.')+'</p>':'')+'<div class="toolbar">'+(p?'<a class="btn primary" href="'+nav('account')+'">'+text('Мій профіль','Contul meu')+'</a>':registrationFull?'<span class="notice">'+text('Реєстрацію закрито: досягнуто ліміту 49 облікових записів.','Înregistrarea este închisă: limita de 49 de conturi a fost atinsă.')+'</span>':btn('account-login',text('Зареєструватися','Înregistrează-te'),'','primary'))+''+(!p?(full&&route()!=='account'?'<a class="btn" href="'+nav('account')+'">'+text('Увійти','Intră')+'</a>':btn('account-login',text('Увійти','Intră'))):'')+'</div></section>';
}
function openGate(){location.href=nav('account')}
function openCountGate(){
 if(allowedPrivate())return;
 document.querySelector('#count-gate')?.remove();
 const p=accounts.profile(),dialog=document.createElement('dialog');
 dialog.id='count-gate';dialog.className='count-gate';dialog.setAttribute('aria-labelledby','count-gate-title');
 const message=p?.status==='pending'?text('Ваша заявка очікує схвалення. Після схвалення ви зможете бачити кількість відкриттів.','Cererea ta așteaptă aprobarea. După aprobare vei putea vedea numărul de accesări.'):p?text('Перегляд кількості відкриттів доступний лише після реєстрації та схвалення облікового запису.','Numărul de accesări este disponibil numai după înregistrare și aprobarea contului.'):text('Зареєструйтеся або увійдіть, щоб після схвалення облікового запису переглядати кількість відкриттів пісень.','Înregistrează-te sau autentifică-te pentru a vedea numărul de accesări după aprobarea contului.');
 dialog.innerHTML='<div class="stack"><h2 id="count-gate-title">'+eyeIcon+' '+text('Кількість переглядів','Număr de accesări')+'</h2><p>'+esc(message)+'</p><div class="count-gate-actions">'+(p?'<a class="btn primary" href="'+nav('account')+'">'+text('Мій профіль','Contul meu')+'</a>':btn('account-login',text('Зареєструватися','Înregistrează-te'),'type="button"','primary')+'<a class="btn" href="'+nav('account')+'">'+text('Увійти','Intră')+'</a>')+'<form method="dialog"><button type="submit" autofocus>'+text('Закрити','Închide')+'</button></form></div></div>';
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
 document.body.append(dialog);dialog.showModal();
}
const quickLoginSupported=()=>livePopularity&&passkeysSupported();
const passkeyLoginButton=()=>quickLoginSupported()?btn('passkey-login',text('Швидкий вхід','Autentificare rapidă'),accountBusy?'disabled':'','primary'):'';
function passkeyPanel(){
 const supported=quickLoginSupported(),info=passkeyInfo;
 const date=value=>new Intl.DateTimeFormat(prefs.ui==='ro'?'ro-RO':'uk-UA',{dateStyle:'medium'}).format(new Date(value*1000));
 const list=info?.passkeys?.map(k=>'<div class="song-row"><div class="songlink"><b>'+text('Ключ доступу','Cheie de acces')+'</b><small>'+text('Додано: ','Adăugată: ')+esc(date(k.createdAt))+(k.lastUsedAt?' · '+text('Останній вхід: ','Ultima autentificare: ')+esc(date(k.lastUsedAt)):'')+'</small></div>'+btn('passkey-remove',text('Видалити','Șterge'),'data-id="'+esc(k.id)+'" '+(info.canManage&&!accountBusy?'':'disabled'))+'</div>').join('')||empty(text('Немає ключів доступу','Nu există chei de acces'));
 const actions=info?(info.canManage?(supported?btn('passkey-add',text('Додати ключ доступу','Adaugă o cheie de acces'),accountBusy||info.passkeys.length>=10?'disabled':'','primary'):'') :btn('passkey-email',text('Підтвердити email для керування','Confirmă e-mailul pentru administrare'),accountBusy?'disabled':'','primary')):btn('passkey-refresh',text('Оновити','Actualizează'),passkeyLoading?'disabled':'');
 return panel(text('Швидкий вхід','Autentificare rapidă'),'<div class="details stack"><p>'+text('Використовуйте Face ID, відбиток пальця або PIN-код вашого пристрою. Електронна пошта залишається резервним способом входу.','Folosește Face ID, amprenta sau codul PIN al dispozitivului. E-mailul rămâne o metodă de rezervă.')+'</p>'+(!supported?'<p class="muted">'+text('Цей браузер не підтримує створення ключів доступу.','Acest browser nu permite crearea cheilor de acces.')+'</p>':'')+(passkeyLoadError?'<p class="muted">'+text('Не вдалося завантажити ключі доступу.','Nu s-au putut încărca cheile de acces.')+'</p>':'')+(info&&!info.canManage?'<p class="muted">'+text('Для додавання або видалення ключа підтвердіть електронну пошту.','Pentru adăugarea sau ștergerea unei chei, confirmă adresa de e-mail.')+'</p>':'')+(info?'<div class="panel">'+list+'</div>':'')+'<div class="toolbar">'+actions+'</div></div>');
}
async function loadPasskeys(){
 if(!livePopularity||!allowedPrivate()||route()!=='account'||passkeyLoading)return;
 passkeyLoading=true;passkeyLoadError=false;
 try{const r=await accounts.passkeys();if(!Array.isArray(r.passkeys))throw Error('Invalid passkey list');passkeyInfo=r}
 catch{passkeyInfo=null;passkeyLoadError=true}
 finally{passkeyLoading=false;if(route()==='account'&&allowedPrivate()&&!document.activeElement?.matches('input,select,textarea'))render()}
}
async function passkeyWork(action,id){
 if(accountBusy)return;
 accountBusy=true;accountNotice='';
 try{
  if(action==='login'){
   if(await accounts.passkeySignIn()){location.replace(nav('home'));return}
   throw Error('Sign-in failed');
  }
  passkeyInfo=await (action==='add'?accounts.passkeyRegister():accounts.passkeyRemove(id));
  accountNotice=action==='add'?text('Ключ доступу додано.','Cheia de acces a fost adăugată.'):text('Ключ доступу видалено.','Cheia de acces a fost ștearsă.');
 }catch(e){
  if(e.name==='NotAllowedError'||e.name==='AbortError')accountNotice=text('Дію скасовано або минув час очікування.','Operațiunea a fost anulată sau a expirat.');
  else if(e.status===403&&action!=='login'){await loadPasskeys();accountNotice=text('Підтвердьте електронну пошту ще раз.','Confirmă din nou e-mailul.')}
  else accountNotice=text('Не вдалося використати ключ доступу. Спробуйте ще раз або скористайтеся входом через email.','Nu s-a putut folosi cheia de acces. Încearcă din nou sau intră prin e-mail.');
 }finally{accountBusy=false;if(route()!=='projector')render()}
}
function accountHeading(heading){
 return '<div class="account-heading"><h1>'+esc(heading)+'</h1><a class="btn account-home" href="'+nav('home')+'">← '+text('На головну','Acasă')+'</a></div>';
}
function accountPage(){
 const p=accounts.profile(),notice=accountNotice?'<p class="notice" role="status">'+esc(accountNotice)+'</p>':'';
 if(!p)return accountHeading(text('Обліковий запис','Cont'))+notice+(quickLoginSupported()?panel(text('Швидкий вхід','Autentificare rapidă'),'<div class="details stack"><p>'+text('Увійдіть за допомогою збереженого ключа доступу: Face ID, відбиток пальця або PIN.','Intră cu cheia de acces salvată: Face ID, amprentă sau PIN.')+'</p>'+passkeyLoginButton()+'</div>'):'')+gate()+panel(text('Вхід за електронною поштою','Autentificare prin e-mail'),'<div class="details stack"><p>'+text('Отримайте одноразовий код на електронну пошту. Пароль не потрібен.','Primești un cod unic prin e-mail. Nu este necesară o parolă.')+'</p>'+btn('account-login',registrationFull?text('Увійти','Intră'):text('Зареєструватися або увійти','Înregistrează-te sau intră'),'','primary')+'</div>');
 const pending=p.status==='pending',incomplete=p.status==='incomplete',active=allowedPrivate();
 const fields='<label>'+text('Ім’я','Prenume')+'<input name="firstName" required maxlength="80" autocomplete="given-name" value="'+esc(p.firstName)+'"></label><label>'+text('Прізвище','Nume')+'<input name="lastName" required maxlength="80" autocomplete="family-name" value="'+esc(p.lastName)+'"></label><label>'+text('Телефон','Telefon')+'<input name="phone" required type="tel" maxlength="30" autocomplete="tel" value="'+esc(p.phone)+'"></label>';
 return accountHeading(w('account'))+notice+(active&&livePopularity?passkeyPanel():'')+'<section class="panel details stack"><h2>'+esc(p.email)+'</h2><p class="muted">'+(incomplete?text('Підтверджена електронна пошта — заповніть заявку','E-mail confirmat — completează cererea'):pending?text('Очікує схвалення адміністратором або модератором','Așteaptă aprobarea administratorului sau moderatorului'):active?text('Активний обліковий запис','Cont activ'):text('Доступ неактивний або потрібне повторне підключення','Acces inactiv sau reconectare necesară'))+'</p>'+((active||incomplete)?'<form id="account-form" class="details stack">'+fields+(incomplete?'<p>'+text('Ім’я, електронна пошта та телефон використовуються для перевірки заявки та керування обліковим записом. Адміністратор і модератор бачать ці дані. Особиста бібліотека та історія зберігаються для синхронізації. Телефон не перевіряється через SMS.','Numele, e-mailul și telefonul sunt folosite pentru aprobare și administrare. Administratorul și moderatorul le pot vedea. Biblioteca și istoricul sunt salvate pentru sincronizare. Telefonul nu este verificat prin SMS.')+'</p><label><input type="checkbox" name="consent" required> '+text('Погоджуюся на обробку цих даних для роботи LyricOS','Sunt de acord cu prelucrarea datelor pentru LyricOS')+'</label>':'')+'<button class="primary" type="submit">'+(incomplete?text('Надіслати заявку','Trimite cererea'):text('Зберегти','Salvează'))+'</button></form>':'')+'<div class="toolbar">'+btn('account-recheck',text('Перевірити статус','Verifică starea'))+btn('account-logout',text('Вийти','Ieșire'))+(!navigator.onLine?btn('account-clear-local',text('Вийти на цьому пристрої','Ieși pe acest dispozitiv')):'')+'</div></section>'+(active?panel(text('Особисті дані','Date personale'),'<div class="details stack"><p>'+text('Обране, добірки та історія синхронізуються між пристроями.','Favoritele, colecțiile și istoricul se sincronizează între dispozitive.')+' '+(accounts.pending()?text('Є незбережені зміни.','Există modificări nesincronizate.'):'')+'</p><div class="toolbar">'+btn('account-email',text('Змінити електронну пошту','Schimbă e-mailul'))+btn('account-export',text('Експортувати бібліотеку','Exportă biblioteca'))+(legacy?btn('account-import',text('Імпортувати попередні дані','Importă datele anterioare')):'')+'</div>'+(p.deletionRequested?'<p class="notice">'+text('Запит на видалення надіслано.','Cererea de ștergere a fost trimisă.')+'</p>':btn('account-delete-request',text('Запросити видалення облікового запису','Solicită ștergerea contului')))+'</div>'):'');
}
async function accountWork(fn){if(accountBusy)return;accountBusy=true;accountNotice='';try{await fn();accountNotice=text('Оновлено','Actualizat')}catch(e){accountNotice=e.message?.startsWith('Registration is full')?text('Досягнуто ліміту 49 облікових записів. Зверніться до адміністратора.','Limita de 49 de conturi a fost atinsă. Contactează administratorul.'):e.message}finally{accountBusy=false;render()}}
document.addEventListener('submit',e=>{if(e.target.id!=='account-form')return;e.preventDefault();const form=new FormData(e.target),p=accounts.profile();void accountWork(()=>accounts.update(p?.status==='incomplete'?'register':'profile',{firstName:form.get('firstName'),lastName:form.get('lastName'),phone:form.get('phone'),consent:form.get('consent')==='on'}))});

function about(){const c=church[prefs.ui];return '<h1>'+w('about')+'</h1><section class="hero"><h2>'+esc(c.full)+'</h2><p>'+esc(c.title)+'</p><p class="muted">Powered by LyricOS</p><p>'+text('Місцевий християнський пісенник. Доступ без реєстрації.','Cântări creștine pentru comunitatea locală. Acces fără cont.')+'</p>'+(church.adminUrl?.startsWith('https://')?'<a class="btn" href="'+esc(church.adminUrl)+'">'+text('Адміністрування','Administrare')+'</a>':'<div class="notice">'+text('Адміністрування: онлайн-вхід ще не підключено.','Administrare: autentificarea online nu este încă activată.')+'</div>')+'</section>'}
let operator={songId:params().get('song')||songs[0]?.id,collectionId:params().get('collection')||'',lang:params().get('lang')||prefs.lang,second:'',order:'',lines:4,size:58,align:'center',weight:'600',fg:'#ffffff',bg:'#000000',title:false,labels:false,copyright:true,index:0,blank:true,connected:false,session:uid(),seq:0,acked:0};
let channel,projectorWindow,slides=[],projectorTimer;
function projectorSlides(){let entries=operator.collectionId?prefs.collections.find(c=>c.id===operator.collectionId)?.entries||[]:[{songId:operator.songId,lang:operator.lang}];let result=[];for(const e of entries){const s=getSong(e.songId);if(!s)continue;const l=s.translations[e.lang]?e.lang:preferred(s),t=s.translations[l],second=s.translations[operator.second],lookup=id=>t.sections.find(x=>x.id===id);let order=(!operator.collectionId&&operator.order)?operator.order.split(',').map(x=>x.trim()).filter(x=>lookup(x)):e.order||t.defaultOrder;for(const id of order){let sec=lookup(id);if(!sec)continue;let other=second?.sections.find(x=>x.pairKey&&x.pairKey===sec.pairKey)||second?.sections.find(x=>x.type===sec.type&&x.number===sec.number);let max=Math.max(sec.lines.length,other?.lines.length||0);for(let i=0;i<max;i+=operator.lines){let lines=sec.lines.slice(i,i+operator.lines);if(second)lines=[...lines,...(other?other.lines.slice(i,i+operator.lines):['['+text('Немає перекладу','Fără traducere')+']'])];result.push({title:t.title,label:sectionLabel(sec,l),lines,footer:t.copyright||s.copyright||'',song:s.id})}}}return result}
function opSend(){if(!channel)return;let s=slides[operator.index]||null;channel.postMessage({type:'STATE',seq:++operator.seq,blank:operator.blank,slide:s,settings:{size:operator.size,align:operator.align,weight:operator.weight,fg:operator.fg,bg:operator.bg,title:operator.title,labels:operator.labels,copyright:operator.copyright}})}
function operatorUI(){slides=projectorSlides();operator.index=Math.max(0,Math.min(operator.index,slides.length-1));let s=getSong(operator.songId)||songs[0],current=slides[operator.index],next=slides[operator.index+1];return '<h1>'+w('presentation')+'</h1><div class="toolbar">'+btn('projector-open',text('Відкрити проектор','Deschide proiectorul'),'','primary')+'<span class="tag">'+(operator.connected?text('Підключено','Conectat'):text('Не підключено','Deconectat'))+'</span><span class="muted">'+(operator.blank?text('Порожній екран','Ecran gol'):text('В ефірі','Live'))+' · '+(operator.acked===operator.seq?text('Підтверджено','Confirmat'):text('Очікування','În așteptare'))+'</span></div><div class="operator"><div class="op-left"><section class="panel details stack"><label>'+w('collections')+'<select id="op-collection">'+option('',text('Одна пісня','O cântare'),operator.collectionId)+prefs.collections.map(c=>option(c.id,c.name,operator.collectionId)).join('')+'</select></label><input id="op-search" placeholder="'+text('Знайти пісню','Caută o cântare')+'"><select id="op-song">'+sort(songs,s=>title(s)).map(x=>option(x.id,title(x),operator.songId)).join('')+'</select><div class="toolbar"><label>'+text('Мова','Limbă')+' <select id="op-lang">'+avail(s||{translations:{uk:{}}}).map(l=>option(l,L[l],operator.lang)).join('')+'</select></label><label>'+text('Друга','A doua')+' <select id="op-second">'+option('',text('Немає','Niciuna'),operator.second)+Object.keys(L).filter(l=>l!==operator.lang).map(l=>option(l,L[l],operator.second)).join('')+'</select></label></div><label>'+text('Порядок секцій','Ordinea secțiunilor')+'<input id="op-order" value="'+esc(operator.order||s?.translations[operator.lang]?.defaultOrder?.join(', ')||'')+'" placeholder="uk-v1, uk-c, uk-v1"></label><small>'+text('Доступні ID','ID disponibile')+': '+esc(s?.translations[operator.lang]?.sections.map(x=>x.id).join(', ')||'')+'</small>'+btn('op-order-apply',text('Застосувати порядок','Aplică ordinea'))+'</section>'+panel(text('Слайди','Diapozitive'),'<div class="slides details">'+slides.map((x,i)=>btn('op-slide',esc((i+1)+'. '+x.label+' · '+x.lines[0]),'data-index="'+i+'"',i===operator.index?'live':'')).join('')+'</div>')+'</div><div class="op-right">'+panel(text('Поточний слайд','Diapozitiv curent'),'<div class="preview">'+esc(operator.blank?'':current?.lines.join('\n')||'')+'</div>')+panel(text('Наступний слайд','Diapozitiv următor'),'<div class="preview">'+esc(next?.lines.join('\n')||'—')+'</div>')+'<div class="toolbar">'+btn('op-prev','←')+btn('op-next','→')+btn('op-blank',operator.blank?text('Показати','Arată'):text('Чорний екран','Ecran negru'),'','primary')+'</div><section class="panel details stack"><div class="toolbar"><label>'+text('Рядків/слайд','Rânduri/slide')+' <input id="op-lines" type="number" min="1" max="12" value="'+operator.lines+'" style="width:65px"></label><label>px <input id="op-size" type="number" min="20" max="120" value="'+operator.size+'" style="width:75px"></label><select id="op-align">'+option('center',text('По центру','Centru'),operator.align)+option('left',text('Ліворуч','Stânga'),operator.align)+'</select><select id="op-weight">'+option('400',text('Звичайний','Normal'),operator.weight)+option('600',text('Напівжирний','Semialdin'),operator.weight)+option('700',text('Жирний','Aldin'),operator.weight)+'</select></div><div class="toolbar"><label>'+text('Текст','Text')+' <input type="color" id="op-fg" value="'+operator.fg+'"></label><label>'+text('Тло','Fundal')+' <input type="color" id="op-bg" value="'+operator.bg+'"></label></div>'+['title','labels','copyright'].map((k,i)=>'<label><input id="op-'+k+'" type="checkbox" '+(operator[k]?'checked':'')+'>'+[text('Назва','Titlu'),text('Позначення секцій','Etichete secțiuni'),text('Авторські права','Drepturi')][i]+'</label>').join('')+'<small>← / → · B = '+text('чорний екран','ecran negru')+' · F = fullscreen</small></section></div></div>'}
function projector(){document.body.style.background='#000';root.innerHTML='<div class="projector"><div class="projector-content"><p class="projector-ready"> </p></div></div>';const session=params().get('session');if(!session)return;let ch=new BroadcastChannel('lyricos-projector-'+session),last=0;let stage=document.querySelector('.projector'),content=stage.firstElementChild;let state;
function fit(){if(!state)return;const f=state.settings||{},slide=state.slide;stage.style.background=f.bg||'#000';stage.style.color=f.fg||'#fff';stage.style.textAlign=f.align||'center';stage.style.fontWeight=f.weight||'600';stage.style.fontSize=(f.size||58)+'px';content.innerHTML=state.blank||!slide?'':(f.title?'<div class="p-title">'+esc(slide.title)+'</div>':'')+(f.labels?'<div class="p-title">'+esc(slide.label)+'</div>':'')+'<div class="p-lines">'+slide.lines.map(esc).join('\n')+'</div>'+(f.copyright&&slide.footer?'<div class="p-foot">'+esc(slide.footer)+'</div>':'');let size=f.size||58;while(content.scrollHeight>stage.clientHeight-2*parseFloat(getComputedStyle(stage).paddingTop)&&size>12){size-=2;stage.style.fontSize=size+'px'}}
ch.onmessage=e=>{const d=e.data;if(d.type==='STATE'&&d.seq>=last){last=d.seq;state=d;fit();ch.postMessage({type:'ACK',seq:last})}};ch.postMessage({type:'HELLO'});setInterval(()=>ch.postMessage({type:'HEARTBEAT'}),2000);window.addEventListener('resize',fit);window.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f')document.documentElement.requestFullscreen?.().catch(()=>{})});stage.addEventListener('dblclick',()=>document.documentElement.requestFullscreen?.().catch(()=>{}));window.addEventListener('beforeunload',()=>ch.postMessage({type:'CLOSE'}))}
function render(){const p=route(),k=p.split('/')[0]||'home';if(k==='projector'){projector();return}let content;if(k==='songs'&&p.split('/')[1]){const s=getSong(p.split('/')[1]);content=s?reader(s):empty(text('Пісня не знайдена','Cântare indisponibilă'));document.body.classList.toggle('reader-full',!!reading.full)}else{document.body.classList.remove('reader-full');content=k==='account'?accountPage():['favourites','collections'].includes(k)&&!allowedPrivate()?'<h1>'+w(k)+'</h1>'+gate():k==='home'?home():k==='popularity'?rankingPage():k==='songs'?list():['categories','authors','themes','scripture'].includes(k)?directory(k):k==='favourites'?'<h1>'+w(k)+'</h1><div class="panel">'+(songs.filter(s=>prefs.favs.includes(s.id)).map(s=>row(s)).join('')||empty(text('Поки немає обраних пісень','Nicio cântare favorită')))+'</div>':k==='collections'?collectionPage():k==='settings'?settings():k==='about'?about():k==='presentation'?operatorUI():empty(text('Сторінку не знайдено','Pagina nu a fost găsită'))}shell(content,k)}
const sNow=()=>getSong(reading.id),cNow=()=>prefs.collections.find(c=>c.id===selectedCollection),rerender=()=>{save();render()};
function langChange(l){reading.lang=l;reading.second=reading.second===l?'':reading.second;reading.shift=prefs.keys[reading.id]||0;{const p=params();p.set('lang',l);history.replaceState({},'',location.pathname+'?'+p.toString())}rerender()}
function rememberQuery(q){const clean=String(q||'').trim().slice(0,200);if(clean){prefs.recentSearches=recentItems(prefs.recentSearches,clean,8);save()}}
function changeQuery(q){query=q;const result=document.querySelector('#results');if(result)result.innerHTML=songResults();const historyPanel=document.querySelector('#recent-searches');if(historyPanel)historyPanel.innerHTML=searchHistory()}
function searchDestination(q){return A('songs/?view=search'+(q.trim()?'&q='+encodeURIComponent(q.trim()):''))}
function submitSearch(q){rememberQuery(q);location.href=searchDestination(q)}
function updateFilterParam(name,value){const p=params();if(value)p.set(name,value);else p.delete(name);history.replaceState({},'',location.pathname+(p.size?'?'+p.toString():''))}
function rememberReading(){
 const id=route().split('/')[1];if(!route().startsWith('songs/')||!getSong(id))return;
 const record=()=>{if(document.visibilityState==='hidden'||!allowedPrivate())return;document.removeEventListener?.('visibilitychange',record);prefs.recentSongs=recentItems(prefs.recentSongs,id,20);save()};
 if(document.visibilityState==='hidden')document.addEventListener('visibilitychange',record);else record();
}

function addEntry(c,s){c.entries.push({id:uid(),songId:s.id,lang:preferred(s),shift:prefs.keys[s.id]||0});save()}
async function copyText(t){try{await navigator.clipboard.writeText(t);toast(text('Скопійовано','Copiat'))}catch{prompt(text('Скопіюйте текст','Copiază textul'),t)}}
function refreshOp(){slides=projectorSlides();operator.index=Math.max(0,Math.min(operator.index,slides.length-1));opSend();render()}
function setOfflineStatus(info){
 offlineStatus=info?.ready?text('Повна бібліотека готова','Biblioteca completă este gata')+' · '+info.version:!navigator.onLine?text('Офлайн','Offline'):navigator.serviceWorker?.controller?text('Перевірка…','Se verifică…'):text('Завантаження бібліотеки…','Se descarcă biblioteca…');
 const el=document.querySelector('#offline-status');if(el)el.textContent=offlineStatus;
}
async function checkOffline(){setOfflineStatus(await readWorkerStatus(navigator.serviceWorker?.controller))}
document.addEventListener('click',async e=>{
 const songLink=e.target.closest('a.songlink');
 if(songLink&&route()==='songs'&&query.trim())rememberQuery(query);
 let b=e.target.closest('[data-action]');if(!b)return;let a=b.dataset.action,id=b.dataset.id,s=sNow(),c=cNow();
if(['fav','collection-create','collection-delete','rename-collection','collection-add','add-entry','entry-delete','entry-move','launch-collection'].includes(a)&&!allowedPrivate()){openGate();return}
switch(a){
case 'view-count':openCountGate();break;
case 'account-login':case 'account-email':case 'passkey-email':try{location.href=await accounts.begin(a==='account-email'?'email':a==='passkey-email'?'passkey-enroll':'login')}catch(e){toast(e.message)}break;
case 'passkey-login':await passkeyWork('login');break;
case 'passkey-refresh':await loadPasskeys();break;
case 'passkey-add':if(allowedPrivate())await passkeyWork('add');break;
case 'passkey-remove':if(allowedPrivate()&&confirm(text('Видалити ключ доступу? Сеанси цього ключа завершаться.','Ștergi cheia de acces? Sesiunile acestei chei se vor încheia.')))await passkeyWork('remove',id);break;
case 'account-recheck':await accountWork(()=>accounts.refresh());break;
case 'account-logout':await accountWork(async()=>{await accounts.logout();location.href=A()});break;
case 'account-clear-local':if(confirm(text('Видалити локальні дані? Незбережені зміни буде втрачено.','Ștergi datele locale? Modificările nesincronizate se vor pierde.'))){accounts.clearLocal();location.href=A()}break;
case 'account-export':{if(!allowedPrivate())break;const blob=new Blob([JSON.stringify(privateState(),null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='lyricos-personal-library.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),500);break}
case 'account-delete-request':if(allowedPrivate()&&confirm(text('Надіслати запит на видалення облікового запису?','Trimiți cerere de ștergere a contului?')))await accountWork(()=>accounts.update('delete-request',{}));break;
case 'account-import':if(allowedPrivate()&&legacy&&confirm(text('Імпортувати дані, збережені раніше на цьому пристрої?','Importezi datele salvate anterior pe acest dispozitiv?'))){prefs.favs=[...new Set([...prefs.favs,...legacy.favs])];for(const c of legacy.collections)if(!prefs.collections.some(x=>x.id===c.id))prefs.collections.push(c);save();legacy=null;localStorage.removeItem(legacyKey);render()}break;

case 'theme':prefs.theme=prefs.theme==='dark'?'light':'dark';rerender();break;
case 'more':showMore=!showMore;render();break;
case 'home-search':e.preventDefault();submitSearch(document.querySelector('#home-search').value);break;
case 'clear-recent':if(!allowedPrivate()){openGate();break}prefs.recentSongs=[];rerender();break;
case 'clear-searches':prefs.recentSearches=[];rerender();break;
case 'recent-query':query=b.dataset.query||'';{const field=document.querySelector('#list-search');if(field){field.value=query;field.focus();const global=document.querySelector('#global-search');if(global)global.value=query;changeQuery(query);updateFilterParam('q',query)}}break;
case 'reader-tools':reading.tools=!reading.tools;render();break;
case 'install-app':if(installPrompt){const prompt=installPrompt;installPrompt=null;try{await prompt.prompt();await prompt.userChoice}catch{}render()}break;
case 'fav':prefs.favs=prefs.favs.includes(id)?prefs.favs.filter(x=>x!==id):[...prefs.favs,id];rerender();break;
case 'song-lang':langChange(b.dataset.lang);break;
case 'font':prefs.font=Math.max(14,Math.min(40,prefs.font+Number(b.dataset.delta)));rerender();break;
case 'align':prefs.align=prefs.align==='left'?'center':'left';rerender();break;
case 'full':reading.full=!reading.full;render();break;
case 'scroll':clearInterval(scrollTimer);reading.scroll=reading.scroll?0:1;if(reading.scroll)scrollTimer=setInterval(()=>{if(window.scrollY+innerHeight>=document.documentElement.scrollHeight-2){clearInterval(scrollTimer);reading.scroll=0;render()}else window.scrollBy(0,reading.speed||2)},45);render();break;
case 'wake':try{if(wake){await wake.release();wake=null;toast(text('Вимкнено','Dezactivat'))}else{wake=await navigator.wakeLock.request('screen');wake.addEventListener('release',()=>wake=null);toast(text('Екран активний','Ecran activ'))}}catch{toast(text('Не підтримується','Indisponibil'))}break;
case 'copy':if(s)copyText(s.translations[reading.lang].sections.map(sec=>sectionLabel(sec,reading.lang)+'\n'+sec.lines.join('\n')).join('\n\n'));break;
case 'share':{const url=new URL(songUrl(s,reading.lang),location.href).href;if(navigator.share){try{await navigator.share({title:title(s,reading.lang),url})}catch{}}else copyText(url);break}
case 'print':print();break;
case 'chords':reading.chords=!reading.chords;render();break;
case 'transpose':reading.shift=(reading.shift+Number(b.dataset.delta)+12)%12;{const entry=prefs.collections.find(c=>c.id===params().get('collection'))?.entries.find(e=>e.id===params().get('entry'));if(entry)entry.shift=reading.shift;else prefs.keys[s.id]=reading.shift}rerender();break;
case 'reset-key':reading.shift=0;{const entry=prefs.collections.find(c=>c.id===params().get('collection'))?.entries.find(e=>e.id===params().get('entry'));if(entry)entry.shift=0;else prefs.keys[s.id]=0}rerender();break;
case 'diagram':reading.diagram=b.dataset.chord||'';render();break;
case 'diagram-close':reading.diagram='';render();break;
case 'beat':if(beatTimer){clearInterval(beatTimer);beatTimer=null;document.querySelector('#beat')?.classList.remove('on')}else{let el=()=>document.querySelector('#beat');let count=0;beatTimer=setInterval(()=>{let p=el();if(p){p.classList.add('on');p.style.opacity=count++%4===0?'1':'.55';setTimeout(()=>el()?.classList.remove('on'),90)}},60000/reading.bpm)}break;
case 'collection-create':{let name=document.querySelector('#collection-name').value.trim().slice(0,150);if(!name)return;let x={id:uid(),name,entries:[]};prefs.collections.push(x);save();location.href=A('collections/?collection='+x.id);break}
case 'collection-delete':if(confirm(text('Видалити добірку?','Ștergi colecția?'))){prefs.collections=prefs.collections.filter(x=>x.id!==id);save();location.href=nav('collections')}break;
case 'rename-collection':{let n=prompt(text('Назва','Nume'),c.name);if(n?.trim()){c.name=n.trim().slice(0,150);rerender()}break}
case 'collection-add':{let names=prefs.collections.map((x,i)=>(i+1)+'. '+x.name).join('\n');let n=prompt(text('Номер добірки або нова назва','Număr colecție sau nume nou')+'\n'+names);if(!n?.trim())break;let x=prefs.collections[Number(n)-1];if(!x){x={id:uid(),name:n.trim().slice(0,150),entries:[]};prefs.collections.push(x)}addEntry(x,s);toast(text('Додано','Adăugată'));break}
case 'add-entry':{let x=getSong(document.querySelector('#add-song')?.value);if(c&&x){addEntry(c,x);rerender()}break}
case 'entry-delete':c.entries.splice(Number(b.dataset.index),1);rerender();break;
case 'entry-move':{let i=Number(b.dataset.index),j=i+Number(b.dataset.delta);if(j>=0&&j<c.entries.length){[c.entries[i],c.entries[j]]=[c.entries[j],c.entries[i]];rerender()}break}
case 'launch-collection':location.href=A('presentation/?collection='+c.id);break;
case 'projection':location.href=A('presentation/?song='+s.id+'&lang='+reading.lang);break;
case 'offline-check':checkOffline();break;
case 'update':{
 const result=await offlineUpdater?.checkNow();
 toast(result==='updating'?text('Бібліотека оновлюється…','Biblioteca se actualizează…'):result==='current'?text('Оновлення перевірено','Actualizare verificată'):text('Не вдалося перевірити оновлення','Actualizarea nu a putut fi verificată'));
 break;
}
case 'projector-open':if(!channel){channel=new BroadcastChannel('lyricos-projector-'+operator.session);channel.onmessage=e=>{let d=e.data;if(d.type==='HELLO'){operator.connected=true;opSend();render()}else if(d.type==='ACK'){operator.acked=d.seq;operator.connected=true;render()}else if(d.type==='HEARTBEAT'){operator.connected=true}else if(d.type==='CLOSE'){operator.connected=false;render()}}}projectorWindow=window.open(A('projector/?session='+operator.session),'lyricos-projector','popup,width=1000,height=600');if(!projectorWindow)toast(text('Дозвольте спливаючі вікна','Permite ferestrele pop-up'));else{clearInterval(projectorTimer);projectorTimer=setInterval(()=>{if(projectorWindow.closed){operator.connected=false;clearInterval(projectorTimer);render()}},1500)}break;
case 'op-slide':operator.index=Number(b.dataset.index);operator.blank=false;refreshOp();break;
case 'op-prev':operator.index--;refreshOp();break;
case 'op-next':operator.index++;refreshOp();break;
case 'op-blank':operator.blank=!operator.blank;refreshOp();break;
case 'op-order-apply':operator.order=document.querySelector('#op-order').value;operator.index=0;refreshOp();break;
}
});
document.addEventListener('submit',e=>{if(e.target.id==='home-search-form'){e.preventDefault();submitSearch(document.querySelector('#home-search').value)}else if(e.target.id==='list-search-form'){e.preventDefault();rememberQuery(query);updateFilterParam('q',query);changeQuery(query)}});
document.addEventListener('input',e=>{const el=e.target;if(el.id==='list-search'){changeQuery(el.value);const global=document.querySelector('#global-search');if(global)global.value=query;updateFilterParam('q',query)}if(el.id==='global-search'&&route()==='songs'){changeQuery(el.value);document.querySelector('#list-search').value=query;updateFilterParam('q',query)}if(el.id==='collection-search'&&allowedPrivate())changeCollectionSearch(el.value);if(el.id==='op-search'){let sel=document.querySelector('#op-song');sel.innerHTML=searchSongs(songs,el.value,categories,tags).map(r=>option(r.song.id,title(r.song),operator.songId)).join('')}});
document.addEventListener('change',e=>{let x=e.target,v=x.value,id=x.id;if(id==='ranking-year'){if(validRankingYear(Number(v)))location.href=rankingUrl(Number(v));return}if(id==='ui-lang'||id==='ui-setting')prefs.ui=v;else if(id==='pref-lang')prefs.lang=v;else if(id==='appearance')prefs.theme=v;else if(id==='interface-mode'){mobileEntryMode=false;clearMobileEntry(viewSession);if(params().get('interface')==='mobile'){const p=params();p.delete('interface');history.replaceState({},'',location.pathname+(p.size?'?'+p.toString():'')+(location.hash||''))}prefs.interfaceMode=v;showMore=false}else if(id==='visual-style')prefs.visualStyle=v;else if(id==='pref-font')prefs.font=Number(v);else if(id==='language-filter'){filter=v;updateFilterParam('langfilter',filter)}else if(id==='category-filter'){categoryFilter=v;updateFilterParam('category',categoryFilter)}else if(id==='second')reading.second=v;else if(id==='layout')prefs.layout=v;else if(id==='scroll-speed')reading.speed=Number(v);else if(id==='capo')reading.capo=Number(v);else if(id==='notation')prefs.notation=v;else if(id==='accidental')prefs.flat=v==='flat';else if(id==='bpm')reading.bpm=Math.max(30,Math.min(250,Number(v)||76));else if(x.dataset.entryLang){let entry=cNow().entries.find(y=>y.id===x.dataset.entryLang);entry.lang=v;delete entry.order}else if(x.dataset.entryKey){cNow().entries.find(y=>y.id===x.dataset.entryKey).shift=Number(v)}else if(x.dataset.entryOrder){let entry=cNow().entries.find(y=>y.id===x.dataset.entryOrder),t=getSong(entry.songId)?.translations[entry.lang],order=v.split(',').map(x=>x.trim()).filter(Boolean);if(order.length&&order.every(id=>t.sections.some(s=>s.id===id)))entry.order=order;else toast(text('Невідомий ID секції','ID de secțiune necunoscut'))}else if(id.startsWith('op-')){let k=id.slice(3);if(k==='song'){operator.songId=v;operator.collectionId='';operator.lang=preferred(getSong(v));operator.order='';operator.index=0}else if(k==='collection'){operator.collectionId=v;operator.index=0}else if(k==='lang'){operator.lang=v;operator.order='';operator.index=0}else if(k==='lines'||k==='size'){operator[k]=Math.max(k==='lines'?1:20,Math.min(k==='lines'?12:120,Number(v)||4))}else if(['title','labels','copyright'].includes(k))operator[k]=x.checked;else if(['second','weight','align','fg','bg'].includes(k))operator[k]=v;else return;refreshOp();return}else return;rerender()});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&reading.full){reading.full=false;render()}if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();document.querySelector('#global-search')?.focus()}if(e.key==='Enter'&&e.target.id==='global-search'){e.preventDefault();submitSearch(e.target.value)}if(e.key==='Escape'&&showMore){showMore=false;render()}if(route()==='presentation'&&!['INPUT','SELECT','TEXTAREA'].includes(e.target.tagName)){if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();operator.index+=e.key==='ArrowRight'?1:-1;refreshOp()}else if(e.key.toLowerCase()==='b'){operator.blank=!operator.blank;refreshOp()}}});
if('serviceWorker' in navigator&&route()!=='projector'){
 const opened=Date.now();
 let interacted=false,session;
 try{session=sessionStorage}catch{}
 for(const event of ['pointerdown','keydown','input','touchstart'])document.addEventListener(event,()=>{interacted=true},{once:true,capture:true});
 const safeRoutes=new Set(['','home','songs','popularity','categories','authors','themes','scripture','favourites','settings','about']);
 offlineUpdater=startOfflineUpdates({
  serviceWorker:navigator.serviceWorker,scriptURL:A('sw.js'),pageVersion:version,storage:session,
  canAutoReload:()=>!interacted&&Date.now()-opened<60000&&document.visibilityState!=='hidden'&&safeRoutes.has(route()),
  reload:()=>location.reload(),report:setOfflineStatus,
  unavailable:()=>{offlineStatus=text('Офлайн недоступний','Offline indisponibil');const el=document.querySelector('#offline-status');if(el)el.textContent=offlineStatus}
 });
}
if(typeof window!=='undefined'){
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;if(route()==='settings')render()});
 window.addEventListener('appinstalled',()=>{installPrompt=null;if(route()==='settings')render()});
 deviceQuery?.addEventListener?.('change',()=>{if(interfacePreference()==='auto'){
  showMore=false;
  if(!route()||route()==='home'){
   const field=document.activeElement,searchID=['home-search','global-search'].includes(field?.id)?field.id:null,values=['home-search','global-search'].map(id=>[id,document.querySelector('#'+id)?.value]);
   render();
   for(const [id,value] of values){const next=document.querySelector('#'+id);if(next&&value!==undefined)next.value=value}
   if(searchID)document.querySelector('#'+searchID)?.focus();
  }else{document.body.dataset.interface=interfaceMode();document.querySelector('#mobile-more')?.remove();document.querySelector('.menu-shade')?.remove();document.querySelector('[data-action="more"]')?.setAttribute('aria-expanded','false')}
 }});
 window.addEventListener('pageshow',e=>{if(!e.persisted)return;mobileEntryMode=mobileEntry(location.search,viewSession);try{const latest=JSON.parse(localStorage.getItem(STORE)||'{}');prefs={...prefs,...latest};applyPrivate();void accounts.refresh().catch(()=>{})}catch{}if(route()!=='projector'&&route()!=='presentation'){render();if(isRankingPage())refreshPopularity()}});
}
let redirectingHome=false;
if(route()==='account'&&location.hash?.startsWith('#code=')){
 const fragment=location.hash;history.replaceState({},'',location.pathname+location.search);
 try{const mode=await accounts.finish(fragment);if(mode==='login'&&allowedPrivate()){redirectingHome=true;location.replace(nav('home'))}}catch(e){redirectingHome=false;accountNotice=e.message?.startsWith('Registration is full')?text('Досягнуто ліміту 49 облікових записів. Зверніться до адміністратора.','Limita de 49 de conturi a fost atinsă. Contactează administratorul.'):e.message}
}
accountBooted=!redirectingHome;
if(livePopularity&&['account','favourites','collections'].includes(route())&&!accounts.profile())void accounts.availability().then(r=>{registrationFull=!!r.registrationFull;if(registrationFull)render()}).catch(()=>{});
void accounts.refresh().then(()=>{if(!redirectingHome&&route()==='account')void loadPasskeys();if(route().startsWith('songs/'))rememberReading();if(isRankingPage())refreshPopularity()}).catch(()=>{});
if(typeof window!=='undefined')window.addEventListener('online',()=>{void accounts.refresh().then(refreshPopularity).catch(()=>{})});
if(typeof window!=='undefined'){window.addEventListener('focus',()=>{void accounts.refresh().catch(()=>{});if(!allowedPrivate()){applyPrivate();render()}});setInterval(()=>{if(document.visibilityState!=='hidden'&&accounts.profile())void accounts.refresh().then(()=>{if(isRankingPage())refreshPopularity()}).catch(()=>{})},120000)}
if(typeof window!=='undefined')window.addEventListener('storage',e=>{if(e.key==='lyricos-account-v1'){let a,b;try{a=JSON.parse(e.oldValue||'null');b=JSON.parse(e.newValue||'null')}catch{}if(a?.token!==b?.token||a?.profile?.status!==b?.profile?.status)location.reload()}});
if(route()==='songs'&&query.trim())rememberQuery(query);
if(route().startsWith('songs/'))rememberReading();
if(!redirectingHome)render();
function refreshPopularity(){
 if(!isRankingPage())return;
 const nextYear=selectedRankingYear(),current=rankingYear();
 if(nextYear!==rankYear||current!==displayCalendarYear){
  displayCalendarYear=current;rankYear=nextYear;popularRanking=popularity.cached(rankYear);popularityState=livePopularity?'loading':'unavailable';render();
 }
 if(!livePopularity)return;
 const request=++rankingRequest,year=rankYear,token=accounts.token();
 return popularity.load(token,year).then(result=>{
  if(request!==rankingRequest||year!==rankYear)return;
  popularRanking=result.ranking;
  if(token&&accounts.token()===token)accounts.setCounts(year,result.counts);
  popularityState='fresh';
 },()=>{if(request===rankingRequest&&year===rankYear)popularityState='unavailable'}).finally(()=>{
  if(request!==rankingRequest||year!==rankYear)return;
  const homeSection=document.querySelector('#home-popular'),archiveSection=document.querySelector('#annual-popular');
  if(homeSection)homeSection.innerHTML=popularRows();
  if(archiveSection)archiveSection.innerHTML=popularRows(Infinity);
 });
}
// A page kept open across midnight must switch to the new Kyiv calendar year,
// even for guests. A historical year selected explicitly stays selected.
if(typeof window!=='undefined'){
 const checkYear=()=>{if(isRankingPage()&&displayCalendarYear!==rankingYear())void refreshPopularity()};
 setInterval(checkYear,15000);window.addEventListener('focus',checkYear);document.addEventListener('visibilitychange',()=>{if(document.visibilityState!=='hidden')checkYear()});
}
// Only the real public site reports opening events. Rerenders and language changes do not count.
if(livePopularity){
 const page=route();
 if(isRankingPage())refreshPopularity();
 else if(page.startsWith('songs/')){
  const opened=getSong(page.split('/')[1]);
  if(opened){
   const countWhenVisible=()=>{if(document.visibilityState==='hidden')return;document.removeEventListener?.('visibilitychange',countWhenVisible);void popularity.record(opened.id)};
   if(document.visibilityState==='hidden')document.addEventListener('visibilitychange',countWhenVisible);else countWhenVisible();
  }
 }
}

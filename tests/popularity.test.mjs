import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPopularity,rankedSongs,cleanCounts,POPULARITY_API,POPULARITY_ORIGIN,rankingYear} from '../src/popularity.mjs';
import {createPopularityWorker} from '../popularity/counter.mjs';
const songs=[{id:'alpha',dateAdded:'2025-01-02'},{id:'beta',dateAdded:'2026-02-10'},{id:'gamma',dateAdded:'2025-05-01'}];
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}};
test('global ranking uses actual opens, stable ID tie-break, no unpublished songs',()=>{
 const counts=[{id:'alpha',opens:8},{id:'beta',opens:2},{id:'gamma',opens:8},{id:'missing',opens:500},{id:'beta',opens:999},{id:'gamma',opens:'200'}];
 assert.deepEqual(cleanCounts(counts,songs),[{id:'alpha',opens:8},{id:'beta',opens:2},{id:'gamma',opens:8}]);
 assert.deepEqual(rankedSongs(songs,counts).map(s=>s.id),['alpha','gamma','beta']);
 assert.deepEqual(rankedSongs(songs,[]).map(s=>s.id),[]);
});
test('clients share fetched ranking, cache offline copy, count one real opening per song per five minutes',async()=>{
 let time=Date.parse('2026-12-27T12:00:00Z'),calls=[],offline=false;const db=storage(),fetcher=async(url,options)=>{calls.push([url,options]);if(offline)throw Error('Offline');return new Response(JSON.stringify(url.includes('/popular?year=')?{year:2026,ranking:['alpha']}:{ok:true}))};
 const make=()=>createPopularity(songs,{storage:db,fetcher,now:()=>time});
 const c=make();assert.deepEqual(await c.load(),{year:2026,ranking:['alpha'],counts:null});assert.deepEqual(make().cached(),['alpha']);
 assert.equal(await c.record('alpha'),true);assert.equal(await make().record('alpha'),false);
 assert.equal(await c.record('beta'),true);assert.equal(await c.record('unknown'),false);
 time+=5*60*1000;assert.equal(await make().record('alpha'),true);
 assert.equal(calls.filter(([url])=>url===POPULARITY_API+'/v1/open').length,3);
 assert(calls.every(([,opts])=>opts.credentials==='omit'&&opts.referrerPolicy==='no-referrer'));
 offline=true;await assert.rejects(c.load());assert.deepEqual(c.cached(),['alpha']);
 assert.equal(await c.record('gamma'),false);offline=false;assert.equal(await c.record('gamma'),true);
});
test('public Worker accepts only published song IDs, increments atomically, rejects wrong origin, limits requests, exposes only aggregate counts',async()=>{
 const db=new DatabaseSync(':memory:');
 const COUNTS={prepare(sql){const stmt=db.prepare(sql);let args=[];const api={bind(...params){args=params;return api},async run(){return stmt.run(...args)},async all(){return {results:stmt.all(...args)}}};return api}};
 let limited=false;const env={COUNTS,REQUEST_LIMIT:{limit:async()=>({success:!limited})}};
 const w=createPopularityWorker(songs.map(s=>s.id),{now:()=>Date.parse('2026-12-27T12:00:00Z')});
 const req=(path,options={})=>w.fetch(new Request('https://popularity.example.test'+path,options),env);
 const open=(id,origin=POPULARITY_ORIGIN)=>req('/v1/open',{method:'POST',headers:{'Content-Type':'text/plain','Origin':origin,'CF-Connecting-IP':'192.0.2.10'},body:id});
 assert.equal((await req('/health')).status,200);
 assert.equal((await req('/api/users')).status,404);
 assert.equal((await open('alpha','https://evil.example')).status,403);
 assert.equal((await req('/v1/open',{method:'POST',body:'alpha'})).status,403);
 assert.equal((await open('unknown')).status,400);
 assert.equal((await open('x'.repeat(129))).status,400);
 const results=await Promise.all(Array.from({length:12},()=>open('alpha')));assert(results.every(r=>r.status===200));
 assert.equal((await open('beta')).status,200);
 const r=await req('/v1/popular',{headers:{Origin:POPULARITY_ORIGIN}});assert.equal(r.headers.get('Access-Control-Allow-Origin'),POPULARITY_ORIGIN);
 assert.deepEqual(await r.json(),{year:2026,ranking:['alpha','beta']});
 assert.deepEqual(db.prepare('PRAGMA table_info(song_opens)').all().map(x=>x.name),['song_id','opens']);
 limited=true;assert.equal((await open('beta')).status,429);
});

test('homepage ranking defaults to ten songs ordered by opening counts',()=>{
 const library=Array.from({length:12},(_,i)=>({id:'song-'+i,dateAdded:'2026-12-01'}));
 const counts=library.map((s,i)=>({id:s.id,opens:i+1}));
 assert.deepEqual(rankedSongs(library,counts).map(s=>s.id),library.slice(2).reverse().map(s=>s.id));
});

test('Kyiv midnight switches years automatically, preserves the legacy 2026 totals and immutable past counts',async()=>{
 let now=Date.parse('2026-12-31T21:59:59Z');
 assert.equal(rankingYear(now),2026);assert.equal(rankingYear(now+1000),2027);
 const db=new DatabaseSync(':memory:');
 db.exec("CREATE TABLE song_opens(song_id TEXT PRIMARY KEY,opens INTEGER); INSERT INTO song_opens VALUES('alpha',8),('beta',3),('unpublished',99)");
 const COUNTS={prepare(sql){const stmt=db.prepare(sql);let args=[];const api={bind(...params){args=params;return api},async run(){return stmt.run(...args)},async all(){return {results:stmt.all(...args)}}};return api}};
 const env={COUNTS,REQUEST_LIMIT:{limit:async()=>({success:true})}};
 const make=()=>createPopularityWorker(songs.map(s=>s.id),{now:()=>now});
 let worker=make();
 const req=(path,opts={})=>worker.fetch(new Request('https://example.test'+path,opts),env);
 const open=id=>req('/v1/open',{method:'POST',headers:{Origin:POPULARITY_ORIGIN,'Content-Type':'text/plain'},body:id});
 assert.deepEqual(await req('/v1/popular').then(r=>r.json()),{year:2026,ranking:['alpha','beta']});
 assert.equal((await open('beta')).status,200);
 assert.deepEqual(db.prepare('SELECT opens FROM song_opens WHERE song_id=?').get('beta').opens,3);
 now+=1000;assert.deepEqual(await req('/v1/popular').then(r=>r.json()),{year:2027,ranking:[]});
 assert.equal((await open('gamma')).status,200);assert.equal((await open('gamma')).status,200);
 assert.deepEqual(await req('/v1/popular').then(r=>r.json()),{year:2027,ranking:['gamma']});
 assert.deepEqual(await req('/v1/popular?year=2026').then(r=>r.json()),{year:2026,ranking:['alpha','beta']});
 worker=make(); // Cold initialization is idempotent; no duplicate baseline or lost counts.
 assert.deepEqual(await req('/v1/popular?year=2026').then(r=>r.json()),{year:2026,ranking:['alpha','beta']});
 assert.deepEqual(db.prepare('SELECT year,song_id,opens FROM annual_song_opens ORDER BY year,song_id').all().map(r=>({...r})),[{year:2026,song_id:'beta',opens:1},{year:2027,song_id:'gamma',opens:2}]);
 for(const q of ['2025','2028','2027.0','abc','','2027&year=2026'])assert.equal((await req('/v1/popular?year='+q)).status,400,q);
 now=Date.parse('2027-12-31T22:00:00Z');
 assert.deepEqual(await req('/v1/popular').then(r=>r.json()),{year:2028,ranking:[]});
 assert.deepEqual(await req('/v1/popular?year=2027').then(r=>r.json()),{year:2027,ranking:['gamma']});
});
test('annual public caches are isolated and browser cooldown permits a new opening in the new year',async()=>{
 let now=Date.parse('2026-12-31T21:59:59Z'),db=storage(),opens=0;
 const client=createPopularity(songs,{storage:db,now:()=>now,fetcher:async(url)=>{
  if(url.endsWith('/v1/open')){opens++;return Response.json({ok:true})}
  const year=Number(new URL(url).searchParams.get('year'));
  return Response.json({year,ranking:year===2026?['alpha']:[],counts:[{id:'alpha',opens:5}]});
 }});
 assert.equal(client.cached(2026),null);
 assert.deepEqual(await client.load(),{year:2026,ranking:['alpha'],counts:null});
 assert.equal(await client.record('alpha'),true);assert.equal(await client.record('alpha'),false);
 now+=1000;
 assert.equal(client.cached(2027),null);
 assert.equal(await client.record('alpha'),true);assert.equal(opens,2);
 assert.deepEqual(await client.load(),{year:2027,ranking:[],counts:null});
 assert.deepEqual(client.cached(2026),['alpha']);assert.deepEqual(client.cached(2027),[]);
 assert.equal(rankedSongs(songs,['alpha','beta','gamma'],Infinity).length,3);
});

test('Pages accepts unversioned 2026 totals while the Worker is updating, never attributes them to a later year',async()=>{
 let now=Date.parse('2026-12-31T21:59:59Z');
 const client=createPopularity(songs,{storage:storage(),now:()=>now,fetcher:async()=>Response.json({ranking:['alpha'],counts:[{id:'alpha',opens:11}]})});
 assert.deepEqual(await client.load(),{year:2026,ranking:['alpha'],counts:null});
 assert.deepEqual(await client.load('token'),{year:2026,ranking:['alpha'],counts:[{id:'alpha',opens:11}]});
 now+=1000;
 await assert.rejects(client.load(),/Invalid popularity response/);
 await assert.rejects(client.load('token',2026),/Invalid popularity response/);
 assert.equal(client.cached(2027),null);assert.deepEqual(client.cached(2026),['alpha']);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createPopularity,rankedSongs,cleanCounts,POPULARITY_API,POPULARITY_ORIGIN} from '../src/popularity.mjs';
import {createPopularityWorker} from '../popularity/counter.mjs';
const songs=[{id:'alpha',dateAdded:'2025-01-02'},{id:'beta',dateAdded:'2026-02-10'},{id:'gamma',dateAdded:'2025-05-01'}];
const storage=()=>{const map=new Map();return {getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)}};
test('global ranking uses actual opens, deterministic recent tie-break, no unpublished songs',()=>{
 const counts=[{id:'alpha',opens:8},{id:'beta',opens:2},{id:'gamma',opens:8},{id:'missing',opens:500},{id:'beta',opens:999},{id:'gamma',opens:'200'}];
 assert.deepEqual(cleanCounts(counts,songs),[{id:'alpha',opens:8},{id:'beta',opens:2},{id:'gamma',opens:8}]);
 assert.deepEqual(rankedSongs(songs,counts).map(s=>s.id),['gamma','alpha','beta']);
 assert.deepEqual(rankedSongs(songs,[]).map(s=>s.id),['beta','gamma','alpha']);
});
test('clients share fetched ranking, cache offline copy, count one real opening per song per five minutes',async()=>{
 let time=10_000,calls=[],offline=false;const db=storage(),fetcher=async(url,options)=>{calls.push([url,options]);if(offline)throw Error('Offline');return new Response(JSON.stringify(url.endsWith('/popular')?{counts:[{id:'alpha',opens:7}]}:{ok:true}))};
 const make=()=>createPopularity(songs,{storage:db,fetcher,now:()=>time});
 const c=make();assert.deepEqual(await c.load(),[{id:'alpha',opens:7}]);assert.deepEqual(make().cached(),[{id:'alpha',opens:7}]);
 assert.equal(await c.record('alpha'),true);assert.equal(await make().record('alpha'),false);
 assert.equal(await c.record('beta'),true);assert.equal(await c.record('unknown'),false);
 time+=5*60*1000;assert.equal(await make().record('alpha'),true);
 assert.equal(calls.filter(([url])=>url===POPULARITY_API+'/v1/open').length,3);
 assert(calls.every(([,opts])=>opts.credentials==='omit'&&opts.referrerPolicy==='no-referrer'));
 offline=true;await assert.rejects(c.load());assert.deepEqual(c.cached(),[{id:'alpha',opens:7}]);
 assert.equal(await c.record('gamma'),false);offline=false;assert.equal(await c.record('gamma'),true);
});
test('public Worker accepts only published song IDs, increments atomically, rejects wrong origin, limits requests, exposes only aggregate counts',async()=>{
 const db=new DatabaseSync(':memory:');
 const COUNTS={prepare(sql){const stmt=db.prepare(sql);let args=[];const api={bind(...params){args=params;return api},async run(){return stmt.run(...args)},async all(){return {results:stmt.all(...args)}}};return api}};
 let limited=false;const env={COUNTS,REQUEST_LIMIT:{limit:async()=>({success:!limited})}};
 const w=createPopularityWorker(songs.map(s=>s.id));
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
 assert.deepEqual(await r.json(),{counts:[{id:'alpha',opens:12},{id:'beta',opens:1}]});
 assert.deepEqual(db.prepare('PRAGMA table_info(song_opens)').all().map(x=>x.name),['song_id','opens']);
 limited=true;assert.equal((await open('beta')).status,429);
});

test('homepage ranking defaults to ten songs ordered by opening counts',()=>{
 const library=Array.from({length:12},(_,i)=>({id:'song-'+i,dateAdded:'2026-12-01'}));
 const counts=library.map((s,i)=>({id:s.id,opens:i+1}));
 assert.deepEqual(rankedSongs(library,counts).map(s=>s.id),library.slice(2).reverse().map(s=>s.id));
});

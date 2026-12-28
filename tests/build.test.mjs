import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {execFileSync} from 'node:child_process';
test('project-path build generates safe static routes and offline cache manifest',()=>{execFileSync(process.execPath,['build.mjs'],{env:{...process.env,BASE_PATH:'/lyricos/'}});const data=JSON.parse(fs.readFileSync('dist/data.json','utf8'));assert.ok(Array.isArray(data.categories));assert.ok(data.songs.length);for(const s of data.songs){const route='dist/songs/'+s.id+'/'+s.slug+'/index.html',html=fs.readFileSync(route,'utf8');assert.ok(html.includes('noindex, nofollow'));assert.ok(html.includes('/lyricos/app.mjs'))}const sw=fs.readFileSync('dist/sw.js','utf8');assert.ok(sw.includes('/lyricos/data.json'));assert.ok(sw.includes('/lyricos/popularity.mjs'));assert.ok(fs.existsSync('dist/popularity.mjs'));assert.ok(sw.includes('/lyricos/offline-update.mjs'));assert.ok(fs.existsSync('dist/offline-update.mjs'));assert.ok(sw.includes('/lyricos/interface.mjs'));assert.ok(fs.existsSync('dist/interface.mjs'));assert.ok(sw.includes('/lyricos/webauthn.js'));assert.ok(fs.existsSync('dist/webauthn.js'));assert.ok(fs.existsSync('dist/webauthn-license.txt'));assert.ok(sw.includes('/lyricos/projector/'));assert.ok(sw.includes('/lyricos/popularity/'));assert.ok(fs.existsSync('dist/popularity/index.html'));assert.ok(!fs.existsSync('dist/admin'));assert.ok(!fs.existsSync('dist/roles.json'))});

test('Cloudflare builds require distinct account and existing database bindings',()=>{
 const accounts='11111111-1111-1111-1111-111111111111',other='22222222-2222-2222-2222-222222222222';
 for(const [dir,existingVar,binding] of [['popularity','POPULARITY_DATABASE_ID','COUNTS'],['admin/worker','D1_DATABASE_ID','DB']]){
  const baseEnv={...process.env,[existingVar]:other};
  delete baseEnv.ACCOUNTS_DATABASE_ID;
  const prepare=()=>[dir+'/prepare.mjs','--cloudflare-build'];
  assert.throws(()=>execFileSync(process.execPath,prepare(),{env:baseEnv,stdio:'pipe'}),/ACCOUNTS_DATABASE_ID/);
  assert.throws(()=>execFileSync(process.execPath,prepare(),{env:{...baseEnv,ACCOUNTS_DATABASE_ID:other},stdio:'pipe'}),/ACCOUNTS_DATABASE_ID/);
  execFileSync(process.execPath,prepare(),{env:{...baseEnv,ACCOUNTS_DATABASE_ID:accounts},stdio:'pipe'});
  const conf=JSON.parse(fs.readFileSync(dir+'/wrangler.jsonc','utf8'));
  assert.equal(conf.d1_databases.find(x=>x.binding===binding).database_id,other);
  assert.equal(conf.d1_databases.find(x=>x.binding==='ACCOUNTS').database_id,accounts);
  fs.rmSync(dir+'/wrangler.jsonc');
 }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
test('dashboard routes are role-aware, local-only editor cannot publish',()=>{
 const temp='admin/worker/.editor-test';fs.mkdirSync(temp,{recursive:true});
 for(const file of ['editor.mjs','editor-utils.mjs'])fs.writeFileSync(temp+'/'+file,fs.readFileSync('admin/'+file,'utf8').replaceAll("from '/model.mjs'","from './model.mjs'").replaceAll("from '/editor-utils.mjs'","from './editor-utils.mjs'"));
 fs.copyFileSync('lib/model.mjs',temp+'/model.mjs');
 try{
 for(const [mode,role] of [['email',null],['email','editor'],['email','admin'],['local',null]]){
  const script=`
   import assert from 'node:assert/strict';
   const root={innerHTML:''},handlers={};
   globalThis.document={querySelector:s=>s==='#app'?root:null,addEventListener:(event,cb)=>(handlers[event]??=[]).push(cb),documentElement:{dataset:{}}};
   globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.sessionStorage=localStorage;
   const mode=${JSON.stringify(mode)},role=${JSON.stringify(role)};
   globalThis.fetch=async url=>({ok:true,json:async()=>url==='/api/session'?{local:mode==='local',role,login:role?'test@gmail.com':null}:url==='/api/users'?{users:[{email:'test@gmail.com',role:'admin',owner:true,active:1}]}:[]});
   await import('./${temp}/editor.mjs');
   if(!role&&mode==='email'){assert.match(root.innerHTML,/запрошення/);assert.doesNotMatch(root.innerHTML,/data-view="new"/)}
   if(role){assert.match(root.innerHTML,/data-view="songs"/);assert.match(root.innerHTML,/data-view="import"/)}
   if(role==='admin')assert.match(root.innerHTML,/data-view="users"/);
   if(role==='editor')assert.doesNotMatch(root.innerHTML,/data-view="users"/);
   if(mode==='local'){assert.match(root.innerHTML,/data-action="download"/);assert.doesNotMatch(root.innerHTML,/data-action="publish"/)}
   if(role){const target={closest:()=>({dataset:{action:'nav',view:'new'}})};for(const cb of handlers.click)await cb({target});assert.match(root.innerHTML,/data-action="publish"/);assert.match(root.innerHTML,/data-tab="chords"/);assert.match(root.innerHTML,/id="preview"/)}
   console.log('ok')
  `;
  assert.match(execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'}),/ok/);
 }
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
});
test('ChordPro text import and visual insertion preserve supplied lyrics and chord positions',async()=>{
 const temp='admin/worker/.editor-test';fs.mkdirSync(temp,{recursive:true});fs.copyFileSync('lib/model.mjs',temp+'/model.mjs');fs.writeFileSync(temp+'/editor-utils.mjs',fs.readFileSync('admin/editor-utils.mjs','utf8').replace("from '/model.mjs'","from './model.mjs'"));
 try{const m=await import('../'+temp+'/editor-utils.mjs');const s=m.parseText('{title: Test}\nVerse 1\n[C]One [G]two\n\nChorus\n[Am]Three','uk','fallback');assert.equal(s.title,'Test');assert.deepEqual(s.translation.sections[0].lines,['One two']);assert.deepEqual(s.translation.music.charts[s.translation.sections[0].id],['[C]One [G]two']);assert.equal(m.chartLineAt('[C]One two',4,'Dm'),'[C]One [Dm]two');assert.equal(m.chartLineAt('[C]One [G]two',4,'Dm'),'[C]One [Dm]two');assert.throws(()=>m.chartLineAt('One',0,'<bad>'));assert.equal(m.filterSongs([{id:'a',title:'Alpha',languages:['uk'],status:'published',categories:['c'],tags:[],hasChords:true}],{q:'alpha',lang:'uk',category:'c',status:'published',chords:'yes'}).length,1)}
 finally{fs.rmSync(temp,{force:true,recursive:true})}
});

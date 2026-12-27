import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
test('dashboard routes are role-aware, local-only editor cannot publish',()=>{
 const temp='admin/worker/.editor-test';fs.mkdirSync(temp,{recursive:true});
 for(const file of ['editor.mjs','editor-utils.mjs'])fs.writeFileSync(temp+'/'+file,fs.readFileSync('admin/'+file,'utf8').replaceAll("from '/model.mjs'","from './model.mjs'").replaceAll("from '/editor-utils.mjs'","from './editor-utils.mjs'"));
 fs.copyFileSync('lib/model.mjs',temp+'/model.mjs');
 try{
 for(const [mode,role] of [['email',null],['email','editor'],['email','admin'],['email','moderator'],['studio','admin'],['studio','moderator'],['local',null]]){
  const script=`
   import assert from 'node:assert/strict';
   const root={innerHTML:''},handlers={};
   globalThis.document={querySelector:s=>s==='#app'?root:null,addEventListener:(event,cb)=>(handlers[event]??=[]).push(cb),documentElement:{dataset:{}}};
   globalThis.localStorage={getItem:()=>null,setItem(){},removeItem(){}};globalThis.sessionStorage=localStorage;
   const mode=${JSON.stringify(mode)},role=${JSON.stringify(role)};
   if(mode==='studio')globalThis.location={pathname:'/editor/'};
   const studio=mode==='studio'||role==='editor';
   globalThis.setTimeout=()=>1;globalThis.clearTimeout=()=>{};
   globalThis.fetch=async url=>({ok:true,json:async()=>url==='/api/session'?{local:mode==='local',role,login:role?'test@gmail.com':null}:url==='/api/users'?{users:[{email:'owner@example.test',role:'admin',owner:true,active:1},{email:'moderator@example.test',role:'moderator',owner:false,active:1},{email:'editor@example.test',role:'editor',owner:false,active:1}]}:[]});
   await import('./${temp}/editor.mjs');
   if(!role&&mode==='email'){assert.match(root.innerHTML,/запрошення/);assert.doesNotMatch(root.innerHTML,/data-view="new"/)}
   if(role){assert.match(root.innerHTML,/data-view="songs"/);assert.match(root.innerHTML,/data-view="import"/)}
   if(['admin','moderator'].includes(role)&&!studio)assert.match(root.innerHTML,/data-view="users"/);
   if(studio){assert.doesNotMatch(root.innerHTML,/data-view="users"/);assert.match(root.innerHTML,/data-view="drafts"/)}
   if(mode==='local'){assert.match(root.innerHTML,/data-action="download"/);assert.doesNotMatch(root.innerHTML,/data-action="publish"/)}
   if(role){
    const click=async dataset=>{const target={closest:()=>({dataset})};for(const cb of handlers.click)await cb({target})};
    const input=async target=>{for(const cb of handlers.input)await cb({target})};
    if(['admin','moderator'].includes(role)&&!studio){
     await click({action:'nav',view:'users'});assert.match(root.innerHTML,/Модератор/);
     assert.doesNotMatch(root.innerHTML,/option value="admin"/);
     assert.match(root.innerHTML,/data-email="editor@example.test"/);
     assert.doesNotMatch(root.innerHTML,/data-email="owner@example.test"/);
     if(role==='moderator'){assert.doesNotMatch(root.innerHTML,/option value="moderator"/);assert.doesNotMatch(root.innerHTML,/data-member-role=/);assert.doesNotMatch(root.innerHTML,/data-email="moderator@example.test"/)}
     else{assert.match(root.innerHTML,/option value="moderator"/);assert.match(root.innerHTML,/data-member-role="moderator@example.test"/)}
    }
    await click({action:'nav',view:'new'});assert.match(root.innerHTML,/id="preview"/);
    if(studio){assert.match(root.innerHTML,/data-action="wizard-next"/);assert.doesNotMatch(root.innerHTML,/data-action="publish"/);
     await click({action:'wizard-next'});assert.match(root.innerHTML,/Крок 1 з 5/);
     await input({value:'Test title',dataset:{field:'t.title'}});await click({action:'wizard-next'});assert.match(root.innerHTML,/Крок 2 з 5/);
     await input({value:'Original test text',dataset:{sec:'0',part:'lines'}});await click({action:'wizard-next'});assert.match(root.innerHTML,/Крок 3 з 5/);
     await click({action:'wizard-next'});assert.match(root.innerHTML,/Крок 4 з 5/);await click({action:'wizard-next'});assert.match(root.innerHTML,/Крок 5 з 5/);assert.match(root.innerHTML,/data-action="submit-review"/);assert.match(root.innerHTML,/data-action="publish"/);await click({action:'focus-mode'});assert.match(root.innerHTML,/focus-mode/);
    }else{assert.match(root.innerHTML,/data-action="publish"/);assert.match(root.innerHTML,/data-tab="chords"/)}
   }
   console.log('ok')
  `;
  assert.match(execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'}),/ok/);
 }
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
});
test('ChordPro text import and visual insertion preserve supplied lyrics and chord positions',async()=>{
 const temp='admin/worker/.editor-test';fs.mkdirSync(temp,{recursive:true});fs.copyFileSync('lib/model.mjs',temp+'/model.mjs');fs.writeFileSync(temp+'/editor-utils.mjs',fs.readFileSync('admin/editor-utils.mjs','utf8').replace("from '/model.mjs'","from './model.mjs'"));
 try{const m=await import('../'+temp+'/editor-utils.mjs');const s=m.parseText('{title: Test}\nVerse 1\n[C]One [G]two\n\nChorus\n[Am]Three','uk','fallback');assert.equal(s.title,'Test');assert.deepEqual(s.translation.sections[0].lines,['One two']);assert.deepEqual(s.translation.music.charts[s.translation.sections[0].id],['[C]One [G]two']);assert.equal(m.chartLineAt('[C]One two',4,'Dm'),'[C]One [Dm]two');assert.equal(m.chartLineAt('[C]One [G]two',4,'Dm'),'[C]One [Dm]two');assert.throws(()=>m.chartLineAt('One',0,'<bad>'));const demo=m.createSong('uk');demo.translations.uk.title='Test title';assert.equal(m.duplicateCandidates(demo,[{id:'other',title:'Test title',titles:{uk:'Test title'}}]).length,1);demo.translations.uk.sections[0].lines=['Молитва'];assert.deepEqual(m.classificationHints(demo,[{id:'prayer',uk:'Молитва',ro:'Rugăciune'}],'categories'),['prayer']);demo.translations.uk.music={originalKey:'C',charts:{'uk-v1':['[C]Example [G]text']}};assert.equal(m.transposeTranslation(demo.translations.uk,2),true);assert.deepEqual(demo.translations.uk.music.charts['uk-v1'],['[D]Example [A]text']);assert.equal(m.filterSongs([{id:'a',title:'Alpha',languages:['uk'],status:'published',categories:['c'],tags:[],hasChords:true}],{q:'alpha',lang:'uk',category:'c',status:'published',chords:'yes'}).length,1)}
 finally{fs.rmSync(temp,{force:true,recursive:true})}
});

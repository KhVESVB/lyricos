import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
test('editor UI shows email invitation sign-in, invitation controls only for admins, and local download mode',()=>{
 const source=fs.readFileSync('admin/editor.mjs','utf8').replace("from '/model.mjs'","from './model.mjs'");
 const temp='admin/worker/.editor-test';fs.mkdirSync(temp,{recursive:true});fs.copyFileSync('lib/model.mjs',temp+'/model.mjs');fs.writeFileSync(temp+'/editor-harness.mjs',source);
 try{
  for(const [mode,role] of [['email',null],['email','editor'],['email','admin'],['local',null]]){
   const script=`
    import assert from 'node:assert/strict';
    const els=new Map(),el=id=>{if(!els.has(id))els.set(id,{innerHTML:'',textContent:''});return els.get(id)};
    globalThis.document={querySelector:el,addEventListener(){}};
    globalThis.localStorage={getItem:()=>null,setItem(){}};
    globalThis.sessionStorage=globalThis.localStorage;
    const mode=${JSON.stringify(mode)},role=${JSON.stringify(role)};
    globalThis.fetch=async url=>({ok:true,json:async()=>url==='/api/session'?{local:mode==='local',provider:mode==='email'?'email':null,role,login:role?'test@gmail.com':null,csrf:role?'csrf':null}:url==='/api/users'?{users:[{email:'test@gmail.com',role:'admin',owner:true,active:1}]}:[]});
    await import('./${temp}/editor-harness.mjs');
    if(mode==='email'&&!role){assert.match(el('#auth').innerHTML,/invitație|запрошення/);assert.equal(el('#editor').innerHTML,'')}
    if(mode==='email'&&role==='admin'){assert.match(el('#members').innerHTML,/invite-form/);assert.match(el('#editor').innerHTML,/id="publish"/)}
    if(mode==='email'&&role==='editor'){assert.equal(el('#members').innerHTML,'');assert.match(el('#editor').innerHTML,/id="publish"/)}
    if(mode==='local'){assert.equal(el('#members').innerHTML,'');assert.match(el('#editor').innerHTML,/id="download"/);assert.doesNotMatch(el('#editor').innerHTML,/id="publish"/)}
    console.log('ok')
   `;
   assert.match(execFileSync(process.execPath,['--input-type=module','-e',script],{encoding:'utf8'}),/ok/);
  }
 }finally{fs.rmSync(temp,{force:true,recursive:true})}
});

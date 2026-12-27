// Local-only authoring tool. Online administration runs separately in admin/worker.
import http from 'node:http';
import fs from 'node:fs/promises';
if(process.env.AUTHOR_LOCAL!=='1')throw Error('Use AUTHOR_LOCAL=1 for the download-only editor. See docs/ADMIN.md for the separate email-authenticated online admin service.');
const port=Number(process.env.ADMIN_PORT||8787),origin='http://localhost:'+port;
const categories=JSON.parse(await fs.readFile('content/taxonomy/categories.json','utf8'));
const tags=JSON.parse(await fs.readFile('content/taxonomy/tags.json','utf8'));
const files={'/':['admin/index.html','text/html; charset=utf-8'],'/editor.mjs':['admin/editor.mjs','text/javascript'],'/editor-utils.mjs':['admin/editor-utils.mjs','text/javascript'],'/admin.css':['admin/admin.css','text/css'],'/style.css':['src/style.css','text/css'],'/model.mjs':['lib/model.mjs','text/javascript']};
const out=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value))};
http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
 try{
  if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host))return out(res,403,{error:'Local host only'});
  if(req.method!=='GET')return out(res,403,{error:'Local editor cannot publish'});
  const p=new URL(req.url,origin).pathname;
  if(files[p]){const [file,type]=files[p];res.setHeader('Content-Type',type);return res.end(await fs.readFile(file))}
  if(p==='/api/session')return out(res,200,{local:true,role:null,login:null});
  if(p==='/api/categories')return out(res,200,categories);
  if(p==='/api/tags')return out(res,200,tags);
  return out(res,403,{error:'Local editor cannot publish'});
 }catch{return out(res,500,{error:'Local editor error'})}
}).listen(port,'127.0.0.1',()=>console.log('Local authoring only at '+origin));

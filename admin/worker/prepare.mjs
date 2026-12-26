import fs from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const dest=new URL('./public/',import.meta.url);
await fs.mkdir(dest,{recursive:true});
for(const [from,to] of Object.entries({
  'admin/index.html':'index.html',
  'admin/editor.mjs':'editor.mjs',
  'src/style.css':'style.css',
  'lib/model.mjs':'model.mjs'
})) await fs.copyFile(new URL(from,root),new URL(to,dest));
console.log('Prepared only the four public admin UI assets.');

import fs from 'node:fs/promises';
const root=new URL('../../',import.meta.url);
const dest=new URL('./public/',import.meta.url);
await fs.mkdir(dest,{recursive:true});
for(const [from,to] of Object.entries({
  'admin/index.html':'index.html',
  'admin/editor.mjs':'editor.mjs',
  'admin/editor-utils.mjs':'editor-utils.mjs',
  'admin/admin.css':'admin.css',
  'src/style.css':'style.css',
  'lib/model.mjs':'model.mjs'
})) await fs.copyFile(new URL(from,root),new URL(to,dest));
console.log('Prepared public admin UI assets.');

// Cloudflare's repository build runs this only with an explicitly configured
// private build variable. The generated config is ignored by Git.
if(process.argv.includes('--cloudflare-build')){
  const id=process.env.D1_DATABASE_ID?.trim();
  if(!id || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)){
    throw new Error('Set the D1_DATABASE_ID build variable to the existing lyricos-admin D1 database UUID.');
  }
  const config=JSON.parse(await fs.readFile(new URL('./wrangler.example.jsonc',import.meta.url),'utf8'));
  config.d1_databases[0].database_id=id;
 const accountsId=process.env.ACCOUNTS_DATABASE_ID?.trim();
 if(!accountsId||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountsId)||accountsId===id)throw Error('Set ACCOUNTS_DATABASE_ID to the separate lyricos-accounts database UUID; refusing to deploy without the registered-user binding.');
 config.d1_databases.push({binding:'ACCOUNTS',database_name:'lyricos-accounts',database_id:accountsId});

  await fs.writeFile(new URL('./wrangler.jsonc',import.meta.url),JSON.stringify(config,null,2)+'\n');
  console.log('Prepared private Cloudflare deployment configuration.');
}

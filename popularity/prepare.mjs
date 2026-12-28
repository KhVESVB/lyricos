import fs from 'node:fs/promises';
const dir=new URL('../content/songs/',import.meta.url);
const ids=[];
for(const file of await fs.readdir(dir)){
 if(!file.endsWith('.json'))continue;
 const song=JSON.parse(await fs.readFile(new URL(file,dir),'utf8'));
 if(song.status==='published'&&song.id+'.json'===file&&/^[a-z0-9][a-z0-9-]{0,127}$/.test(song.id))ids.push(song.id);
}
await fs.writeFile(new URL('./published-ids.json',import.meta.url),JSON.stringify(ids.sort()));
if(process.argv.includes('--cloudflare-build')){
 const id=process.env.POPULARITY_DATABASE_ID?.trim();
 if(!id||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error('Set POPULARITY_DATABASE_ID to the dedicated lyricos-popularity D1 database ID.');
 const config=JSON.parse(await fs.readFile(new URL('./wrangler.example.jsonc',import.meta.url),'utf8'));
 config.d1_databases[0].database_id=id;
 const accountsId=process.env.ACCOUNTS_DATABASE_ID?.trim();
 if(!accountsId||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(accountsId)||accountsId===id)throw Error('Set ACCOUNTS_DATABASE_ID to the separate lyricos-accounts database UUID; refusing to deploy without the registered-user binding.');
 config.d1_databases.push({binding:'ACCOUNTS',database_name:'lyricos-accounts',database_id:accountsId});

 await fs.writeFile(new URL('./wrangler.jsonc',import.meta.url),JSON.stringify(config,null,2)+'\n');
}
console.log('Prepared popularity counter for',ids.length,'published songs.');

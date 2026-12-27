import fs from 'node:fs/promises';
const id=process.env.ACCOUNTS_DATABASE_ID?.trim();
if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id||''))throw Error('Set ACCOUNTS_DATABASE_ID');
const config=JSON.parse(await fs.readFile(new URL('./wrangler.example.jsonc',import.meta.url),'utf8'));config.d1_databases[0].database_id=id;
await fs.writeFile(new URL('./wrangler.jsonc',import.meta.url),JSON.stringify(config,null,2)+'\n');

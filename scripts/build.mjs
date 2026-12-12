import fs from 'node:fs/promises';
import path from 'node:path';
import {build} from 'esbuild';
const mimes={ico:'image/x-icon',webmanifest:'application/manifest+json',webp:'image/webp',png:'image/png',svg:'image/svg+xml',jpg:'image/jpeg',js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2',zip:'application/zip'};
const assets={};
for (const name of ['customer','staff']) {
  const result=await build({entryPoints:['ops/client/'+name+'.ts'],format:'iife',bundle:true,minify:true,target:'es2022',write:false});
  assets['/ops-'+name+'.js']=[mimes.js,Buffer.from(result.outputFiles[0].contents).toString('base64')];
}
for(const f of await fs.readdir('public',{recursive:true})){const ext=path.extname(f).slice(1);if(mimes[ext])assets['/'+f]=[mimes[ext],(await fs.readFile(path.join('public',f))).toString('base64')];}
await fs.writeFile('generated-assets.mjs','export default '+JSON.stringify(assets));
await build({entryPoints:['worker.mjs'],format:'esm',bundle:true,platform:'browser',target:'es2022',outfile:'dist/server/index.js'});
await fs.mkdir('dist/.openai',{recursive:true});await fs.copyFile('.openai/hosting.json','dist/.openai/hosting.json');

await fs.cp('drizzle','dist/drizzle',{recursive:true});

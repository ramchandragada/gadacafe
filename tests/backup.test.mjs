import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {build} from 'esbuild';
import {openLocalDatabase} from '../scripts/local-db.mjs';
import {restoreArchive} from '../scripts/restore-archive.mjs';

const built=await build({stdin:{contents:"export * from './ops/backup'; export {initializeCatalog} from './ops/catalog'",resolveDir:process.cwd()},bundle:true,platform:'browser',format:'esm',write:false});
const {scheduledBackup,backupApi,initializeCatalog}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'));
function memoryBucket(){
 const objects=new Map();
 return {objects,async get(key){const bytes=objects.get(key);return bytes?{arrayBuffer:async()=>Uint8Array.from(bytes).buffer,text:async()=>bytes.toString('utf8')}:null;},async put(key,value,opts){if(opts?.onlyIf&&objects.has(key))return null;objects.set(key,Buffer.from(value));return {};}};
}
test('encrypted daily backup survives decryption and integrity-checked restore into a fresh database',async()=>{
 const {DB,sqlite}=openLocalDatabase(),dir=await mkdtemp(join(tmpdir(),'gada-encrypted-restore-'));
 const raw=randomBytes(32),bucket=memoryBucket();
 const env={DB,BACKUPS:bucket,BACKUP_KEY:raw.toString('base64'),PRIVATE_SCHEDULE_HOST:'example.chatgpt.site',OPERATIONS_PILOT:'1'};
 try{
  await initializeCatalog(env);
  await DB.prepare("INSERT INTO gada_bookings(request_key,name,phone,type,day,slot,guests,items,note,value,created) VALUES('recovery','Recovery Synthetic','9000000000','Dine-in','2030-01-01','13:00',2,'[]','',0,0)").run();
  const target='/ops/api/backup/scheduled';
  const request=(origin,method='POST')=>new Request(origin+target,{method});
  assert.equal((await backupApi(request('https://gada.cafe'),env,null)).status,403);
  assert.equal((await backupApi(request('https://example.chatgpt.site','GET'),env,null)).status,405);
  assert.equal((await backupApi(request('https://example.chatgpt.site'),env,null)).status,200);
  const health=await scheduledBackup(env);
  assert.ok(health.rows>=135);
  assert.equal(bucket.objects.size,2);
  const bin=bucket.objects.get(health.key);
  assert.equal(bin.includes('Recovery Synthetic'),false);
  const output=join(dir,'new.sqlite');
  await assert.rejects(restoreArchive(bin,randomBytes(32),output));
  const corrupt=Buffer.from(bin);corrupt[100]^=1;
  await assert.rejects(restoreArchive(corrupt,raw,output));
  await restoreArchive(bin,raw,output);
  const recovered=new DatabaseSync(output,{readOnly:true});
  try{
   assert.equal(recovered.prepare("SELECT name FROM gada_bookings WHERE request_key='recovery'").get().name,'Recovery Synthetic');
   assert.equal(recovered.prepare('SELECT count(*) AS n FROM items').get().n,135);
   assert.equal(recovered.prepare('SELECT count(*) AS n FROM staff_sessions').get().n,0);
  }finally{recovered.close();}
  await assert.rejects(restoreArchive(bin,raw,output),{code:'EEXIST'});
 }finally{sqlite.close();await rm(dir,{recursive:true,force:true});}
});

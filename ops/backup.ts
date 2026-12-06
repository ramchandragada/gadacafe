import type {Env,User} from './types';

type Schema = {type:string;name:string;tbl_name:string;sql:string};
type Table = {columns:string[];rows:Record<string,unknown>[]};
type Snapshot = {format:'gada-d1-v1';at:string;schema:Schema[];tables:Record<string,Table>;sequences:{name:string;seq:number}[]};
type Health = {key:string;at:string;rows:number;tables:number;size:number;verifiedAt:string};
interface Bucket {
  get(key:string):Promise<{arrayBuffer():Promise<ArrayBuffer>;text():Promise<string>}|null>;
  put(key:string,value:string|ArrayBuffer,options?:{onlyIf:{etagDoesNotMatch:string}}):Promise<unknown>;
}
const excluded=new Set(['auth_rate','staff_sessions','order_rate','gada_owner_sessions','gada_login_limits','local_migrations','d1_migrations']);
const encoder=new TextEncoder();
const decoder=new TextDecoder();
const prefix='restaurant-recovery/v1/';
const keyPattern=/^restaurant-recovery\/v1\/\d{4}-\d{2}-\d{2}\.bin$/;
const magic=encoder.encode('GADA1');
const maxBytes=12*1024*1024;
const maxRows=20000;
const quoted=(v:string)=>'"'+v.replaceAll('"','""')+'"';
const reply=(v:unknown,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','X-Robots-Tag':'noindex'}});
function config(env:Env){
 const bucket=env.BACKUPS as Bucket|undefined;
 if(!bucket || typeof bucket.get!=='function'||typeof env.BACKUP_KEY!=='string')throw new Error('Configure BACKUPS and BACKUP_KEY.');
 const key=Uint8Array.from(atob(env.BACKUP_KEY),ch=>ch.charCodeAt(0));
 if(key.length!==32)throw new Error('A 256-bit backup key is required.');
 return {bucket,key};
}
async function readSnapshot(env:Env):Promise<Snapshot>{
 const schema=(await env.DB.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND substr(name,1,4) != '_cf_' AND substr(tbl_name,1,4) != '_cf_' ORDER BY type,name").all<Schema>()).results.filter(s=>!['local_migrations','d1_migrations'].includes(s.tbl_name));
 const names=schema.filter(x=>x.type==='table').map(x=>x.name);
 if(!names.includes('gada_bookings')||!names.includes('orders'))throw new Error('Unrecognized restaurant schema.');
 const meta=await env.DB.batch<{name:string;hidden:number}>(names.map(n=>env.DB.prepare('PRAGMA table_xinfo('+quoted(n)+')')));
 const columns=meta.map(v=>v.results.filter(c=>c.hidden===0).map(c=>c.name));
 const selects=names.map((name,i)=>env.DB.prepare('SELECT '+columns[i].map(quoted).join(',')+' FROM '+quoted(name)+(excluded.has(name)?' WHERE 0':'')+' LIMIT '+(maxRows+1)));
 // D1 batch is a transaction: orders, payments, invoice counters and their audit entries share a read point.
 const data=await env.DB.batch([...selects,env.DB.prepare('SELECT name,seq FROM sqlite_sequence')]);
 const tables:Snapshot['tables']={};
 let rowCount=0;
 names.forEach((name,i)=>{const rows=data[i].results;rowCount+=rows.length;if(rowCount>maxRows)throw new Error('Snapshot exceeded the pilot limit. Configure provider-scale backup.');tables[name]={columns:columns[i],rows};});
 const sequences=data[names.length].results.filter(x=>names.includes(String(x.name))).map(x=>({name:String(x.name),seq:Number(x.seq)}));
 return {format:'gada-d1-v1',at:new Date().toISOString(),schema,tables,sequences};
}
async function importKey(raw:Uint8Array<ArrayBuffer>){return crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);}
async function encrypt(snap:Snapshot,raw:Uint8Array<ArrayBuffer>){
 const plain=encoder.encode(JSON.stringify(snap));if(plain.length>maxBytes)throw new Error('Snapshot size exceeds the pilot limit.');
 const nonce=crypto.getRandomValues(new Uint8Array(12));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce,additionalData:magic},await importKey(raw),plain);
 const result=new Uint8Array(magic.length+nonce.length+cipher.byteLength);result.set(magic);result.set(nonce,magic.length);result.set(new Uint8Array(cipher),magic.length+nonce.length);
 return result.buffer;
}
async function decrypt(buffer:ArrayBuffer,raw:Uint8Array<ArrayBuffer>){
 const bin=new Uint8Array(buffer);
 if(!magic.every((v,i)=>v===bin[i])||bin.length>maxBytes+100)throw new Error('Unknown recovery object.');
 const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:bin.slice(5,17),additionalData:magic},await importKey(raw),bin.slice(17));
 const snapshot=JSON.parse(decoder.decode(plain)) as Snapshot;
 if(snapshot.format!=='gada-d1-v1'||!snapshot.tables?.gada_bookings||!snapshot.tables.orders)throw new Error('Unexpected recovery schema.');
 return snapshot;
}
async function verify(env:Env,key:string):Promise<Health>{
 if(!keyPattern.test(key))throw new Error('Invalid snapshot identifier.');
 const {bucket,key:raw}=config(env);const obj=await bucket.get(key);if(!obj)throw new Error('Snapshot does not exist.');
 const bin=await obj.arrayBuffer(),snap=await decrypt(bin,raw);
 return {key,at:snap.at,size:bin.byteLength,rows:Object.values(snap.tables).reduce((s,t)=>s+t.rows.length,0),tables:Object.keys(snap.tables).length,verifiedAt:new Date().toISOString()};
}
export async function backupHealth(env:Env):Promise<{configured:boolean;latest:Health|null}>{
 try{const {bucket}=config(env);const obj=await bucket.get(prefix+'latest.json');return {configured:true,latest:obj?JSON.parse(await obj.text()):null};}catch{return {configured:false,latest:null};}
}
export async function scheduledBackup(env:Env):Promise<Health>{
 const {bucket,key:raw}=config(env);
 const date=new Date(Date.now()+19800000).toISOString().slice(0,10);
 const key=prefix+date+'.bin';
 if(!await bucket.get(key)){
  const snap=await readSnapshot(env);const bin=await encrypt(snap,raw);
  await bucket.put(key,bin,{onlyIf:{etagDoesNotMatch:'*'}});
 }
 const health=await verify(env,key);
 await bucket.put(prefix+'latest.json',JSON.stringify(health));
 return health;
}
export async function backupApi(req:Request,env:Env,user:User|null):Promise<Response|null>{
 const url=new URL(req.url),p=url.pathname;
 if(p!=='/ops/api/backup'&&p!=='/ops/api/backup/scheduled')return null;
 try{
  if(p.endsWith('/scheduled')){
   if(req.method!=='POST')return reply({error:'Use POST.'},405);
   if(env.OPERATIONS_PILOT!=='1'||!env.PRIVATE_SCHEDULE_HOST||env.PRIVATE_SCHEDULE_HOST!==url.hostname||!url.hostname.endsWith('.chatgpt.site')||url.protocol!=='https:')return reply({error:'Private pilot only.'},403);
   return reply(await scheduledBackup(env));
  }
  if(!user)return reply({error:'Sign in.'},401);
  if(!['owner','manager'].includes(user.role))return reply({error:'Manager access required.'},403);
  if(req.method==='GET')return reply(await backupHealth(env));
  if(req.method!=='POST')return reply({error:'Use GET or POST.'},405);
  if(user.role!=='owner')return reply({error:'Owner access required.'},403);
  if(req.headers.get('Origin')!==url.origin||!req.headers.get('Content-Type')?.startsWith('application/json'))return reply({error:'Use the owner console.'},403);
  const body=await req.json() as {action:string;key?:string};
  if(body.action==='snapshot')return reply(await scheduledBackup(env));
  if(body.action==='verify'&&typeof body.key==='string')return reply(await verify(env,body.key));
  return reply({error:'Unknown backup operation.'},400);
 }catch{return reply({error:'Backup failed. Check bucket binding, key and storage limits; the last verified snapshot remains available.'},503);}
}

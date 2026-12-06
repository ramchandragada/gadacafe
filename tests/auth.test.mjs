import test from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,createHmac} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {build} from 'esbuild';
import {openLocalDatabase} from '../scripts/local-db.mjs';
const compile=async file=>{
 const r=await build({entryPoints:[new URL('../ops/'+file,import.meta.url).pathname],platform:'browser',format:'esm',bundle:true,write:false});
 return import('data:text/javascript;base64,'+Buffer.from(r.outputFiles[0].contents).toString('base64'));
};
const {authApi,currentUser}=await compile('auth.ts');
const {customersApi}=await compile('customers.ts');
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function otp(secret){
 let n=0,bits=0;const bytes=[];for(const ch of secret){n=(n<<5)|alphabet.indexOf(ch);bits+=5;if(bits>=8){bytes.push((n>>>(bits-8))&255);bits-=8;}}
 const c=Buffer.alloc(8);c.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const h=createHmac('sha1',Buffer.from(bytes)).update(c).digest();return String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
}
test('pilot initialization, owner OTP, account lockout, role boundaries, session revocation and customer block audit',async()=>{
 const {DB,sqlite}=openLocalDatabase();const env={DB,PILOT_BOOTSTRAP_SECRET:randomBytes(32).toString('hex')};
 try{
  const accounts=[];
  for(const role of ['owner','manager','kitchen','waiter','rider']){
   const admin=role==='owner'||role==='manager',credential=admin?randomBytes(18).toString('hex'):String(Math.floor(Math.random()*900000+100000));
   const totpSecret=role==='owner'?Array.from(randomBytes(32),n=>alphabet[n%32]).join(''):null;
   accounts.push({role,credential,id:'local-'+role,name:'Fixture '+role,username:admin?role+'@unit.invalid':'local.'+role,hash:await bcrypt.hash(credential,10),totpSecret});
  }
  const request=(p,m='GET',b,headers={})=>new Request('https://pilot.invalid/ops/api/'+p,{method:m,headers:{'Content-Type':'application/json',...headers},body:b?JSON.stringify(b):undefined});
  const call=async(p,m,b,headers={})=>{const r=request(p,m,b,headers),u=await currentUser(r,env);return await authApi(r,env,u)||await customersApi(r,env,u);};
  const bootstrap={staff:accounts.map(({credential,...s})=>s)};
  assert.equal((await call('bootstrap','POST',bootstrap)).status,403);
  assert.equal((await call('bootstrap','POST',bootstrap,{authorization:'Bearer '+env.PILOT_BOOTSTRAP_SECRET})).status,201);
  assert.equal((await call('bootstrap','POST',bootstrap,{authorization:'Bearer '+env.PILOT_BOOTSTRAP_SECRET})).status,409);
  const [owner,manager,,waiter]=accounts;
  const auth=async(account,code)=>call('login','POST',{username:account.username,credential:account.credential,code});
  assert.equal((await auth(owner)).status,401);
  const code=otp(owner.totpSecret); const ownerLogin=await auth(owner,code);assert.equal(ownerLogin.status,200);
  assert.equal((await auth(owner,code)).status,401);
  const cookieOf=(response)=>({cookie:response.headers.get('set-cookie').split(';')[0]});
  const managerLogin=await auth(manager),managerCookie=cookieOf(managerLogin);
  assert.match(managerLogin.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Lax; Max-Age=43200/);
  for(let i=0;i<5;i++)assert.equal((await call('login','POST',{username:waiter.username,credential:'bad'})).status,401);
  assert.equal((await auth(waiter)).status,429);
  sqlite.prepare('UPDATE staff SET locked_until=? WHERE id=?').run(Date.now()-5,waiter.id);
  const waiterLogin=await auth(waiter),waiterCookie=cookieOf(waiterLogin);
  assert.equal((await call('staff','GET',undefined,waiterCookie)).status,403);
  assert.equal((await call('customers/search','POST',{},waiterCookie)).status,403);
  assert.equal((await call('staff/'+owner.id,'PATCH',{active:false},managerCookie)).status,403);
  const list=await (await call('staff','GET',undefined,managerCookie)).json();
  assert.ok(list.staff.every(s=>!s.hash&&!s.totp_secret&&!s.credential_hash));
  const sess=list.sessions.find(x=>x.staffId===waiter.id);
  assert.equal((await call('sessions/'+sess.id,'DELETE',undefined,managerCookie)).status,200);
  assert.equal(await currentUser(request('staff','GET',undefined,waiterCookie),env),null);
  const fakePhone='9876501234', reason='Unit fixture';
  assert.equal((await call('customers/block','POST',{phone:fakePhone,blocked:true,reason},managerCookie)).status,200);
  const results=await(await call('customers/search','POST',{query:fakePhone},managerCookie)).json();
  assert.equal(results.customers[0].blocked,true);
  assert.equal((await call('customers/block','POST',{phone:fakePhone,blocked:false,reason},managerCookie)).status,200);
  const rows=sqlite.prepare("SELECT * FROM audit_log WHERE entity_type='customer'").all();assert.equal(rows.length,2);
  assert.ok(!JSON.stringify(rows).includes(fakePhone)&&!JSON.stringify(rows).includes(reason));
  const ownerCookie=cookieOf(ownerLogin);
  assert.equal((await call('logout','POST',{},ownerCookie)).status,200);
  assert.equal(await currentUser(request('staff','GET',undefined,ownerCookie),env),null);
 }finally{sqlite.close();}
});

import bcrypt from 'bcryptjs';
import type { Env, User } from './types';

type Role = User['role'];
type AuthEnv = Env & { PILOT_BOOTSTRAP_SECRET?: string };
type Staff = User & {username:string; phone:string; credential_hash:string; active:number; auth_version:number; failed_attempts:number; locked_until:number; totp_secret:string|null; pending_secret:string|null; pending_expires:number; last_otp:number};
const roles:Role[] = ['owner','manager','kitchen','waiter','rider'];
const sessionCookie = '__Host-gada_shift';
const hour = 60 * 60 * 1000;
const publicFields = 'id,name,username,role,phone,active,(totp_secret IS NOT NULL) AS totpEnabled';
const encoder = new TextEncoder();
const blankHash = '$2b$10$4U3T9GVp7tHZ9VJnsHAsN.B6JMdPwu2.NLwTdHF56neMEPS9S7O9u';
const json = (body:unknown,status=200,headers:Record<string,string>={}) => Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow',...headers}});
const error = (message:string,status:number) => json({error:message},status);
const canAdmin = (user:User|null) => user?.role==='owner'||user?.role==='manager';
const canManage = (user:User,role:Role) => role!=='owner' && (user.role==='owner'||(user.role==='manager'&&!['owner','manager'].includes(role)));
const meta = (req:Request) => [req.headers.get('CF-Connecting-IP') || '',req.headers.get('User-Agent') || 'unknown device'].join(' ').trim().slice(0,250);
const random = (n=32) => crypto.getRandomValues(new Uint8Array(n));
const hex = (a:Uint8Array) => Array.from(a,b=>b.toString(16).padStart(2,'0')).join('');
const hash = async (v:string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(v))));
const safeText = (v:unknown,max:number) => typeof v==='string'&&v.trim().length>0&&v.trim().length<=max&&!/[\x00-\x1f]/.test(v);
const loginKey = (v:unknown) => typeof v==='string'?v.trim().toLowerCase():'';
function validName(role:Role,name:string){return ['owner','manager'].includes(role)?/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(name)&&name.length<=120:/^[a-z0-9_.-]{2,50}$/.test(name);}
function validCredential(role:Role,value:unknown){return typeof value==='string' && (['owner','manager'].includes(role)?value.length>=12&&encoder.encode(value).byteLength<=72:role==='kitchen'?/^\d{6}$/.test(value):/^\d{4,6}$/.test(value));}
function digestBytes(a:Uint8Array,b:Uint8Array){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a[i]^(b[i]??0);return diff===0;}
const totpAlphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function newSecret(){let out='',bits=0,n=0;for(const byte of random(20)){n=(n<<8)|byte;bits+=8;while(bits>=5){out+=totpAlphabet[(n>>>(bits-5))&31];bits-=5;}}return out;}
async function totpStep(secret:string,code:unknown,now=Date.now()){
 if(!/^[A-Z2-7]{32}$/.test(secret)||typeof code!=='string'||!/^\d{6}$/.test(code))return -1;
 let n=0,bits=0;const bytes=[];for(const ch of secret){n=(n<<5)|totpAlphabet.indexOf(ch);bits+=5;if(bits>=8){bytes.push((n>>>(bits-8))&255);bits-=8;}}
 const key=await crypto.subtle.importKey('raw',new Uint8Array(bytes),{name:'HMAC',hash:'SHA-1'},false,['sign']);
 const t=Math.floor(now/30000);
 for(const step of [t,t-1,t+1]){
  const counter=new ArrayBuffer(8);new DataView(counter).setBigUint64(0,BigInt(step));const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,counter));
  const start=digest[19]&15, value=new DataView(digest.buffer).getUint32(start)&0x7fffffff;
  if(digestBytes(encoder.encode(String(value%1000000).padStart(6,'0')),encoder.encode(code)))return step;
 }return -1;
}
function cookieToken(req:Request){const token=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(sessionCookie+'='))?.slice(sessionCookie.length+1);return token&&/^[a-f0-9]{64}$/.test(token)?token:null;}
function cookie(token:string,age:number){return sessionCookie+'='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+age;}
export async function currentUser(req:Request,env:AuthEnv):Promise<User|null>{
 const token=cookieToken(req);if(!token)return null;
 return await env.DB.prepare('SELECT s.id,s.name,s.role FROM staff s JOIN staff_sessions x ON x.staff_id=s.id AND x.auth_version=s.auth_version WHERE x.token_hash=? AND x.expires_at>? AND s.active=1').bind(await hash(token),Date.now()).first<User>();
}
export function audit(env:AuthEnv,req:Request,user:User|null,action:string,entity:string,id:string,before:unknown=null,after:unknown=null){
 return env.DB.prepare('INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json,device) VALUES(?,?,?,?,?,?,?,?,?)').bind(user?.id??null,user?.name??'Pilot setup',user?.role??'system',action,entity,id,before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after),meta(req));
}
async function rate(req:Request,env:AuthEnv,scope:string,limit:number){
 const now=Date.now(),key=scope+':'+await hash(req.headers.get('CF-Connecting-IP')||'local');
 const row=await env.DB.prepare('INSERT INTO auth_rate(key,until,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN until<=? THEN 1 ELSE count+1 END, until=CASE WHEN until<=? THEN excluded.until ELSE until END RETURNING count').bind(key,now+60000,now,now).first<{count:number}>();
 return !!row&&row.count<=limit;
}
async function readBody(req:Request){
 if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new Error('Use a JSON request.');
 const reader=req.body?.getReader();if(!reader)return {};
 let bytes=0;const chunks:Uint8Array[]=[];for(;;){const r=await reader.read();if(r.done)break;bytes+=r.value.byteLength;if(bytes>32768){await reader.cancel();throw new Error('Request is too large.');}chunks.push(r.value);}
 const all=new Uint8Array(bytes);let i=0;for(const chunk of chunks){all.set(chunk,i);i+=chunk.length;}
 const obj=JSON.parse(new TextDecoder().decode(all));if(!obj||typeof obj!=='object'||Array.isArray(obj))throw new Error('Invalid fields.');return obj;
}
export function testSignInEnabled(req:Request, env:Env) {
 return env.OPERATIONS_PILOT==='1' && env.PILOT_SIMULATION==='1' &&
   new URL(req.url).hostname==='gada-cafe-operations-pilot.ovoidaloes256.chatgpt.site' &&
   typeof env.TEST_ROLE_PINS==='string' && env.TEST_ROLE_PINS.length>0;
}
async function login(req:Request,env:AuthEnv,b:Record<string,unknown>){
 const username=loginKey(b.username),credential=b.credential,now=Date.now();
 if(!username||username.length>120||typeof credential!=='string'||!credential||encoder.encode(credential).length>72)return error('Check your login details.',401);
 const testing=testSignInEnabled(req,env) && roles.includes(username as Role);
 const alias: {id:string;hash:string}|undefined=testing?JSON.parse(String(env.TEST_ROLE_PINS))[username]:undefined;
 const account=alias
   ?await env.DB.prepare('SELECT * FROM staff WHERE id=? AND role=? AND auth_version=1').bind(alias.id,username).first<Staff>()
   :await env.DB.prepare('SELECT * FROM staff WHERE username=?').bind(username).first<Staff>();
 if(account?.active&&account.locked_until>now)return error('Login locked. Try again in 15 minutes.',429);
 const ok=await bcrypt.compare(credential,account?.active?(alias?.hash??account.credential_hash):blankHash);
 const step=!alias&&ok&&account?.totp_secret?await totpStep(account.totp_secret,b.code,now):-1;
 if(!account?.active||!ok||(!alias&&(account.role==='owner'||account.totp_secret)&&(step<0||step<=account.last_otp))){
  if(account?.active)await env.DB.batch([
   env.DB.prepare('UPDATE staff SET locked_until=CASE WHEN (CASE WHEN locked_until>0 THEN 0 ELSE failed_attempts END)+1>=5 THEN ? ELSE 0 END, failed_attempts=(CASE WHEN locked_until>0 THEN 0 ELSE failed_attempts END)+1 WHERE id=? AND locked_until<=? AND auth_version=?').bind(now+15*60000,account.id,now,account.auth_version),
   audit(env,req,account,'login_failed','staff',account.id)]);
  return error('Check your login details and authenticator code.',401);
 }
 const token=hex(random()),session=crypto.randomUUID(),expires=now+12*hour;
 const result=await env.DB.batch([
  env.DB.prepare('INSERT INTO staff_sessions(id,staff_id,token_hash,auth_version,created_at,expires_at,device) SELECT ?,id,?,auth_version,?,?,? FROM staff WHERE id=? AND active=1 AND auth_version=? AND locked_until<=? AND (?=1 OR totp_secret IS NULL OR last_otp<?)').bind(session,await hash(token),now,expires,meta(req),account.id,account.auth_version,now,alias?1:0,step),
  env.DB.prepare('UPDATE staff SET failed_attempts=0, locked_until=0,last_otp=MAX(last_otp,?) WHERE id=? AND EXISTS(SELECT 1 FROM staff_sessions WHERE id=?)').bind(step,account.id,session),
  env.DB.prepare("INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,device) SELECT id,name,role,'login','session',?,? FROM staff WHERE id=? AND EXISTS(SELECT 1 FROM staff_sessions WHERE id=?)").bind(session,meta(req),account.id,session),
  env.DB.prepare('DELETE FROM staff_sessions WHERE expires_at<=?').bind(now),
  env.DB.prepare('DELETE FROM auth_rate WHERE until<?').bind(now-hour)
 ]);
 if(!result[0]?.meta?.changes)return error('Sign in again with a fresh code.',401);
 return json({user:{id:account.id,role:account.role,name:account.name},redirect:['manager','owner'].includes(account.role)?'/admin':'/'+account.role},200,{'Set-Cookie':cookie(token,43200)});
}
async function bootstrap(req:Request,env:AuthEnv,b:Record<string,unknown>){
 const secret=env.PILOT_BOOTSTRAP_SECRET;if(!secret||secret.length<32)return error('Not found.',404);
 const supplied=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!digestBytes(encoder.encode(await hash(secret)),encoder.encode(await hash(supplied))))return error('Not authorized.',403);
 if(!Array.isArray(b.staff)||b.staff.length!==5)return error('Provide the five pilot accounts.',400);
 const users=b.staff;
 if(new Set(users.map(s=>s.role)).size!==5 || !users.every(s=>roles.includes(s.role)&&safeText(s.name,80)&&validName(s.role,loginKey(s.username))&&/^[a-z0-9_-]{1,80}$/i.test(s.id)&&/^\$2[aby]\$1[0-2]\$[A-Za-z0-9./]{53}$/.test(s.hash)&&(s.role==='owner'?/^[A-Z2-7]{32}$/.test(s.totpSecret):!s.totpSecret)))return error('Invalid pilot account fields.',400);
 if(await env.DB.prepare('SELECT id FROM staff LIMIT 1').first())return error('Pilot setup is complete.',409);
 try{await env.DB.batch([env.DB.prepare('INSERT INTO staff_bootstrap(id) VALUES(1)'),...users.map(s=>env.DB.prepare('INSERT INTO staff(id,name,username,role,credential_hash,totp_secret) VALUES(?,?,?,?,?,?)').bind(s.id,s.name.trim(),loginKey(s.username),s.role,s.hash,s.totpSecret||null)),audit(env,req,null,'pilot_bootstrapped','staff','pilot',null,{count:users.length})]);}
 catch(e){if(await env.DB.prepare('SELECT id FROM staff_bootstrap WHERE id=1').first())return error('Pilot setup is complete.',409);throw e;}
 return json({ok:true},201);
}
async function staffEdit(req:Request,env:AuthEnv,user:User,b:Record<string,unknown>,id:string|null){
 const target=id?await env.DB.prepare('SELECT * FROM staff WHERE id=?').bind(id).first<Staff>():null;
 if(id&&!target)return error('Staff member not found.',404);
 const role=(b.role??target?.role) as Role, name=b.name??target?.name, username=loginKey(b.username??target?.username),phone=b.phone??target?.phone??'';
 if(!roles.includes(role)||!canManage(user,role)||target&&!canManage(user,target.role))return error('This account requires a different administrator.',403);
 if(!safeText(name,80)||!validName(role,username)||typeof phone!=='string'||(phone!==''&&!/^[6-9]\d{9}$/.test(phone))||b.active!==undefined&&typeof b.active!=='boolean')return error('Check the name, login and mobile number.',400);
 const active=b.active===undefined?(target?.active??1):Number(b.active);
 const changedClass=!!target&&target.role!==role;
 if((!target||changedClass||b.credential!==undefined)&&!validCredential(role,b.credential))return error('Use a 12–72 byte password, a six-digit kitchen PIN, or a four-to-six-digit staff PIN.',400);
 const credential_hash=typeof b.credential==='string'?await bcrypt.hash(b.credential,10):target!.credential_hash;
 const changedSecret=b.credential!==undefined||changedClass;
 const accountId=id||crypto.randomUUID();
 const before=target?{role:target.role,active:!!target.active}:null;
 const after={role,active:!!active,credentialReset:changedSecret,profileUpdated:!!target&&(target.name!==name||target.phone!==phone||target.username!==username)};
 const sql=target?env.DB.prepare('UPDATE staff SET name=?,username=?,role=?,phone=?,active=?,credential_hash=?,auth_version=auth_version+1,failed_attempts=0,locked_until=0,totp_secret=CASE WHEN ? THEN NULL ELSE totp_secret END,pending_secret=NULL WHERE id=? AND auth_version=?').bind(name,username,role,phone,active,credential_hash,Number(changedClass),accountId,target.auth_version):
 env.DB.prepare('INSERT INTO staff(id,name,username,role,phone,active,credential_hash) VALUES(?,?,?,?,?,?,?)').bind(accountId,name,username,role,phone,active,credential_hash);
 try{const result=await env.DB.batch([sql,audit(env,req,user,target?'staff_updated':'staff_created','staff',accountId,before,after)]);if(!result[0]?.meta?.changes)return error('Staff information changed. Refresh before saving.',409);}
 catch(e){if(String(e).toLowerCase().includes('unique'))return error('That login is already in use.',409);throw e;}
 return json({id:accountId,ok:true},target?200:201);
}
export async function authApi(req:Request,env:AuthEnv,user:User|null):Promise<Response|null>{
 const url=new URL(req.url), p=url.pathname.replace(/^\/ops\/api\//,''),m=req.method;
 if(!url.pathname.startsWith('/ops/api/')||!(/^(bootstrap|login|logout|waiter-names|staff(?:\/[\w-]+)?|sessions\/[\w-]+|totp\/(?:setup|verify)|audit)$/.test(p)))return null;
 if(m!=='GET' && req.headers.get('Origin') && req.headers.get('Origin')!==url.origin)return error('Cross-site request rejected.',403);
 if(!await rate(req,env,p==='login'?'login':p==='bootstrap'?'bootstrap':'staff-auth',p==='login'?24:p==='bootstrap'?6:240))return error('Too many requests. Try again in a minute.',429);
 if(p==='waiter-names'&&m==='GET')return json({waiters:(await env.DB.prepare("SELECT name,username FROM staff WHERE role='waiter' AND active=1 ORDER BY name").all()).results});
 let b:Record<string,unknown>={};if(['POST','PATCH','PUT'].includes(m)){try{b=await readBody(req);}catch{return error('Send a valid JSON request.',400);}}
 if(p==='bootstrap'&&m==='POST')return bootstrap(req,env,b);
 if(p==='login'&&m==='POST')return login(req,env,b);
 if(!user)return error('Sign in to continue.',401);
 if(p==='logout'&&m==='POST'){const token=cookieToken(req);if(token)await env.DB.batch([env.DB.prepare('DELETE FROM staff_sessions WHERE token_hash=?').bind(await hash(token)),audit(env,req,user,'logout','staff',user.id)]);return json({ok:true},200,{'Set-Cookie':cookie('',0)});}
 if(p.startsWith('totp/')&&m==='POST'){
  if(!canAdmin(user))return error('Administrator access required.',403);
  const row=await env.DB.prepare('SELECT * FROM staff WHERE id=?').bind(user.id).first<Staff>();
  if(!row||row.totp_secret)return error('Authenticator already enabled.',409);
  if(p==='totp/setup'){const secret=newSecret();await env.DB.batch([env.DB.prepare('UPDATE staff SET pending_secret=?,pending_expires=? WHERE id=? AND totp_secret IS NULL').bind(secret,Date.now()+600000,user.id),audit(env,req,user,'totp_setup_started','staff',user.id)]);return json({secret,uri:'otpauth://totp/'+encodeURIComponent('GADA Cafe:'+row.username)+'?issuer=GADA%20Cafe&secret='+secret});}
  if(!row.pending_secret||row.pending_expires<Date.now())return error('Start authenticator setup again.',400);
  const step=await totpStep(row.pending_secret,b.code);if(step<0)return error('Check the authenticator code.',400);
  await env.DB.batch([env.DB.prepare('UPDATE staff SET totp_secret=pending_secret,pending_secret=NULL,last_otp=?,auth_version=auth_version+1 WHERE id=? AND pending_secret=?').bind(step,user.id,row.pending_secret),audit(env,req,user,'totp_enabled','staff',user.id)]);return json({ok:true});
 }
 if(!canAdmin(user))return error('Administrator access required.',403);
 if(p==='staff'&&m==='GET')return json({staff:(await env.DB.prepare('SELECT '+publicFields+' FROM staff ORDER BY name').all()).results,sessions:(await env.DB.prepare('SELECT x.id,s.id AS staffId,s.name,x.created_at AS createdAt,x.expires_at AS expiresAt,x.device FROM staff_sessions x JOIN staff s ON s.id=x.staff_id AND s.auth_version=x.auth_version WHERE x.expires_at>? AND s.active=1 ORDER BY x.created_at DESC').bind(Date.now()).all()).results});
 if((p==='staff'&&m==='POST')||(p.startsWith('staff/')&&m==='PATCH'))return staffEdit(req,env,user,b,p.includes('/')?p.split('/')[1]:null);
 if(p.startsWith('sessions/')&&m==='DELETE'){const id=p.split('/')[1],target=await env.DB.prepare('SELECT s.id,s.role FROM staff_sessions x JOIN staff s ON x.staff_id=s.id WHERE x.id=?').bind(id).first<User>();if(!target)return error('Session not found.',404);if(user.id!==target.id&&!canManage(user,target.role))return error('Insufficient permission.',403);await env.DB.batch([env.DB.prepare('DELETE FROM staff_sessions WHERE id=?').bind(id),audit(env,req,user,'session_revoked','session',id)]);return json({ok:true});}
 if(p==='audit'&&m==='GET'){const sql:string[]=[],args:string[]=[];for(const [k,col] of [['user','actor_id'],['action','action'],['date','substr(created_at,1,10)']]){const v=url.searchParams.get(k);if(v){sql.push(col+'=?');args.push(v.slice(0,120));}}const limit=Math.min(250,Math.max(1,Number(url.searchParams.get('limit'))||100));return json({events:(await env.DB.prepare('SELECT * FROM audit_log '+(sql.length?'WHERE '+sql.join(' AND '):'')+' ORDER BY id DESC LIMIT ?').bind(...args,limit).all()).results});}
 return error('Method not allowed.',405);
}
export function loginPage(path:string,testing=false):string {
 const portal=path.split('/')[1];const titles:Record<string,string>={admin:'Manager’s desk',kitchen:'Kitchen display',waiter:'Waiter station',rider:'Delivery shift'};
 const admin=portal==='admin';
 return `<main class="gada-signin"><link rel="stylesheet" href="/staff-auth.css"><section><img src="/brand/gada-logo.svg" width="160" height="51" alt="GADA Cafe"><h1>${titles[portal]||'Staff sign-in'}</h1><p>${testing?'Test mode · Enter your role and six-digit PIN.':'Sign in for your shift.'}</p><form id="shift-login" data-test-mode="${testing}" data-portal="${Object.hasOwn(titles,portal)?portal:'admin'}"><div id="waiter-list" class="waiter-list"></div><label>${admin&&!testing?'Email':'Username'}<input required name="username" type="${admin&&!testing?'email':'text'}" autocomplete="username" maxlength="120" autocapitalize="none" spellcheck="false"></label><label>${admin&&!testing?'Password':'PIN'}<input name="credential" type="password" required autocomplete="current-password" ${admin?'maxlength="72"':'inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6"'}></label>${admin&&!testing?'<label>Authenticator code <small>Required for the owner and enrolled managers</small><input type="text" inputmode="numeric" pattern="[0-9]{6}" name="code" maxlength="6" autocomplete="one-time-code"></label>':''}<p id="login-message" role="alert"></p><button class="shift-submit" type="submit">Sign in</button></form></section></main><script src="/staff-auth.js?v=roles" defer></script>`;
}

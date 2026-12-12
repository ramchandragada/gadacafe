import type {Env,User} from './types';

const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}});
type Customer={name:string;phone:string;addresses:string;orderCount:number;lastOrder:string|null;blocked:number;blockReason:string;offersConsent:number;totalSpent:number};
type History={id:string;number:string;channel:string;status:string;total:number;createdAt:string;rating:number|null;comment:string|null};
const parseAddresses=(text:string):unknown[]=>{try{const data=JSON.parse(text);return Array.isArray(data)?data:[];}catch{return [];}};
export async function customersApi(req:Request,env:Env,user:User|null):Promise<Response|null>{
 const url=new URL(req.url);
 if(!url.pathname.startsWith('/ops/api/customers/'))return null;
 if(!user)return reply({error:'Staff sign-in required.'},401);
 if(user.role!=='owner'&&user.role!=='manager')return reply({error:'Manager access required.'},403);
 if(req.method!=='POST')return reply({error:'Use a POST request.'},405);
 if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return reply({error:'Cross-site request rejected.'},403);
 if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))return reply({error:'Send JSON fields.'},415);
 let body:Record<string,unknown>;
 try{const text=await req.text();if(text.length>2048)return reply({error:'Request is too large.'},413);body=JSON.parse(text);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}
 catch{return reply({error:'Send valid JSON fields.'},400);}
 const p=url.pathname;
 if(p==='/ops/api/customers/search'){
  const term=String(body.query??'').trim();if(term.length>100)return reply({error:'Search text is too long.'},400);
  const rows=await env.DB.prepare("SELECT c.name,c.phone,c.addresses,c.order_count orderCount,c.last_order lastOrder,c.blocked,c.block_reason blockReason,c.offers_consent offersConsent,COALESCE((SELECT SUM(total) FROM orders o WHERE o.phone=c.phone AND o.status='closed' AND o.payment_status='paid'),0)/100.0 totalSpent FROM customers c WHERE instr(c.phone,?)>0 OR instr(lower(c.name),lower(?))>0 ORDER BY c.last_order DESC,c.phone LIMIT 100").bind(term,term).all<Customer>();
  return reply({customers:rows.results.map(r=>({...r,addresses:parseAddresses(r.addresses),blocked:!!r.blocked,offersConsent:!!r.offersConsent}))});
 }
 if(p==='/ops/api/customers/history'){
  if(typeof body.phone!=='string'||!/^[6-9]\d{9}$/.test(body.phone))return reply({error:'Enter a 10-digit Indian mobile number.'},400);
  const before=body.before===undefined?Number.MAX_SAFE_INTEGER:Number(body.before);if(!Number.isSafeInteger(before)||before<1)return reply({error:'Invalid page cursor.'},400);
  const rows=await env.DB.prepare('SELECT o.seq,o.id,o.number,o.channel,o.status,o.total/100.0 total,o.created_at createdAt,f.rating,f.comment FROM orders o LEFT JOIN order_feedback f ON f.order_id=o.id WHERE o.phone=? AND o.seq<? ORDER BY o.seq DESC LIMIT 51').bind(body.phone,before).all<History & {seq:number}>();
  return reply({orders:rows.results.slice(0,50),next:rows.results.length>50?rows.results[49].seq:null});
 }
 if(p==='/ops/api/customers/block'){
  const {phone,blocked,reason}=body;
  if(typeof phone!=='string'||!/^[6-9]\d{9}$/.test(phone)||typeof blocked!=='boolean'||typeof reason!=='string'||reason.trim().length<2||reason.trim().length>250)return reply({error:'Enter a 10-digit Indian mobile number and a reason (2–250 characters).'},400);
  const current=await env.DB.prepare('SELECT blocked,block_reason FROM customers WHERE phone=?').bind(phone).first<{blocked:number;block_reason:string}>();
  if(!current&&!blocked)return reply({error:'Customer not found.'},404);
  if(current&&Boolean(current.blocked)===blocked&&current.block_reason===reason.trim())return reply({ok:true});
  const change=current?env.DB.prepare('UPDATE customers SET blocked=?,block_reason=? WHERE phone=? AND blocked=? AND block_reason=?').bind(Number(blocked),reason.trim(),phone,current.blocked,current.block_reason):env.DB.prepare("INSERT INTO customers(phone,name,blocked,block_reason) VALUES(?,'',1,?) ON CONFLICT(phone) DO NOTHING").bind(phone,reason.trim());
  // Only the internal row ID and flag reach the audit log. Reasons may contain customer details.
  const audit=env.DB.prepare("INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json,device) SELECT ?,?,?,?,'customer',CAST(rowid AS TEXT),?,?,? FROM customers WHERE phone=? AND changes()=1").bind(user.id,user.name,user.role,blocked?'customer.block':'customer.unblock',JSON.stringify({blocked:Boolean(current?.blocked)}),JSON.stringify({blocked}),req.headers.get('user-agent')?.slice(0,150)||'staff',phone);
  const [result]=await env.DB.batch([change,audit]);
  return result.meta.changes?reply({ok:true}):reply({error:'Customer status changed. Refresh and try again.'},409);
 }
 return reply({error:'Unknown customer operation.'},404);
}

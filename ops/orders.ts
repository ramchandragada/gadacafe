import { getCatalog, priceLine, isDeliveryOpen, catalogGuard, getSettings } from './catalog';
import type { Env, User, Statement } from './types';

type RoleUser = User | null;
type Body = Record<string, unknown>;
type Line = ReturnType<typeof priceLine> & {id:string;note:string;seat:string};
type Catalog = Awaited<ReturnType<typeof getCatalog>>;
type Settings = Catalog['settings'];
type Row = {
  id:string; number:string; token:string; channel:string; status:string; name:string; phone:string;
  address:string; distance_km:number;table_id:string|null;table_number:string|null;guests:number;
  waiter_id:string|null;waiter_name:string|null;rider_id:string|null;rider_name:string|null;rider_phone:string|null;
  subtotal:number;discount:number;packaging:number;delivery_fee:number;taxable:number;cgst:number;sgst:number;round_off:number;total:number;
  payment_mode:string;payment_status:string;tax_mode:string;pricing_rules:string;notes:string;scheduled_at:string|null;
  eta_minutes:number;created_at:string;updated_at:string;version:number;request_hash:string;cancel_reason:string|null;invoice_number:string|null;item_count:number;
};
type ItemRow={id:string;order_id:string;item_id:string;name:string;variant_id:string|null;variant:string;modifiers:string;category_id:string;station:string;quantity:number;unit_price:number;line_total:number;note:string;seat:string;kot_id:string|null;status:string;void_reason:string};
type PaymentRow={id:string;mode:string;amount:number;utr:string;collected_by:string;verified_by:string|null;created_at:string;verified_at:string|null};
type Actor={id:string|null;name:string;role:string;device:string};
type Rules={taxMode:string;packagingCharge:number;packagingMode:string;upiVpa:string;upiPayeeName:string};
const terminal=['closed','cancelled','rejected','merged'];
const manager=(user:RoleUser)=>!!user && ['owner','manager'].includes(user.role);
const object=(x:unknown):Body=>x && typeof x==='object'&&!Array.isArray(x)?x as Body:{};
const str=(x:unknown,max=200)=>typeof x==='string'?x.trim().slice(0,max):'';
const now=()=>new Date().toISOString();
const uuid=()=>crypto.randomUUID();
const money=(x:number)=>Math.round((x+Number.EPSILON)*100);
const rupees=(x:number)=>x/100;
const stmt=(env:Env,sql:string,...args:(string|number|null)[])=>env.DB.prepare(sql).bind(...args);
const all=async<T>(env:Env,sql:string,...args:(string|number|null)[]) => (await stmt(env,sql,...args).all<T>()).results;
const first=<T>(env:Env,sql:string,...args:(string|number|null)[])=>stmt(env,sql,...args).first<T>();
const hash=async(value:string)=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('');
function canonical(data:unknown):string {
 if(Array.isArray(data))return '['+data.map(canonical).join(',')+']';
 if(data&&typeof data==='object')return '{'+Object.keys(data).sort().map(k=>JSON.stringify(k)+':'+canonical(object(data)[k])).join(',')+'}';
 return JSON.stringify(data);
}
class OrderError extends Error {constructor(public status:number,message:string,public extra:Body={}){super(message);}}
function fail(status:number,msg:string,extra?:Body):never{throw new OrderError(status,msg,extra);}
function requireRole(user:RoleUser,...roles:string[]):User {
 if(!user)fail(401,'Please sign in.');
 if(!roles.includes(user.role))fail(403,'Your role cannot perform this action.');
 return user;
}
const response=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const audit=(env:Env,a:Actor,action:string,entity:string,id:string,before:unknown,after:unknown)=>stmt(env,'INSERT INTO audit_log(actor_id,actor_name,role,action,entity_type,entity_id,before_json,after_json,device) VALUES(?,?,?,?,?,?,?,?,?)',a.id,a.name,a.role,action,entity,id,before===null?null:JSON.stringify(before),after===null?null:JSON.stringify(after),a.device);
const guard=(env:Env,test:string,...args:(string|number|null)[])=>stmt(env,'INSERT INTO order_guards(value) SELECT 0 WHERE NOT ('+test+')',...args);
const guardVersion=(env:Env,r:Row)=>guard(env,'EXISTS(SELECT 1 FROM orders WHERE id=? AND version=?)',r.id,r.version);
const timeline=(env:Env,id:string,status:string,actor:string,reason='')=>stmt(env,'INSERT INTO order_timeline(order_id,status,at,actor,reason) VALUES(?,?,?,?,?)',id,status,now(),actor,reason);
const condition=(x:unknown,msg:string)=>{if(!x)fail(400,msg);};
function validKey(x:unknown){if(typeof x!=='string'||!/^[a-zA-Z0-9_-]{16,128}$/.test(x))fail(400,'Refresh the action and try again.');return x;}
export function distanceKm(a:number,b:number,c:number,d:number){
 const rad=(n:number)=>n*Math.PI/180;
 const h=Math.sin(rad(c-a)/2)**2+Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;
 return 6371*2*Math.asin(Math.sqrt(Math.min(1,h)));
}
export function priceTotals(subtotal:number,quantity:number,channel:string,rules:Rules,deliveryFee=0,discount=0){
 const packaging=channel==='dine-in'||quantity===0?0:money(rules.packagingCharge)*(rules.packagingMode==='per_item'?quantity:1);
 const taxable=Math.max(0,subtotal-discount+packaging+deliveryFee);
 const cgst=rules.taxMode==='A'?Math.round(taxable*.025):0,sgst=cgst;
 const unrounded=taxable+cgst+sgst, total=Math.round(unrounded/100)*100;
 return {subtotal,discount,packaging,deliveryFee,taxable,cgst,sgst,roundOff:total-unrounded,total};
}
const publicTotals=(t:ReturnType<typeof priceTotals>)=>({subtotal:rupees(t.subtotal),discount:rupees(t.discount),packaging:rupees(t.packaging),deliveryFee:rupees(t.deliveryFee),taxable:rupees(t.taxable),cgst:rupees(t.cgst),sgst:rupees(t.sgst),roundOff:rupees(t.roundOff),total:rupees(t.total)});
function linesFor(catalog:Catalog,raw:unknown,empty=false):Line[]{
 if(!Array.isArray(raw)||(!raw.length&&!empty)||raw.length>75)fail(400,'Choose between 1 and 75 menu lines.');
 return raw.map(input=>{
  const x=object(input);
  if(!Number.isInteger(x.quantity)||Number(x.quantity)<1||Number(x.quantity)>99)fail(400,'Choose a quantity between 1 and 99.');
  if(x.modifierIds!==undefined&&(!Array.isArray(x.modifierIds)||x.modifierIds.some(v=>typeof v!=='string')))fail(400,'Choose valid modifiers.');
  try {
   const line=priceLine(catalog,{itemId:str(x.itemId),variantId:str(x.variantId)||null,modifierIds:(x.modifierIds||[]) as string[],quantity:Number(x.quantity)});
   return {...line,id:uuid(),note:str(x.note,240),seat:str(String(x.seat??''),12)};
  }catch(e){fail(409,e instanceof Error?e.message:'A menu item changed. Check your cart.');}
 });
}
function rulesFor(s:Settings):Rules{return {taxMode:s.taxMode,packagingCharge:s.packagingCharge,packagingMode:s.packagingMode,upiVpa:s.upiVpa||'',upiPayeeName:s.upiPayeeName||'GADA Cafe'};}
function quoteItems(lines:Line[]){return lines.map(l=>({itemId:l.itemId,name:l.name,variantId:l.variantId||null,variant:l.variantLabel||'',modifiers:l.modifiers.map(m=>m.label),modifierIds:l.modifiers.map(m=>m.id),quantity:l.quantity,unitPrice:l.unitPrice,lineTotal:l.lineTotal,station:l.station,note:l.note,seat:l.seat}));}
async function getQuote(env:Env,body:Body,user:RoleUser){
 const channel=str(body.channel);const staffOrder=manager(user)||user?.role==='waiter';
 if(!['delivery','takeaway','dine-in','swiggy','zomato'].includes(channel))fail(400,'Choose an order type.');
 if(channel==='dine-in'&&!staffOrder)fail(403,'A waiter must open a table.');
 if(['swiggy','zomato'].includes(channel)&&!manager(user))fail(403,'Manual entry is restricted to the counter.');
 const catalog=await getCatalog(env),s=catalog.settings,rules=rulesFor(s);
 if(!staffOrder&&(!s.onlineOrderingEnabled||!s.acceptingOrders))fail(409,'Online orders are paused. Please call the cafe.');
 const scheduledAt=str(body.scheduledAt);
 if(scheduledAt){
  const scheduled=new Date(scheduledAt),local=(ms:number)=>new Date(ms+19800000).toISOString();
  condition(Number.isFinite(scheduled.getTime())&&scheduled.getTime()>Date.now()&&local(scheduled.getTime()).slice(0,10)===local(Date.now()).slice(0,10)&&[0,30].includes(new Date(scheduled.getTime()+19800000).getUTCMinutes())&&scheduled.getUTCSeconds()===0,'Select a future half-hour slot today in Solapur.');
 }
 const lines=linesFor(catalog,body.items??[],channel==='dine-in');
 const subtotal=lines.reduce((sum,l)=>sum+money(l.lineTotal),0),qty=lines.reduce((sum,l)=>sum+l.quantity,0);
 let km=0,fee=0;
 if(channel==='delivery'){
  if(!isDeliveryOpen(s,new Date(scheduledAt||Date.now())))fail(409,'Delivery is closed at this time. Please choose pickup.');
  const addr=object(body.address);const lat=addr.lat,lng=addr.lng;
  if(typeof s.shopLatitude!=='number'||typeof s.shopLongitude!=='number')fail(409,'Delivery location is being set up. Please choose pickup.');
  if(typeof lat!=='number'||typeof lng!=='number'||!Number.isFinite(lat)||!Number.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180)fail(400,'Choose the delivery location so we can calculate distance, or select pickup.');
  km=distanceKm(s.shopLatitude,s.shopLongitude,lat,lng);
  if(km>s.deliveryRadiusKm)fail(422,'This address is outside our delivery area. Takeaway is available.');
  const slab=[...s.deliveryFeeSlabs].sort((a,b)=>a.upToKm-b.upToKm).find(x=>km<=x.upToKm);
  if(!slab)fail(422,'Delivery is unavailable at this distance. Choose takeaway.');
  fee=money(slab.fee);
  if(subtotal<money(s.minOrderValue))fail(422,'Add ₹'+rupees(money(s.minOrderValue)-subtotal)+' more for delivery.');
 }
 const totals=priceTotals(subtotal,qty,channel,rules,fee);
 const eta=Math.max(0,...lines.map(l=>Number((s.prepTimeTargets as Record<string,number>)[l.categoryId]??10)))+Math.ceil(km*s.travelMinutesPerKm);
 const quote={...publicTotals(totals),items:quoteItems(lines),distanceKm:Math.round(km*100)/100,etaMinutes:eta,taxMode:rules.taxMode};
 return {lines,rules,totals,settings:s,revision:catalog.revision,quote:{...quote,hash:await hash(canonical({channel,...quote}))}};
}
const joinRows=`SELECT o.*,t.number table_number,w.name waiter_name,r.name rider_name,r.phone rider_phone,
 (SELECT SUM(quantity) FROM order_items WHERE order_id=o.id AND status!='voided') item_count,
 CASE WHEN i.serial IS NOT NULL THEN printf('GC/%d-%02d/%06d',i.year,(i.year+1)%100,i.serial) END invoice_number
 FROM orders o LEFT JOIN dining_tables t ON t.id=o.table_id LEFT JOIN staff w ON w.id=o.waiter_id LEFT JOIN staff r ON r.id=o.rider_id LEFT JOIN invoices i ON i.order_id=o.id`;
const findOrder=async(env:Env,id:string,token=false)=> await first<Row>(env,joinRows+(token?' WHERE o.token=?':' WHERE o.id=?'),id)||fail(404,'Order not found.');
function scope(r:Row,user:RoleUser,detail=false){
 requireRole(user,'owner','manager','kitchen','waiter','rider');
 if(user?.role==='rider'&&r.rider_id!==user.id)fail(403,'This delivery is assigned to another rider.');
 if(user?.role==='waiter'&&(r.channel!=='dine-in'||(!detail&&r.waiter_id!==user.id)))fail(403,'This is not your table.');
}
function orderData(r:Row,publicView=false){
 const rules=JSON.parse(r.pricing_rules) as Rules;
 const amt=rupees(r.total).toFixed(2),payee=encodeURIComponent(rules.upiPayeeName||'GADA Cafe');
 const upiUrl=rules.upiVpa?'upi://pay?pa='+encodeURIComponent(rules.upiVpa)+'&pn='+payee+'&am='+amt+'&cu=INR&tn='+encodeURIComponent('Order '+r.number):'';
 return {id:r.id,number:r.number,token:r.token,status:r.status,channel:r.channel,cancellationReason:r.cancel_reason||'',...(!publicView?{name:r.name,phone:r.phone,address:JSON.parse(r.address),notes:r.notes,waiterId:r.waiter_id,riderId:r.rider_id}:{}),tableId:r.table_id,tableNumber:r.table_number,guests:r.guests,waiterName:r.waiter_name,riderName:r.status==='out_for_delivery'||!publicView?r.rider_name?.split(' ')[0]||'':'',riderPhone:r.status==='out_for_delivery'||!publicView?r.rider_phone||'':'',subtotal:rupees(r.subtotal),discount:rupees(r.discount),packaging:rupees(r.packaging),deliveryFee:rupees(r.delivery_fee),taxable:rupees(r.taxable),cgst:rupees(r.cgst),sgst:rupees(r.sgst),roundOff:rupees(r.round_off),total:rupees(r.total),taxMode:r.tax_mode,paymentMode:r.payment_mode,paymentStatus:r.payment_status,createdAt:r.created_at,updatedAt:r.updated_at,scheduledAt:r.scheduled_at,etaMinutes:r.eta_minutes,distanceKm:r.distance_km,invoiceNumber:r.invoice_number,upiUrl,itemCount:r.item_count||0};
}
function itemData(i:ItemRow){return {id:i.id,itemId:i.item_id,name:i.name,variantId:i.variant_id,variant:i.variant,modifiers:(JSON.parse(i.modifiers) as {label:string}[]).map(m=>m.label),quantity:i.quantity,unitPrice:rupees(i.unit_price),lineTotal:rupees(i.line_total),note:i.note,seat:i.seat,kotId:i.kot_id,status:i.status,station:i.station,categoryId:i.category_id,voidReason:i.void_reason};}
async function detail(env:Env,r:Row,publicView=false){
 const [items,events,payments,fb]=await Promise.all([all<ItemRow>(env,'SELECT * FROM order_items WHERE order_id=? ORDER BY rowid',r.id),all<{status:string;at:string;actor:string;reason:string}>(env,'SELECT status,at,actor,reason FROM order_timeline WHERE order_id=? ORDER BY seq',r.id),all<PaymentRow>(env,'SELECT * FROM payments WHERE order_id=? ORDER BY created_at',r.id),first<{rating:number;comment:string}>(env,'SELECT rating,comment FROM order_feedback WHERE order_id=?',r.id)]);
 return {...orderData(r,publicView),items:items.map(itemData),timeline:publicView?events.map(e=>({status:e.status,at:e.at,actor:'',reason:''})):events,payments:payments.map(p=>({mode:p.mode,amount:rupees(p.amount),...(!publicView?{utr:p.utr,collectedBy:p.collected_by,verifiedBy:p.verified_by}:{}),createdAt:p.created_at})),feedback:fb};
}
function attachLines(env:Env,id:string,lines:Line[],ticket:boolean,actor:string):Statement[]{
 const result:Statement[]=[],stations=new Map<string,string>();
 for(const l of lines){
  if(ticket&&!stations.has(l.station)){
   const k=uuid();stations.set(l.station,k);result.push(stmt(env,'INSERT INTO kots(id,order_id,station,created_by,created_at) VALUES(?,?,?,?,?)',k,id,l.station,actor,now()));
  }
  result.push(stmt(env,'INSERT INTO order_items(id,order_id,item_id,name,variant_id,variant,modifiers,category_id,station,quantity,unit_price,line_total,note,seat,kot_id,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',l.id,id,l.itemId,l.name,l.variantId||null,l.variantLabel||'',JSON.stringify(l.modifiers),l.categoryId,l.station,l.quantity,money(l.unitPrice),money(l.lineTotal),l.note,l.seat,stations.get(l.station)||null,now()));
 }
 return result;
}
async function ticketExisting(env:Env,r:Row,a:Actor){
 const stations=await all<{station:string}>(env,"SELECT DISTINCT station FROM order_items WHERE order_id=? AND kot_id IS NULL AND status!='voided'",r.id);
 return stations.flatMap(({station})=>{const k=uuid();return [stmt(env,'INSERT INTO kots(id,order_id,station,created_by,created_at) VALUES(?,?,?,?,?)',k,r.id,station,a.name,now()),stmt(env,"UPDATE order_items SET kot_id=? WHERE order_id=? AND station=? AND kot_id IS NULL AND status!='voided'",k,r.id,station)];});
}
async function place(env:Env,body:Body,user:RoleUser,a:Actor){
 if(body.website)fail(400,'Please contact the cafe to order.');
 if(user&&!manager(user)&&user.role!=='waiter')fail(403,'Your role cannot place staff orders.');
 if(user?.role==='waiter'&&body.channel!=='dine-in')fail(403,'Waiters can open dine-in tables.');
 const key=validKey(body.idempotencyKey),fingerprint=await hash(canonical({...body,quoteHash:undefined,actor:a.id})),existing=await first<Row>(env,joinRows+' WHERE o.request_key=?',key);
 const replay=async(row:Row)=>{if(row.request_hash!==fingerprint)fail(409,'This action key belongs to a different request.');return response({order:await detail(env,row,!user)});};
 if(existing)return replay(existing);
 const q=await getQuote(env,body,user),{rules,totals:t}=q,channel=str(body.channel);
 if((!user||body.quoteHash)&&body.quoteHash!==q.quote.hash)fail(409,'Prices or order details have changed. Review the bill and confirm.',{quote:q.quote});
 const isTable=channel==='dine-in',phone=str(body.phone,20),name=str(body.name,80),addressInput=object(body.address);
 if(!isTable){condition(name.length>0,'Enter the customer name.');condition(/^[6-9]\d{9}$/.test(phone),'Enter a valid 10-digit Indian mobile number.');}
 const address={house:str(addressInput.house,150),building:str(addressInput.building,150),area:str(addressInput.area,150),landmark:str(addressInput.landmark,150),pincode:str(addressInput.pincode,10),lat:addressInput.lat??null,lng:addressInput.lng??null};
 if(channel==='delivery'){condition((address.house||address.building)&&address.area&&/^[1-9]\d{5}$/.test(address.pincode),'Enter a house or building, area and 6-digit pincode.');}
 const mode=str(body.paymentMode)||'cash';condition(['cash','upi'].includes(mode),'Choose cash or UPI.');
 if(!user&&mode==='upi'&&!rules.upiVpa)fail(409,'UPI is unavailable. Choose cash or contact the cafe.');
 const tableId=isTable?str(String(body.tableId??'')):null,guests=isTable?Number(body.guests):0;
 if(isTable){const table=await first<{seats:number;status:string}>(env,'SELECT seats,status FROM dining_tables WHERE id=?',tableId);if(!table||table.status!=='free')fail(409,'This table is unavailable.');condition(Number.isInteger(guests)&&guests>=1&&guests<=table.seats,'Guest count exceeds this table’s capacity.');}
 const customer=phone?await first<{blocked:number;order_count:number}>(env,'SELECT blocked,order_count FROM customers WHERE phone=?',phone):null;
 if(customer?.blocked)fail(403,'Please call the cafe to order.');
 if(!user&&mode==='cash'&&(!customer || !(await first(env,"SELECT 1 FROM orders WHERE phone=? AND status='closed' LIMIT 1",phone)))&&t.total>money(q.settings.firstTimeCodCap))fail(422,'For a first cash order of this value, please call the cafe.');
 const id=uuid(),token=uuid().replaceAll('-','')+uuid().replaceAll('-',''),status=isTable?(q.lines.length?'kot_sent':'open'):'placed',created=now();
 const inserts:Statement[]=[catalogGuard(env,q.revision)];
 if(phone&&!user)inserts.push(guard(env,"NOT EXISTS(SELECT 1 FROM customers WHERE phone=? AND blocked=1) AND (EXISTS(SELECT 1 FROM orders WHERE phone=? AND status='closed') OR (SELECT COUNT(*) FROM orders WHERE phone=? AND status NOT IN('closed','cancelled','rejected','merged'))<2)",phone,phone,phone));
 if(isTable)inserts.push(guard(env,"EXISTS(SELECT 1 FROM dining_tables WHERE id=? AND status='free' AND order_id IS NULL)",tableId));
 inserts.push(stmt(env,`INSERT INTO orders(id,token,request_key,request_hash,channel,status,name,phone,address,distance_km,table_id,guests,waiter_id,subtotal,discount,packaging,delivery_fee,taxable,cgst,sgst,round_off,total,tax_mode,pricing_rules,payment_mode,notes,scheduled_at,eta_minutes,created_at,updated_at) VALUES(${Array(30).fill('?').join(',')})`,id,token,key,fingerprint,channel,status,name||'Table '+tableId,phone,JSON.stringify(address),q.quote.distanceKm,tableId,guests,isTable?a.id:null,t.subtotal,t.discount,t.packaging,t.deliveryFee,t.taxable,t.cgst,t.sgst,t.roundOff,t.total,rules.taxMode,JSON.stringify(rules),mode,str(body.notes,600),str(body.scheduledAt)||null,q.quote.etaMinutes,created,created));
 if(phone)inserts.push(stmt(env,`INSERT INTO customers(phone,name,addresses,order_count,last_order,offers_consent) VALUES(?,?,?,1,?,?) ON CONFLICT(phone) DO UPDATE SET name=excluded.name,order_count=customers.order_count+1,last_order=excluded.last_order,offers_consent=MAX(customers.offers_consent,excluded.offers_consent),addresses=CASE WHEN excluded.addresses='[]' THEN customers.addresses WHEN NOT EXISTS(SELECT 1 FROM json_each(customers.addresses) WHERE json(value)=json(json_extract(excluded.addresses,'$[0]'))) THEN json_insert(customers.addresses,'$[#]',json_extract(excluded.addresses,'$[0]')) ELSE customers.addresses END`,phone,name,JSON.stringify(channel==='delivery'?[address]:[]),created,body.offersConsent===true?1:0));
 if(isTable)inserts.push(stmt(env,"UPDATE dining_tables SET status='occupied',order_id=? WHERE id=?",id,tableId));
 inserts.push(...attachLines(env,id,q.lines,isTable,a.name),timeline(env,id,status,a.name),audit(env,a,'order.create','order',id,null,{status,channel,total:rupees(t.total)}));
 try{await env.DB.batch(inserts);}catch(e){const duplicate=await first<Row>(env,joinRows+' WHERE o.request_key=?',key);if(duplicate)return replay(duplicate);throw e;}
 return response({order:await detail(env,await findOrder(env,id),!user)},201);
}
function modifyTotals(env:Env,r:Row,subtotal:number,qty:number,discount=r.discount){
 const t=priceTotals(subtotal,qty,r.channel,JSON.parse(r.pricing_rules) as Rules,r.delivery_fee,Math.min(discount,subtotal));
 return stmt(env,'UPDATE orders SET subtotal=?,discount=?,packaging=?,taxable=?,cgst=?,sgst=?,round_off=?,total=? WHERE id=?',t.subtotal,t.discount,t.packaging,t.taxable,t.cgst,t.sgst,t.roundOff,t.total,r.id);
}
const touch=(env:Env,r:Row)=>stmt(env,'UPDATE orders SET updated_at=?,version=version+1 WHERE id=?',now(),r.id);
const setStatus=(env:Env,r:Row,status:string)=>stmt(env,'UPDATE orders SET status=? WHERE id=?',status,r.id);
function invoiceStatements(env:Env,r:Row){
 const local=new Date(Date.now()+19800000),fy=local.getUTCFullYear()-(local.getUTCMonth()<3?1:0);
 return [stmt(env,'INSERT INTO invoice_sequences(year,last_number) SELECT ?,1 WHERE NOT EXISTS(SELECT 1 FROM invoices WHERE order_id=?) ON CONFLICT(year) DO UPDATE SET last_number=last_number+1',fy,r.id),stmt(env,'INSERT OR IGNORE INTO invoices(order_id,year,serial,created_at) SELECT ?,year,last_number,? FROM invoice_sequences WHERE year=?',r.id,now(),fy)];
}
export function transitionAllowed(channel:string,from:string,to:string){
 if(to==='rejected')return from==='placed';
 if(to==='cancelled')return ['placed','open','kot_sent','accepted','preparing','ready','bill_requested'].includes(from);
 const states=channel==='dine-in'?['open','kot_sent','bill_requested','closed']:channel==='delivery'?['placed','accepted','preparing','ready','out_for_delivery','delivered','closed']:['placed','accepted','preparing','ready','picked_up','closed'];
 return states.includes(from)&&states.indexOf(to)===states.indexOf(from)+1;
}
async function mutate(env:Env,r:Row,body:Body,user:RoleUser,a:Actor,byToken=false){
 const action=str(body.action),key=body.idempotencyKey?validKey(body.idempotencyKey):null;
 const fingerprint=await hash(canonical({order:r.id,body,actor:a.id}));
 if(!byToken)scope(r,user);
 const replay=async()=>{if(!key)return false;const found=await first<{fingerprint:string}>(env,'SELECT fingerprint FROM order_mutations WHERE key=?',key);if(found&&found.fingerprint!==fingerprint)fail(409,'This action key was already used.');return !!found;};
 if(await replay())return response({order:await detail(env,await findOrder(env,r.id),byToken)});
 const statements:Statement[]=[guardVersion(env,r)],reason=str(body.reason,300), old=r.status;
 let after:Body={action},newStatus=r.status;
 const items=await all<ItemRow>(env,'SELECT * FROM order_items WHERE order_id=?',r.id),active=items.filter(i=>i.status!=='voided');
 const mutable=!terminal.includes(old)&&r.payment_status==='unpaid';
 if(byToken){
  if(action==='feedback'){
   if(!['delivered','picked_up','closed'].includes(old))fail(409,'Feedback opens after fulfilment.');
   const rating=Number(body.rating);condition(Number.isInteger(rating)&&rating>=1&&rating<=5,'Choose a rating between 1 and 5.');
   statements.push(stmt(env,'INSERT INTO order_feedback VALUES(?,?,?,?) ON CONFLICT(order_id) DO UPDATE SET rating=excluded.rating,comment=excluded.comment,created_at=excluded.created_at',r.id,rating,str(body.comment,1000),now()));after={rating};
  }else if(action==='cancel'&&old==='placed'){condition(reason,'Enter a cancellation reason.');newStatus='cancelled';}
  else fail(403,'This customer action is unavailable.');
 }else if(action==='status'){
  const dest=str(body.status);if(dest==='closed')fail(409,'Settle the bill to close this order.');
  if(user?.role==='rider'){if(!['out_for_delivery','delivered'].includes(dest))fail(403,'Riders can update delivery progress only.');}
  else if(user?.role==='waiter'){if(dest!=='bill_requested')fail(403,'This action requires a manager.');}
  else requireRole(user,'owner','manager');
  if(!transitionAllowed(r.channel,old,dest)&&!(r.channel==='dine-in'&&old==='open'&&dest==='bill_requested'&&active.length))fail(409,'This status change is unavailable.');
  if(dest==='out_for_delivery'&&!r.rider_id)fail(409,'Assign a rider before dispatch.');
  if(['cancelled','rejected'].includes(dest)){
   if(!mutable)fail(409,'This payment must be resolved before cancellation.');
   condition(reason,'A reason is required.');
  }
  if(dest==='accepted'){statements.push(...await ticketExisting(env,r,a));if(body.prepMinutes!==undefined){const minutes=Number(body.prepMinutes);condition(Number.isInteger(minutes)&&minutes>=1&&minutes<=360,'Enter 1–360 minutes.');statements.push(stmt(env,'UPDATE orders SET eta_minutes=? WHERE id=?',minutes,r.id));}}
  if(dest==='preparing'||dest==='ready')statements.push(stmt(env,`UPDATE order_items SET status=?,updated_at=? WHERE order_id=? AND status IN ('queued','preparing')`,dest,now(),r.id));
  if(dest==='bill_requested'&&active.some(i=>['queued','preparing'].includes(i.status)))fail(409,'Wait for the kitchen to finish before requesting the bill.');
  if(dest==='bill_requested'){if(!active.length)fail(409,'Add an item before requesting the bill.');statements.push(stmt(env,"UPDATE dining_tables SET status='bill_requested' WHERE order_id=?",r.id),...invoiceStatements(env,r));}
  newStatus=dest;
 }else if(action==='assign'){
  requireRole(user,'owner','manager');if(r.channel!=='delivery'||!['accepted','preparing','ready'].includes(old))fail(409,'Only active deliveries can be assigned.');
  const rider=str(body.riderId);if(!await first(env,"SELECT 1 FROM staff WHERE id=? AND role='rider' AND active=1",rider))fail(400,'Select an active rider.');
  statements.push(stmt(env,'UPDATE orders SET rider_id=? WHERE id=?',rider,r.id));after={riderId:rider};
 }else if(action==='add'||action==='edit'){
  requireRole(user,'owner','manager','waiter');if(!mutable||(r.channel==='dine-in'?!['open','kot_sent'].includes(old):!['placed','accepted'].includes(old)))fail(409,'This order is locked for item changes.');
  if(!key)fail(400,'An action key is required.');
  const catalog=await getCatalog(env),lines=linesFor(catalog,body.items);statements.push(catalogGuard(env,catalog.revision));
  let keep=active;
  if(action==='edit'){
   if(active.some(i=>i.status!=='queued')||r.channel==='dine-in'&&active.some(i=>i.kot_id))fail(409,'Sent items are locked. Add a new ticket or request a void.');
   statements.push(stmt(env,"UPDATE order_items SET status='voided',void_reason='Order edited',updated_at=? WHERE order_id=? AND status='queued'",now(),r.id));keep=[];
  }
  const added=lines.reduce((sum,l)=>sum+money(l.lineTotal),0),qty=lines.reduce((sum,l)=>sum+l.quantity,0);
  statements.push(...attachLines(env,r.id,lines,r.channel==='dine-in'||old==='accepted',a.name),modifyTotals(env,r,keep.reduce((s,i)=>s+i.line_total,0)+added,keep.reduce((s,i)=>s+i.quantity,0)+qty));
  if(r.channel==='dine-in')newStatus='kot_sent';after={items:quoteItems(lines)};
 }else if(action==='void'||action==='serve'){
  requireRole(user,'owner','manager','waiter');const item=active.find(i=>i.id===body.itemId);if(!item||!mutable)fail(409,'This item cannot be updated.');
  if(action==='void'){
   condition(reason,'Enter a void reason.');
   if(item.status!=='queued'&&!manager(user))fail(403,'A manager must authorise a void after cooking starts.');
   if(!['placed','accepted','preparing','open','kot_sent'].includes(old))fail(409,'This order is locked for item changes.');
   const remaining=active.filter(i=>i.id!==item.id);statements.push(stmt(env,"UPDATE order_items SET status='voided',void_reason=?,updated_at=? WHERE id=?",reason,now(),item.id),modifyTotals(env,r,remaining.reduce((s,i)=>s+i.line_total,0),remaining.reduce((s,i)=>s+i.quantity,0)));
   if(r.channel!=='dine-in'&&old==='preparing'&&remaining.length&&remaining.every(i=>i.status==='ready'))newStatus='ready';
  }else{if(r.channel!=='dine-in'||item.status!=='ready')fail(409,'Only ready dine-in items can be served.');statements.push(stmt(env,"UPDATE order_items SET status='served',updated_at=? WHERE id=?",now(),item.id));}
  after={itemId:item.id,previous:item.status,status:action==='void'?'voided':'served',reason};
 }else if(action==='discount'){
  requireRole(user,'owner','manager');if(!mutable||r.invoice_number)fail(409,'This bill is locked.');
  condition(reason,'Enter a discount reason.');const amount=Number(body.amount);condition(Number.isFinite(amount)&&amount>=0&&money(amount)<=r.subtotal,'Enter a valid discount.');
  const settings=(await getCatalog(env)).settings;
  if(user?.role==='manager'&&money(amount)>r.subtotal*settings.managerDiscountLimit/100)fail(403,'Discount exceeds the manager limit.');
  statements.push(modifyTotals(env,r,r.subtotal,active.reduce((s,i)=>s+i.quantity,0),money(amount)));after={discount:amount,reason};
 }else if(action==='transfer'){
  requireRole(user,'owner','manager');if(r.channel!=='dine-in'||!mutable)fail(409,'Only an open table can transfer.');
  const to=str(String(body.tableId??''));statements.push(guard(env,"EXISTS(SELECT 1 FROM dining_tables WHERE id=? AND status='free' AND seats>=?)",to,r.guests),stmt(env,"UPDATE dining_tables SET status='free',order_id=NULL WHERE order_id=?",r.id),stmt(env,'UPDATE orders SET table_id=? WHERE id=?',to,r.id),stmt(env,'UPDATE dining_tables SET order_id=?,status=? WHERE id=?',r.id,old==='bill_requested'?'bill_requested':'occupied',to));after={tableId:to};
 }else if(action==='split'){
  requireRole(user,'owner','manager','waiter');
  if(r.channel!=='dine-in'||!mutable||!active.length)fail(409,'Choose an open dine-in bill.');
  let weights:number[];
  if(body.groups!==undefined){
   if(!Array.isArray(body.groups)||body.groups.length<2||body.groups.length>30||body.groups.some(g=>!Array.isArray(g)||!g.length))fail(400,'Choose items for each guest.');
   const used=new Set<string>();
   weights=body.groups.map(group=>(group as unknown[]).reduce<number>((sum,id)=>{
    const item=active.find(i=>i.id===id);if(!item||used.has(item.id))fail(400,'Assign each item once.');used.add(item.id);return sum+item.line_total;
   },0));
   if(used.size!==active.length)fail(400,'Assign every item to a guest.');
  }else{
   const count=Number(body.count);condition(Number.isInteger(count)&&count>=2&&count<=30,'Choose between 2 and 30 shares.');weights=Array(count).fill(1) as number[];
  }
  const weight=weights.reduce((x,y)=>x+y,0);if(!weight)fail(400,'Add a priced item first.');
  let carried=0,allocated=0;
  const shares=weights.map(w=>{carried+=w;const cumulative=Math.round(r.total*carried/weight),share=cumulative-allocated;allocated=cumulative;return rupees(share);});
  return response({shares,total:rupees(r.total)});
 }else if(action==='merge'){
  requireRole(user,'owner','manager');if(!key)fail(400,'An action key is required.');
  if(r.channel!=='dine-in'||!['open','kot_sent'].includes(old)||r.invoice_number||r.payment_status!=='unpaid')fail(409,'Only open, unbilled tables can merge.');
  const src=await findOrder(env,str(body.sourceOrderId));
  if(src.id===r.id||src.channel!=='dine-in'||!['open','kot_sent'].includes(src.status)||src.invoice_number||src.payment_status!=='unpaid'||src.tax_mode!==r.tax_mode)fail(409,'Choose another open table with the same tax mode.');
  const srcQty=await first<{q:number}>(env,"SELECT COALESCE(SUM(quantity),0) q FROM order_items WHERE order_id=? AND status!='voided'",src.id);
  const qty=active.reduce((sum,i)=>sum+i.quantity,0)+(srcQty?.q||0);
  statements.push(guardVersion(env,src),stmt(env,'UPDATE kots SET order_id=? WHERE order_id=?',r.id,src.id),stmt(env,'UPDATE order_items SET order_id=? WHERE order_id=?',r.id,src.id),
   modifyTotals(env,r,r.subtotal+src.subtotal,qty,r.discount+src.discount),modifyTotals(env,src,0,0,0),
   stmt(env,'UPDATE orders SET guests=guests+? WHERE id=?',src.guests,r.id),setStatus(env,src,'merged'),touch(env,src),
   stmt(env,"UPDATE dining_tables SET status='cleaning',order_id=NULL WHERE order_id=?",src.id),timeline(env,src.id,'merged',a.name,'Combined with '+r.number),
   audit(env,a,'order.merge.source','order',src.id,{status:src.status,subtotal:rupees(src.subtotal)},{status:'merged',destination:r.id}));
  if(qty)newStatus='kot_sent';after={source:src.id,sourceNumber:src.number};
 }else if(action==='settle'){
  requireRole(user,'owner','manager','rider','waiter');if(!key)fail(400,'An action key is required.');
  if(user?.role==='waiter'&&!(await getCatalog(env)).settings.waitersCanSettle)fail(403,'The counter must settle this bill.');
  const delivering=body.deliver===true;
  if(delivering&&(old!=='out_for_delivery'||r.channel!=='delivery'))fail(409,'Dispatch the order before recording delivery.');
  if((!delivering&&!['delivered','picked_up','bill_requested'].includes(old))||r.payment_status!=='unpaid')fail(409,'Complete fulfilment or request the bill before settlement.');
  const payments=body.payments;if(!Array.isArray(payments)||!payments.length||payments.length>10)fail(400,'Enter the payment amounts.');
  let sum=0;const modes=new Set<string>();
  for(const raw of payments){const p=object(raw),mode=str(p.mode),amount=Number(p.amount),pennies=money(amount),utr=str(p.utr,40);condition(['cash','upi'].includes(mode)&&Number.isFinite(amount)&&pennies>0&&Math.abs(amount*100-pennies)<0.00001,'Specify a valid cash or UPI amount.');
   if(utr&&!/^[A-Za-z0-9-]{4,35}$/.test(utr))fail(400,'Enter the UPI reference or its last four digits.');
   sum+=pennies;modes.add(mode);
   statements.push(stmt(env,'INSERT INTO payments(id,order_id,mode,amount,utr,collected_by,verified_by,created_at,verified_at) VALUES(?,?,?,?,?,?,?,?,?)',uuid(),r.id,mode,pennies,utr,a.id!,mode==='upi'&&!manager(user)?null:a.id,now(),mode==='upi'&&!manager(user)?null:now()));
  }
  if(sum!==r.total)fail(400,'Payments must equal the grand total exactly.');
  const mode=modes.size===1?[...modes][0]:'split';
  const pending=modes.has('upi')&&!manager(user);
  statements.push(...invoiceStatements(env,r),stmt(env,'UPDATE orders SET payment_mode=?,payment_status=? WHERE id=?',mode,pending?'pending verification':'paid',r.id));
  if(delivering){
   if(pending)newStatus='delivered';
   else statements.push(timeline(env,r.id,'delivered',a.name,''));
  }
  if(!pending)newStatus='closed';
  after={paymentMode:mode,amount:rupees(sum),pendingVerification:pending};
 }else if(action==='verify'){
  requireRole(user,'owner','manager');
  if(r.payment_status!=='pending verification'||!['delivered','picked_up','bill_requested'].includes(old))fail(409,'This payment is not awaiting verification.');
  statements.push(stmt(env,"UPDATE payments SET verified_by=?,verified_at=? WHERE order_id=? AND mode='upi' AND verified_at IS NULL",a.id,now(),r.id),stmt(env,"UPDATE orders SET payment_status='paid' WHERE id=?",r.id));
  newStatus='closed';after={paymentStatus:'paid',verifiedBy:a.id};
 }else if(action==='refund'){
  requireRole(user,'owner','manager');if(r.payment_status!=='paid')fail(409,'Only a paid bill can be marked refunded.');condition(reason,'Enter a refund note.');statements.push(stmt(env,"UPDATE orders SET payment_status='refunded' WHERE id=?",r.id));after={reason,paymentStatus:'refunded'};
 }else fail(400,'Unknown order action.');
 if(newStatus!==old){statements.push(setStatus(env,r,newStatus),timeline(env,r.id,newStatus,a.name,reason));
  if(['cancelled','rejected'].includes(newStatus)){statements.push(stmt(env,'UPDATE orders SET cancel_reason=?,cancel_by=? WHERE id=?',reason,a.id||'customer',r.id),stmt(env,"UPDATE order_items SET status='voided',void_reason=?,updated_at=? WHERE order_id=? AND status!='served'",reason,now(),r.id));}
  if(r.table_id&&terminal.includes(newStatus))statements.push(stmt(env,"UPDATE dining_tables SET status='cleaning',order_id=NULL WHERE order_id=?",r.id));
  after.status=newStatus;
 }
 statements.push(touch(env,r),audit(env,a,'order.'+action,'order',r.id,{status:old,discount:rupees(r.discount),payment:r.payment_status,rider:r.rider_id},after));
 if(key)statements.push(stmt(env,'INSERT INTO order_mutations VALUES(?,?,?)',key,r.id,fingerprint));
 try{await env.DB.batch(statements);}catch(e){if(!(await replay()))throw e;}
 return response({order:await detail(env,await findOrder(env,r.id),byToken)});
}
async function kitchenAction(env:Env,id:string,body:Body,user:RoleUser,a:Actor){
 requireRole(user,'owner','manager','kitchen');
 const ticket=await first<{order_id:string}>(env,'SELECT order_id FROM kots WHERE id=?',id);if(!ticket)fail(404,'Ticket not found.');
 const r=await findOrder(env,ticket.order_id);
 if(!['accepted','preparing','ready','kot_sent'].includes(r.status))fail(409,'This ticket is locked.');
 const items=await all<ItemRow>(env,"SELECT * FROM order_items WHERE order_id=? AND status!='voided'",r.id);
 const action=str(body.action),selected=items.filter(i=>i.kot_id===id&&(!body.itemId||i.id===body.itemId));
 if(!selected.length)fail(404,'No matching ticket items.');
 const from=action==='start'?['queued']:action==='bump'?['queued','preparing']:action==='recall'?['ready']:[];
 if(!from.length)fail(400,'Choose start, bump or recall.');
 const target=action==='bump'?'ready':'preparing',changed=selected.filter(i=>from.includes(i.status));
 if(!changed.length)return response({ok:true});
 const ids=new Set(changed.map(i=>i.id)),allReady=items.every(i=>['ready','served'].includes(ids.has(i.id)?target:i.status));
 const changes=[guardVersion(env,r),...changed.map(i=>stmt(env,'UPDATE order_items SET status=?,updated_at=? WHERE id=?',target,now(),i.id))];
 if(r.channel!=='dine-in'){
  const next=allReady?'ready':'preparing';
  if(r.status!==next){
   if(r.status==='accepted'&&next==='ready')changes.push(timeline(env,r.id,'preparing',a.name));
   changes.push(setStatus(env,r,next),timeline(env,r.id,next,a.name));
  }
 }
 changes.push(touch(env,r),audit(env,a,'kitchen.'+action,'kot',id,changed.map(i=>({id:i.id,status:i.status})),{status:target}));
 await env.DB.batch(changes);return response({ok:true});
}
async function listTickets(env:Env,user:RoleUser){
 requireRole(user,'owner','manager','kitchen');
 type Ticket={id:string;number:string;orderId:string;orderNumber:string;station:string;channel:string;orderStatus:string;tableNumber:string|null;waiterName:string|null;createdAt:string};
 const rows=await all<Ticket>(env,`SELECT k.id,k.number,k.order_id orderId,o.number orderNumber,k.station,o.channel,o.status orderStatus,t.number tableNumber,w.name waiterName,k.created_at createdAt FROM kots k JOIN orders o ON o.id=k.order_id LEFT JOIN dining_tables t ON t.id=o.table_id LEFT JOIN staff w ON w.id=o.waiter_id WHERE o.status NOT IN ('cancelled','rejected','merged') AND (o.status!='closed' OR o.updated_at>?) ORDER BY k.seq`,new Date(Date.now()-3*3600000).toISOString());
 const tickets=new Map(rows.map(r=>[r.id,{...r,items:[] as ReturnType<typeof itemData>[]}]));
 if(tickets.size){
  const items=await all<ItemRow>(env,"SELECT i.* FROM order_items i JOIN orders o ON o.id=i.order_id WHERE i.kot_id IS NOT NULL AND (o.status NOT IN ('cancelled','rejected','merged') AND (o.status!='closed' OR o.updated_at>?)) ORDER BY i.rowid",new Date(Date.now()-3*3600000).toISOString());
  for(const i of items)tickets.get(i.kot_id!)?.items.push(itemData(i));
 }
 return response({kots:[...tickets.values()]});
}
async function shift(env:Env,body:Body,method:string,user:RoleUser,a:Actor,url:URL){
 const current=requireRole(user,'owner','manager','rider');
 const target=manager(user)?str(url.searchParams.get('riderId')||body.riderId)||current.id:current.id;
 const since=await first<{last:string|null}>(env,"SELECT MAX(created_at) last FROM cash_handover WHERE rider_id=? AND confirmed_at IS NOT NULL",target);
 const from=since?.last||'0000',totals=await first<{cash:number;upi:number;deliveries:number}>(env,`SELECT COALESCE(SUM(CASE mode WHEN 'cash' THEN amount ELSE 0 END),0) cash,COALESCE(SUM(CASE mode WHEN 'upi' THEN amount ELSE 0 END),0) upi,COUNT(DISTINCT order_id) deliveries FROM payments WHERE collected_by=? AND created_at>?`,target,from);
 const cash=rupees(totals?.cash||0),upi=rupees(totals?.upi||0);
 if(method==='GET'){
  const handovers=await all<{id:string;expected:number;actual:number}>(env,`SELECT id,rider_id riderId,expected,actual,note,created_at createdAt,confirmed_at confirmedAt FROM cash_handover ${manager(user)&&!url.searchParams.has('riderId')?'':'WHERE rider_id=?'} ORDER BY created_at DESC LIMIT 250`,...(manager(user)&&!url.searchParams.has('riderId')?[]:[target]));
  return response({cash,upi,deliveries:totals?.deliveries||0,handovers:handovers.map(h=>({...h,expected:rupees(h.expected),actual:rupees(h.actual),difference:rupees(h.actual-h.expected)}))});
 }
 if(body.action==='confirm'){
  requireRole(user,'owner','manager');const id=str(body.id);
  await env.DB.batch([guard(env,'EXISTS(SELECT 1 FROM cash_handover WHERE id=? AND confirmed_at IS NULL)',id),stmt(env,'UPDATE cash_handover SET confirmed_at=?,confirmed_by=? WHERE id=?',now(),current.id,id),audit(env,a,'handover.confirm','handover',id,null,{confirmed:true})]);
 }else{
  requireRole(user,'rider');const actual=Number(body.actual);condition(Number.isFinite(actual)&&actual>=0,'Enter the actual cash counted.');const id=uuid();
  await env.DB.batch([guard(env,'NOT EXISTS(SELECT 1 FROM cash_handover WHERE rider_id=? AND confirmed_at IS NULL)',target),stmt(env,'INSERT INTO cash_handover(id,rider_id,expected,actual,note,created_at) VALUES(?,?,?,?,?,?)',id,target,money(cash),money(actual),str(body.note,500),now()),audit(env,a,'handover.request','handover',id,null,{cash,actual})]);
 }
 return response({ok:true});
}
const known=/^\/ops\/api\/(?:quote|orders(?:\/[^/]+(?:\/action)?)?|track\/[^/]+|kots(?:\/[^/]+\/action)?|tables(?:\/[^/]+\/free)?|riders(?:\/duty)?|shift)$/;
async function rate(env:Env,user:RoleUser,ip:string,path:string){
 const key=(user?.id||await hash(ip))+':'+path,ms=Date.now(),windowMs=60000;
 const row=await first<{count:number}>(env,`INSERT INTO order_rate VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires<=? THEN 1 ELSE count+1 END,expires=CASE WHEN expires<=? THEN excluded.expires ELSE expires END RETURNING count`,key,ms+windowMs,ms,ms);
 if((row?.count||0)>(user?180:path==='place'?12:60))fail(429,'Too many requests. Please try again in a minute.');
}
export async function ordersApi(req:Request,env:Env,user:RoleUser):Promise<Response|null>{
 const url=new URL(req.url),p=url.pathname;if(!known.test(p))return null;
 try{
  const method=req.method,ip=req.headers.get('CF-Connecting-IP')||'local',a:Actor={id:user?.id||null,name:user?.name||'Customer',role:user?.role||'customer',device:ip};
  let body:Body={};
  if(method!=='GET'){
   if(method!=='POST')fail(405,'Method not permitted.');
   if(req.headers.has('Origin')&&req.headers.get('Origin')!==url.origin)fail(403,'Use the cafe site to complete this action.');
   if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'Send JSON.');
   const raw=await req.text();if(raw.length>65536)fail(413,'Request too large.');
   try{body=object(JSON.parse(raw));}catch{fail(400,'Invalid request.');}
   await rate(env,user,ip,p==='/ops/api/orders'?'place':'write');
  }
  if(method==='GET')await rate(env,user,ip,'read');
  if(p==='/ops/api/quote'&&method==='POST')return response({quote:(await getQuote(env,body,user)).quote});
  if(p==='/ops/api/orders'){
   if(method==='POST')return await place(env,body,user,a);
   requireRole(user,'owner','manager','waiter','rider');
   const args:(string|number|null)[]=[],filters:string[]=[];
   if(user?.role==='rider'){filters.push('o.rider_id=?');args.push(user.id);}
   if(user?.role==='waiter')filters.push("o.channel='dine-in'");
   const cut=(await getSettings(env)).businessDayCutoff||'00:00';
   const minutes=Number(cut.slice(0,2))*60+Number(cut.slice(3,5));
   const current=Date.now(),istCutoffDate=new Date(current+19800000-minutes*60000).toISOString().slice(0,10);
   const day=new Date(istCutoffDate+'T'+cut+':00+05:30').toISOString();
   filters.push("(o.status NOT IN('closed','cancelled','rejected','merged') OR o.updated_at>=?)");args.push(day);
   const rows=await all<Row>(env,joinRows+' WHERE '+filters.join(' AND ')+' ORDER BY o.seq DESC LIMIT 1000',...args);
   return response({orders:rows.map(r=>user?.role==='waiter'&&r.waiter_id!==user.id?{...orderData(r,true),token:''}:orderData(r))});
  }
  const o=p.match(/^\/ops\/api\/orders\/([^/]+)(\/action)?$/);
  if(o){
   requireRole(user,'owner','manager','waiter','rider');
   const r=await findOrder(env,o[1]);scope(r,user,!o[2]);
   if(o[2]&&method==='POST')return await mutate(env,r,body,user,a);
   if(!o[2]&&method==='GET'){
    const shared=user?.role==='waiter'&&r.waiter_id!==user.id;
    const result=await detail(env,r,shared);if(shared)result.token='';
    return response({order:result});
   }
  }
  const tracking=p.match(/^\/ops\/api\/track\/([a-f0-9]{64})$/);
  if(tracking){const r=await findOrder(env,tracking[1],true);if(method==='GET')return response({order:await detail(env,r,true)});return await mutate(env,r,body,null,{...a,id:null,role:'customer',name:'Customer'},true);}
  if(p==='/ops/api/kots'&&method==='GET')return await listTickets(env,user);
  const ticket=p.match(/^\/ops\/api\/kots\/([^/]+)\/action$/);if(ticket&&method==='POST')return await kitchenAction(env,ticket[1],body,user,a);
  if(p==='/ops/api/tables'&&method==='GET'){
   requireRole(user,'owner','manager','waiter');
   await getSettings(env);
   const tables=await all(env,`SELECT t.*,t.order_id orderId,COALESCE(o.guests,0) guests,w.name waiterName,o.waiter_id waiterId,COALESCE(o.total,0)/100.0 total,o.created_at createdAt,(SELECT COALESCE(SUM(quantity),0) FROM order_items WHERE order_id=o.id AND status='ready') readyCount FROM dining_tables t LEFT JOIN orders o ON o.id=t.order_id LEFT JOIN staff w ON w.id=o.waiter_id ORDER BY CAST(t.number AS INTEGER),t.number`);
   return response({tables});
  }
  const free=p.match(/^\/ops\/api\/tables\/([^/]+)\/free$/);
  if(free&&method==='POST'){requireRole(user,'owner','manager','waiter');await env.DB.batch([guard(env,"EXISTS(SELECT 1 FROM dining_tables WHERE id=? AND status='cleaning' AND order_id IS NULL)",free[1]),stmt(env,"UPDATE dining_tables SET status='free' WHERE id=?",free[1]),audit(env,a,'table.clean','table',free[1],{status:'cleaning'},{status:'free'})]);return response({ok:true});}
  if(p==='/ops/api/riders'&&method==='GET'){requireRole(user,'owner','manager','rider');return response({riders:await all(env,`SELECT s.id,s.name,s.phone,COALESCE(d.on_duty,0) onDuty FROM staff s LEFT JOIN rider_duty d ON d.rider_id=s.id WHERE s.role='rider' AND s.active=1 ${user?.role==='rider'?' AND s.id=?':''} ORDER BY s.name`,...(user?.role==='rider'?[user.id]:[]))});}
  if(p==='/ops/api/riders/duty'&&method==='POST'){const rider=requireRole(user,'rider');condition(typeof body.onDuty==='boolean','Select a duty status.');await env.DB.batch([stmt(env,'INSERT INTO rider_duty VALUES(?,?) ON CONFLICT(rider_id) DO UPDATE SET on_duty=excluded.on_duty',rider.id,body.onDuty?1:0),audit(env,a,'rider.duty','staff',rider.id,null,{onDuty:body.onDuty})]);return response({ok:true});}
  if(p==='/ops/api/shift')return await shift(env,body,method,user,a,url);
  fail(404,'Route not found.');
 }catch(e){
  if(e instanceof OrderError)return response({error:e.message,...e.extra},e.status);
  const message=e instanceof Error?e.message:'';
  if(/CHECK constraint|catalog.changed|catalog changed|catalog revision|transaction guard|order_guards/i.test(message))return response({error:'The order, table, customer limit or menu changed. Refresh and retry.'},409);
  const requestId=uuid();console.error('Operations request failed',requestId,message.replace(/\b\d{10}\b/g,'[number]').slice(0,220));return response({error:'Could not complete the operation. Please retry.',requestId},503);
 }
}

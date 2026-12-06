import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import bcrypt from 'bcryptjs';
import worker from '../dist/server/index.js';
import {openLocalDatabase} from '../scripts/local-db.mjs';

test('built Worker dispatches ₹369 delivery and ₹809 table orders with session, invoice, report and stock checks',async()=>{
 const {DB,sqlite}=openLocalDatabase();
 const env={DB,OPERATIONS_PILOT:'1',PILOT_SIMULATION:'1'},origin='https://restaurant-pilot.example';
 const cookies={};
 async function req(path,body,role,status=200) {
  const method=body===undefined?'GET':'POST';
  const r=await worker.fetch(new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookies[role]||''},body:body===undefined?undefined:JSON.stringify(body)}),env);
  const type=r.headers.get('content-type')||'';
  const data=type.includes('json')?await r.json():await r.text();
  assert.equal(r.status,status,path+' '+(typeof data==='string'?data.slice(0,90):JSON.stringify(data.error||'')));
  if(r.headers.has('set-cookie'))cookies[role]=r.headers.get('set-cookie').split(';')[0];
  return data;
 }
 const api=(path,...params)=>req('/ops/api/'+path,...params);
 const step=(id,body,role,status=200)=>api('orders/'+id+'/action',body,role,status);
 const key=()=>crypto.randomUUID();
 try{
  for(const role of ['manager','waiter','kitchen','rider']){
   const credential=randomBytes(12).toString('hex'),hash=await bcrypt.hash(credential,10);
   sqlite.prepare('INSERT INTO staff(id,name,username,role,credential_hash) VALUES(?,?,?,?,?)').run(role,role,'pilot-'+role,role,hash);
   await api('login',{username:'pilot-'+role,credential},role);
   assert.ok(cookies[role]);
  }
  await req('/admin',undefined,'waiter',403);await api('orders',undefined,undefined,401);
  const {settings,categories}=await api('catalog');
  assert.equal(categories.flatMap(c=>c.items).length,135);
  const payload={channel:'delivery',paymentMode:'upi',name:'Practice guest',phone:'9000000000',address:{house:'1',building:'Practice block',area:'Practice area',pincode:'413005',lat:settings.shopLatitude+3/111.195,lng:settings.shopLongitude},items:[{itemId:'bun-maska',quantity:1},{itemId:'bun-maska',quantity:1,modifierIds:['extra-butter']},{itemId:'tea',quantity:2,modifierIds:['sugar-less']},{itemId:'akuri-parsi-bhurji',quantity:1}],idempotencyKey:key()};
  await api('quote',{...payload,address:{...payload.address,lat:settings.shopLatitude+8/111.195}},undefined,422);
  const {quote}=await api('quote',payload);
  assert.equal(quote.total,369);assert.equal(quote.subtotal,339);assert.equal(quote.deliveryFee,20);assert.equal(quote.packaging,10);
  const body={...payload,quoteHash:quote.hash};
  const delivery=(await api('orders',body,undefined,201)).order;
  assert.equal((await api('orders',body)).order.id,delivery.id);
  await step(delivery.id,{action:'status',status:'accepted'},'waiter',403);
  await step(delivery.id,{action:'status',status:'accepted'},'manager');
  const allTickets=async()=>(await api('kots',undefined,'kitchen')).kots;
  const tickets=(await allTickets()).filter(k=>k.orderId===delivery.id);
  assert.ok(tickets.length>=2);
  for(const t of tickets)await api('kots/'+t.id+'/action',{action:'bump'},'kitchen');
  assert.equal((await api('track/'+delivery.token)).order.status,'ready');
  await step(delivery.id,{action:'assign',riderId:'rider'},'manager');
  for(const status of ['out_for_delivery','delivered'])await step(delivery.id,{action:'status',status},'rider');
  const pending=(await step(delivery.id,{action:'settle',idempotencyKey:key(),payments:[{mode:'upi',amount:369,utr:'4321'}]},'rider')).order;
  assert.equal(pending.paymentStatus,'pending verification');assert.notEqual(pending.status,'closed');
  await step(delivery.id,{action:'verify',idempotencyKey:key()},'rider',403);
  assert.equal((await step(delivery.id,{action:'verify',idempotencyKey:key()},'manager')).order.status,'closed');
  const table=(await api('orders',{channel:'dine-in',tableId:'3',guests:2,items:[],idempotencyKey:key()},'waiter',201)).order;
  const batch={action:'add',items:[{itemId:'akuri-parsi-bhurji',quantity:1},{itemId:'chicken-berry-pulao',quantity:1},{itemId:'tea',quantity:2}],idempotencyKey:key()};
  await step(table.id,batch,'waiter');await step(table.id,batch,'waiter');
  await step(table.id,{action:'add',items:[{itemId:'caramel-custard',quantity:1}],idempotencyKey:key()},'waiter');
  const tableTickets=(await allTickets()).filter(k=>k.orderId===table.id);
  for(const t of tableTickets)await api('kots/'+t.id+'/action',{action:'bump'},'kitchen');
  const tableDetails=(await api('orders/'+table.id,undefined,'waiter')).order;
  for(const item of tableDetails.items)await step(table.id,{action:'serve',itemId:item.id},'waiter');
  assert.equal((await step(table.id,{action:'status',status:'bill_requested'},'waiter')).order.total,809);
  const settled=(await step(table.id,{action:'settle',payments:[{mode:'cash',amount:309},{mode:'upi',amount:500,utr:'7654'}],idempotencyKey:key()},'manager')).order;
  assert.equal(settled.status,'closed');
  assert.equal((await api('tables',undefined,'waiter')).tables.find(t=>t.id==='3').status,'cleaning');
  await api('catalog/availability',{id:'mutton-dum-biryani',availableNow:false},'kitchen');
  await api('quote',{...payload,items:[{itemId:'mutton-dum-biryani',quantity:1}]},undefined,409);
  const report=await api('report',undefined,'manager');
  assert.equal(report.totals.orders,2);assert.equal(report.totals.grandTotal,1178);assert.equal(report.totals.cash,309);assert.equal(report.totals.upi,869);
  const csv=await api('report?format=csv',undefined,'manager');assert.match(csv,/"grandTotal","1178"/);
  const sensitive=JSON.stringify(sqlite.prepare('SELECT before_json,after_json FROM audit_log').all());
  assert.ok(!sensitive.includes('9000000000')&&!sensitive.includes('Practice block'));
 }finally{sqlite.close();}
});
